import { type ApiClient, isApiError } from "@agilityhub/api-client";
import { dogArticle, useClubFormats } from "@agilityhub/i18n";
import {
  AppBar,
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  Modal,
  Skeleton,
  Toast,
  type Tone,
  useBranding,
} from "@agilityhub/ui";
import { type CSSProperties, type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";

import { ActivitiesBlock, BookableActivities } from "../activities/ActivitiesBlock";

import "./booking.css";
import { DogChips } from "./DogChips";
import {
  type BookableClass,
  type BookingListClass,
  errorText,
  localParts,
  noticeText,
  pageNotice,
  type PageNotice,
  type Translate,
  useBookableClasses,
} from "./shared";
import { holdSeat, openConfirmation, type RefusedHold } from "./useSeatHold";

/** Tapping a row (S08 §2 04): a hold for these states, the waitlist dialog for WAITLIST_OPEN. */
const HOLD_STATES: readonly BookableClass["state"][] = [
  "BOOKABLE",
  "NOT_YET_OPEN",
  "WEEKLY_LIMIT_DONE",
];

function actionable(row: BookableClass, blocked: boolean): boolean {
  return !blocked && (HOLD_STATES.includes(row.state) || row.state === "WAITLIST_OPEN");
}

/** The hold refusals 29 explains itself (S08 §2 29): anything else stays on 04 with its message. */
function refusal(cause: unknown): RefusedHold["code"] | undefined {
  if (isApiError(cause, "BOOKING_LIMIT_REACHED")) return "BOOKING_LIMIT_REACHED";
  if (isApiError(cause, "NOT_YET_OPEN")) return "NOT_YET_OPEN";
  if (isApiError(cause, "CLASS_FULL")) {
    const details = cause.details as { heldOnly?: unknown } | undefined;
    return details?.heldOnly === true ? "CLASS_FULL" : undefined;
  }
  return undefined;
}

function Hourglass() {
  return <Icon aria-hidden="true" className="class-row__hourglass" name="hour" />;
}

/** The badge of a row by the api's `state` (R-08-03), with the price when SINGLE_CLASS sells it. */
function rowBadge(
  row: BookingListClass,
  t: Translate,
  money: (amount: { amountMinor: number; currency: string }) => string,
): { content: ReactNode; label?: string; tone: Tone } | undefined {
  if ("detailsHref" in row) {
    if (row.state === "WAITLISTED")
      return { content: t("enums:reservationState.WAITLISTED"), tone: "warning" };
    return row.state === "PAYMENT_PENDING"
      ? { content: t("enums:reservationState.PAYMENT_PENDING"), tone: "warning" }
      : { content: t("booking:list.reserved"), tone: "info" };
  }
  let badge: { content: ReactNode; label?: string; tone: Tone } | undefined;
  const waiting = row.waiting ?? 0;
  switch (row.state) {
    case "BOOKABLE":
      badge = { content: t("booking:list.freeSeats", { count: row.freeSeats }), tone: "success" };
      break;
    case "WAITLIST_OPEN":
      badge = {
        content: (
          <>
            {t("booking:list.full")}
            {t("booking:separator")}
            <Hourglass />
            {String(waiting)}
          </>
        ),
        label: t("booking:list.waitlistLabel", { waiting }),
        tone: "danger",
      };
      break;
    case "WAITLIST_FULL":
      badge = {
        content: (
          <>
            {t("booking:list.full")}
            {t("booking:separator")}
            <Hourglass />
            {t("booking:list.waitlistFull", { max: row.waitlistMax ?? waiting, waiting })}
          </>
        ),
        label: t("booking:list.waitlistFullLabel", { max: row.waitlistMax ?? waiting, waiting }),
        tone: "danger",
      };
      break;
    case "FULL":
      badge = { content: t("booking:list.full"), tone: "danger" };
      break;
    case "WEEKLY_LIMIT_DONE":
      badge = { content: t("booking:list.weeklyLimit"), tone: "warning" };
      break;
    case "NOT_YET_OPEN":
      badge = { content: t("booking:list.soon"), tone: "neutral" };
      break;
    case "PACK_EMPTY":
      badge = { content: t("booking:list.packEmpty"), tone: "neutral" };
      break;
    case "NOT_BOOKABLE":
      if (row.notBookableReason === "INACTIVITY") {
        badge = { content: t("errors:INACTIVITY_PERIOD"), tone: "warning" };
      } else if (row.notBookableReason === "LEAVING") {
        badge = { content: t("errors:MEMBER_LEAVING"), tone: "warning" };
      }
      break;
    default:
      return undefined;
  }
  if (badge === undefined) return undefined;
  if (row.price === null || row.price === undefined) return badge;
  const price = money(row.price);
  return {
    content: (
      <>
        {badge.content}
        {t("booking:separator")}
        {price}
      </>
    ),
    ...(badge.label === undefined
      ? {}
      : { label: t("booking:list.withPrice", { label: badge.label, price }) }),
    tone: badge.tone,
  };
}

/**
 * Screen 04 «Reservar» (`/reservar`, S08 §2): one dog always (the api's proposed one first), its
 * pack, the booking block banner, the S07 activities of that dog and the class rows with the
 * mockup's badges. A row does what its `state` says (R-08-03): a seat hold → 06/29, the waiting
 * list dialog, or nothing. Existing bookings link to their detail; availability and limits
 * remain the api's decisions.
 */
export function BookPage({ client }: { client: ApiClient }) {
  const { t } = useTranslation(["booking", "home", "enums", "errors", "shell"]);
  const formats = useClubFormats();
  const branding = useBranding();
  // S11 R-11-11 (E7-W02): [CANVIA DE CLASSE] of screen 11 opens 04 with its dog (`?dogId=`); a dog
  // no longer accessible answers DOG_NOT_ACCESSIBLE and the retry falls back to the proposed one.
  const [dogId, setDogId] = useState<string | null>(() => {
    const requested = new URLSearchParams(window.location.search).get("dogId");
    return requested === null || requested === "" ? null : requested;
  });
  const view = useBookableClasses(client, dogId, branding.timeZone);
  const [pending, setPending] = useState<string>();
  const [joining, setJoining] = useState<BookableClass>();
  const [joinError, setJoinError] = useState<string>();
  const [notice, setNotice] = useState<PageNotice | undefined>(pageNotice);

  const bar = (
    <AppBar className="booking-screen__bar" title={<h1>{t("shell:nav.activities")}</h1>} />
  );

  if (view.status === "loading") {
    return (
      <section className="booking-screen booking-screen--reserve">
        {bar}
        <Skeleton height="16rem" label={t("booking:classes.loading")} />
      </section>
    );
  }
  if (view.status === "error") {
    const error = view.error;
    return (
      <section className="booking-screen booking-screen--reserve">
        {bar}
        <Card className="booking-error" role="alert">
          <p>{t("booking:classes.error")}</p>
          <Button
            onClick={() => {
              // A dog that left the group answers 404 DOG_NOT_ACCESSIBLE: back to the proposed dog.
              if (dogId !== null && isApiError(error, "DOG_NOT_ACCESSIBLE")) setDogId(null);
              else view.refetch();
            }}
            variant="secondary"
          >
            {t("booking:classes.retry")}
          </Button>
        </Card>
      </section>
    );
  }

  const data = view.data;
  const dog = data.dog;
  const blocked = data.bookingBlock !== null && data.bookingBlock !== undefined;
  const busy = pending !== undefined || (dogId !== null && dogId !== dog.id);
  const article = dogArticle(dog.name, dog.sex, formats.locale);

  const hold = async (row: BookableClass) => {
    setPending(row.id);
    setNotice(undefined);
    try {
      openConfirmation(await holdSeat(client, row.id, dog.id));
    } catch (cause) {
      const code = refusal(cause);
      if (code !== undefined && isApiError(cause)) {
        openConfirmation({
          classSession: row,
          code,
          details: (cause.details ?? {}) as Record<string, unknown>,
          dog: { id: dog.id, name: dog.name, sex: dog.sex },
          kind: "refused",
        });
        return;
      }
      setNotice({ code: isApiError(cause) ? cause.code : "INTERNAL_ERROR", tone: "danger" });
      view.refetch(true);
    } finally {
      setPending(undefined);
    }
  };

  const join = async (row: BookableClass) => {
    setPending(row.id);
    setNotice(undefined);
    setJoinError(undefined);
    try {
      await client.POST("/waitlist-entries", { body: { classSessionId: row.id, dogId: dog.id } });
      setJoining(undefined);
      setNotice({ messageKey: "booking:waitlist.joined", tone: "success" });
    } catch (cause) {
      // The refusal stays in the dialog, where the member is.
      setJoinError(errorText(t, cause));
    } finally {
      setPending(undefined);
      // Refresh both the waiting entry and the remaining places after a join or refusal.
      view.refetch(true);
    }
  };

  const tap = (row: BookableClass) => {
    if (row.state === "WAITLIST_OPEN") {
      setJoinError(undefined);
      setJoining(row);
    } else void hold(row);
  };

  const packState = data.pack?.state;
  const packTone: Tone = packState === "EXPIRED" || packState === "EMPTY" ? "danger" : "warning";
  return (
    <section className="booking-screen booking-screen--reserve">
      {bar}
      {notice === undefined ? null : (
        <Toast
          dismissLabel={t("booking:confirm.close")}
          onDismiss={() => {
            setNotice(undefined);
          }}
          tone={notice.tone}
        >
          {noticeText(t, notice)}
        </Toast>
      )}
      <div className="booking-screen__dog-tabs">
        <DogChips
          disabled={pending !== undefined}
          dogs={data.dogs}
          onSelect={(next) => {
            if (next !== null) setDogId(next);
          }}
          selected={dogId ?? dog.id}
          withAll={false}
        />
      </div>
      {data.pack === null ||
      data.pack === undefined ||
      !branding.modules.includes("PACKS") ? null : (
        <Card className={`pack-card pack-card--${data.pack.state.toLowerCase()}`}>
          <div className="pack-card__head">
            <strong>
              {t("booking:pack.title", {
                dogArticle: article,
                dogName: dog.name,
                planName: data.pack.planName,
              })}
            </strong>
            {data.pack.expiresOn == null ? null : (
              <Badge tone={packTone}>
                {t("booking:pack.expires", {
                  expiresOn: formats.formatPlainDate(data.pack.expiresOn),
                })}
              </Badge>
            )}
          </div>
          <div aria-hidden="true" className="pack-card__bar">
            <span className="pack-card__used" style={{ flexGrow: data.pack.consumed }} />
            <span className="pack-card__left" style={{ flexGrow: data.pack.available }} />
          </div>
          <p className="pack-card__counts">
            <strong>{t("booking:pack.consumed", { count: data.pack.consumed })}</strong>
            {t("booking:separator")}
            <strong className="pack-card__available">
              {t("booking:pack.available", { count: data.pack.available })}
            </strong>
          </p>
        </Card>
      )}
      {blocked ? (
        <p className="booking-note booking-note--danger" role="status">
          <Icon aria-hidden="true" name="warn" />
          {t("booking:block.banner", { reason: data.bookingBlock?.reason ?? "" })}
        </p>
      ) : null}
      <p className="booking-screen__intro">{t("booking:intro")}</p>
      {dogId !== null && dogId !== dog.id ? (
        <Skeleton height="2.75rem" label={t("booking:classes.loading")} />
      ) : Array.isArray(data.activities) &&
        data.activities.every((row) => Object.hasOwn(row, "rowState")) ? (
        <BookableActivities dogId={dog.id} rows={data.activities} />
      ) : (
        <ActivitiesBlock client={client} dogId={dog.id} />
      )}
      <section
        aria-busy={busy || undefined}
        aria-labelledby="booking-classes-title"
        className="booking-section"
      >
        <h2 className="booking-section__title" id="booking-classes-title">
          {t("booking:classes.title")}
        </h2>
        {data.classes.length === 0 ? (
          <EmptyState icon="cal" title={t("booking:classes.empty")} />
        ) : (
          data.classes.map((row) => {
            const start = localParts(row.startsAtLocal);
            const badge = rowBadge(row, t, formats.formatMoneyMinor);
            const existing = "detailsHref" in row;
            const canTap = existing || actionable(row, blocked);
            const content = (
              <>
                <span
                  aria-hidden="true"
                  className="class-row__dot"
                  style={{ "--class-row-ring": row.ringColor ?? undefined } as CSSProperties}
                />
                <span className="class-row__text">
                  <strong>
                    {formats.formatActivityDate(start.date, start.time, null, "list")}
                  </strong>
                  {t("booking:separator")}
                  {row.description}
                </span>
                {badge === undefined ? (
                  <span className="ah-sr-only">{t(`enums:bookableState.${row.state}`)}</span>
                ) : (
                  <Badge className="class-row__badge" tone={badge.tone}>
                    {badge.label === undefined ? (
                      badge.content
                    ) : (
                      <>
                        <span aria-hidden="true" className="class-row__badge-content">
                          {badge.content}
                        </span>
                        <span className="ah-sr-only">{badge.label}</span>
                      </>
                    )}
                  </Badge>
                )}
                {/* The mockup's › only on rows that act; a full waiting list is inert (V4). */}
                {canTap ? (
                  <Icon aria-hidden="true" className="class-row__chevron" name="chev" />
                ) : null}
              </>
            );
            return (
              <Card
                className={`class-row class-row--${row.state.toLowerCase().replaceAll("_", "-")}${canTap ? "" : " class-row--inert"}`}
                // Stable class identity and displayed state for the booking-flow E2E.
                data-bookable-state={row.state}
                data-class-id={row.id}
                key={row.id}
              >
                {existing ? (
                  <a
                    aria-disabled={busy || undefined}
                    className="class-row__body"
                    href={row.detailsHref}
                    onClick={(event) => {
                      if (busy) event.preventDefault();
                    }}
                    tabIndex={busy ? -1 : undefined}
                  >
                    {content}
                  </a>
                ) : canTap ? (
                  <button
                    className="class-row__body"
                    disabled={busy}
                    onClick={() => {
                      tap(row);
                    }}
                    type="button"
                  >
                    {content}
                  </button>
                ) : (
                  <div aria-disabled="true" className="class-row__body">
                    {content}
                  </div>
                )}
                {"waitlistHref" in row && row.waitlistHref ? (
                  <a className="class-row__body" href={row.waitlistHref}>
                    <Badge tone="warning">{t("enums:reservationState.WAITLISTED")}</Badge>
                  </a>
                ) : null}
              </Card>
            );
          })
        )}
      </section>
      {joining === undefined ? null : (
        <Modal
          closeLabel={t("booking:confirm.close")}
          onClose={() => {
            if (pending === undefined) setJoining(undefined);
          }}
          open
          title={t("booking:waitlist.joinDialog", {
            className: t("booking:waitlist.classLabel", {
              description: joining.description,
              when: formats.formatActivityDate(
                localParts(joining.startsAtLocal).date,
                localParts(joining.startsAtLocal).time,
                null,
                "list",
              ),
            }),
          })}
        >
          {joinError === undefined ? null : (
            <p className="booking-note booking-note--danger" role="alert">
              {joinError}
            </p>
          )}
          <div className="booking-dialog">
            <Button
              disabled={pending !== undefined}
              onClick={() => {
                setJoining(undefined);
              }}
              variant="ghost"
            >
              {t("booking:waitlist.back")}
            </Button>
            <Button
              loading={pending === joining.id}
              loadingLabel={t("booking:confirm.sending")}
              onClick={() => void join(joining)}
            >
              {t("booking:waitlist.join")}
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
