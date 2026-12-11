import { type ApiClient, isApiError } from "@agilityhub/api-client";
import { useSession } from "@agilityhub/auth";
import {
  Button,
  Card,
  EmptyState,
  Icon,
  resolveBrandingLogo,
  Skeleton,
  Toast,
  useBranding,
} from "@agilityhub/ui";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { ActivityReservationRow } from "../activities/ActivityReservationRow";
import { useMeActivities } from "../activities/shared";
import { ClubLogoImage } from "../ClubLogoImage";
import { readAllNotifications, readAllPending, useUnreadCount } from "../notifications/unread";

import "./booking.css";
import { DogChips } from "./DogChips";
import { ReservationRow } from "./ReservationRow";
import { type MeHome, noticeText, pageNotice, type PageNotice, useMeHome } from "./shared";

/**
 * Screen 03 «Inici» (`/inici`, S08 §2): the greeting and the bell, the dog filter («Tots» last,
 * by default with more than one dog), the week counters without a maximum, «Les meves reserves»
 * as the api delivers them (chronological, future only) and the history link. Nothing here is
 * computed: rows, counters and instructor visibility come from `GET /me/home`.
 */
export function HomePage({ client }: { client: ApiClient }) {
  const { t } = useTranslation(["home", "booking", "enums", "errors", "training"]);
  const branding = useBranding();
  const [dogId, setDogId] = useState<string | null>(null);
  // S11 R-11-10 (E7-W02 round 2 #3): a read-all of screen 11 that lands while 03 is shown reads
  // `GET /me/home` again, so the bell and the page show what the api holds.
  const unread = useUnreadCount();
  const home = useMeHome(client, dogId, unread.version);
  const session = useSession();
  const accountId = session.me?.account.id ?? "";
  const clubId = session.me?.membership?.clubId ?? "";
  const shownHome = home.status === "ready" ? home.data : undefined;
  // E7-W06 (E7-W05 review #5): while the pending read-all below is sent again the bell stays quiet
  // — the first `GET /me/home` may still count what it marks read — until the read that follows
  // its answer lands: `sent` while it is out, then the rows on screen when it answered (`over`).
  const [resend, setResend] = useState<{ over: MeHome | undefined } | "sent" | undefined>(() =>
    accountId !== "" && readAllPending({ accountId, clubId }) ? "sent" : undefined,
  );
  const shownRef = useRef(shownHome);
  useEffect(() => {
    shownRef.current = shownHome;
  }, [shownHome]);
  // E7-W05 step 3: a read-all screen 11 sent without seeing its answer (the member came back by a
  // full page load, so the store above starts empty) is sent again — it is idempotent — and its
  // answer makes 03 read `GET /me/home` again.
  useEffect(() => {
    const scope = { accountId, clubId };
    if (accountId === "" || !readAllPending(scope)) return;
    readAllNotifications(client, scope).then(
      () => {
        setResend({ over: shownRef.current });
      },
      // Not marked read: the bell shows what `GET /me/home` counts (the marker stays).
      () => {
        setResend(undefined);
      },
    );
  }, [accountId, client, clubId]);
  const quietBell = resend === "sent" || (resend !== undefined && resend.over === shownHome);
  const activitiesEnabled =
    branding.modules.includes("ACTIVITIES") &&
    shownHome?.reservations.some((row) => row.type === "ACTIVITY") === true;
  // S07 rows keep E4-W04's `ActivityReservationRow`: its registration comes from `mine[]`.
  const activities = useMeActivities(client, activitiesEnabled, dogId);
  const [notice, setNotice] = useState<PageNotice | undefined>(pageNotice);
  const logo = resolveBrandingLogo(branding.theme, { placement: "compact" });
  const { refetch } = home;
  // S11 R-11-10 (E7-W02): back from screen 11 through the browser's page cache, 03 reads
  // `GET /me/home` again, so the bell shows what 11's read-all left (the in-app way remounts).
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) refetch(true);
    };
    window.addEventListener("pageshow", shown);
    return () => {
      window.removeEventListener("pageshow", shown);
    };
  }, [refetch]);

  const header = (firstName: string | undefined, unread: number) => (
    <header className="home-header">
      {logo.kind === "initial" ? (
        <span aria-hidden="true" className="home-header__mark">
          {branding.club.name.charAt(0)}
        </span>
      ) : (
        <ClubLogoImage
          alt={branding.club.name}
          className="home-header__logo"
          name={branding.club.name}
          src={logo.src}
        />
      )}
      <h1>{firstName === undefined ? null : t("home:greeting", { firstName })}</h1>
      <a
        aria-label={t("home:notifications", { count: unread })}
        className={`home-header__bell${unread > 0 ? " home-header__bell--unread" : ""}`}
        href="/notificacions"
      >
        <Icon
          aria-hidden="true"
          className={
            unread > 0
              ? "home-header__bell-icon home-header__bell-icon--ringing"
              : "home-header__bell-icon"
          }
          key={unread}
          name="bell"
        />
        {unread > 0 ? <span aria-hidden="true" className="home-header__dot" /> : null}
      </a>
    </header>
  );

  if (home.status === "loading") {
    return (
      <section className="booking-screen home-page">
        {header(undefined, 0)}
        <Skeleton height="12rem" label={t("home:reservations.loading")} />
      </section>
    );
  }
  if (home.status === "error") {
    const error = home.error;
    return (
      <section className="booking-screen home-page">
        {header(undefined, 0)}
        <Card className="booking-error" role="alert">
          <p>{t("home:reservations.error")}</p>
          <Button
            onClick={() => {
              // A dog that left the group answers 404 DOG_NOT_ACCESSIBLE: back to «Tots».
              if (dogId !== null && isApiError(error, "DOG_NOT_ACCESSIBLE")) setDogId(null);
              else home.refetch();
            }}
            variant="secondary"
          >
            {t("home:reservations.retry")}
          </Button>
        </Card>
      </section>
    );
  }

  const data = home.data;
  // The rows of another dog stay on screen until the new ones land (an older answer is dropped).
  const busy = (data.selectedDogId ?? null) !== dogId;
  const mine = activities.status === "ready" ? activities.data.mine : [];
  return (
    <section className="booking-screen home-page">
      {header(
        data.member.firstName,
        // While quiet: what the read-all answered, once it answered (nothing before).
        quietBell ? (unread.count ?? 0) : data.notifications.unreadCount,
      )}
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
      <DogChips dogs={data.dogs} onSelect={setDogId} selected={dogId} withAll />
      <div className="home-layout">
        <Card aria-label={t("home:limits.label")} className="home-limits" role="group">
          <p className="home-limits__item">
            <strong className="home-limits__count home-limits__count--current">
              {String(data.limits.currentWeek.count)}
            </strong>
            <span className="home-limits__label">
              {t("home:limits.currentWeek", { count: data.limits.currentWeek.count })}
            </span>
          </p>
          <span aria-hidden="true" className="home-limits__divider" />
          <p className="home-limits__item">
            <strong className="home-limits__count">
              {t("home:limits.nextWeekCount", { count: data.limits.nextWeek.count })}
            </strong>
            <span className="home-limits__label">
              {t("home:limits.nextWeek", { count: data.limits.nextWeek.count })}
            </span>
          </p>
        </Card>
        <section
          aria-busy={busy || undefined}
          aria-labelledby="home-reservations-title"
          className="booking-section"
        >
          <h2 className="booking-section__title" id="home-reservations-title">
            {t("home:reservations.title")}
          </h2>
          {busy ? (
            <Skeleton height="3rem" label={t("home:reservations.title")} />
          ) : data.reservations.length === 0 ? (
            <Card className="home-empty">
              <EmptyState
                action={
                  <a className="ah-button ah-button--primary" href="/reservar">
                    {t("home:reservations.bookClass")}
                  </a>
                }
                icon="cal"
                title={t("home:reservations.empty")}
              />
            </Card>
          ) : (
            data.reservations.map((row) => {
              if (row.type === "ACTIVITY") {
                const registration = mine.find((item) => item.id === row.id);
                if (registration !== undefined) {
                  return <ActivityReservationRow key={row.id} registration={registration} />;
                }
              }
              // With a single dog its lone chip is the view: no « · amb {dog}» (03, V3).
              return (
                <ReservationRow
                  key={`${row.type}-${row.id}`}
                  row={row}
                  showDog={data.dogs.length > 1}
                />
              );
            })
          )}
        </section>
        <a className="home-history" href="/historic">
          {t("home:history.link", { months: data.history.monthsVisible })}
        </a>
      </div>
    </section>
  );
}

/** Only the reservations of the member selected by the instructor. */
export function BookingDeskHome({ client }: { client: ApiClient }) {
  const { t } = useTranslation(["home", "instructor"]);
  const home = useMeHome(client, null);
  return (
    <section className="booking-screen">
      <h1>{t("instructor:card.bookingList")}</h1>
      {home.status === "loading" ? (
        <Skeleton height="8rem" label={t("home:reservations.loading")} />
      ) : home.status === "error" ? (
        <Toast tone="danger">
          {t("home:reservations.error")}{" "}
          <Button
            onClick={() => {
              home.refetch();
            }}
          >
            {t("home:reservations.retry")}
          </Button>
        </Toast>
      ) : home.data.reservations.length === 0 ? (
        <p>{t("home:reservations.empty")}</p>
      ) : (
        home.data.reservations.map((row) => <ReservationRow key={row.id} row={row} showDog />)
      )}
    </section>
  );
}
