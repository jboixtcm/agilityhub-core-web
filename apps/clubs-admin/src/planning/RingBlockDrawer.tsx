import {
  type ApiClient,
  type components,
  createRingBlock,
  RING_BLOCK_REASONS_BY_KIND,
  type RingBlockConflict,
  ringBlockCreateBody,
  ringBlockFailure,
  useSubmissionKeys,
} from "@agilityhub/api-client";
import { useClubFormats } from "@agilityhub/i18n";
import { Button, Drawer, FormField, Input, Select, Textarea } from "@agilityhub/ui";
import { type SyntheticEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  type CalendarSettings,
  clampTime,
  clubInstant,
  formatMaskedDate,
  minutesOf,
  type OpeningHours,
  openingOf,
  parseMaskedDate,
  placementKey,
  rangeOptions,
  type RingBlock,
  timeOf,
  useCalendarErrorMessage,
} from "./calendar-shared";
import { RingBookingList } from "./SelectedClassCard";
import { clubToday, errorProp, type Ring } from "./shared";

type RingBlockPatch = components["schemas"]["RingBlockPatchRequest"];
type Kind = RingBlock["kind"];
type Reason = RingBlock["reason"];

/** S06 §3 combinations (`ACTIVITY` only through S07), shared with screen 24 and D12. */
const reasonsByKind = RING_BLOCK_REASONS_BY_KIND;

/** Accept H:mm, HH:mm or the digits from a mobile keypad. Leave partial edits untouched. */
function blockTime(value: string): string {
  const parts = /^(\d{1,2}):?(\d{2})$/u.exec(value.trim());
  if (!parts) return value;
  const [, hour = "", minute = ""] = parts;
  return hour.padStart(2, "0") + ":" + minute;
}

type FieldKey = "date" | "general" | "time";

export type RingBlockDrawerMode = { kind: "create" } | { block: RingBlock; kind: "edit" };

/**
 * [Bloqueja pista] (R-06-11): ring, masked date, from/to on `classes.slotMinutes` boundaries
 * inside the day's opening hours (duration ≥ `training.slotMinutes`, S06 §3 and R-09-11), kind,
 * reason and note; instants sent in UTC from the club `timeZone`. A closed day (R-02-09) offers no
 * times and cannot be saved. Clicking a block opens it in edit mode (future blocks only) with its
 * cancellation; activity blocks are read-only with a link to the activity. Mounted only while open.
 */
export function RingBlockDrawer({
  client,
  mode,
  modules,
  onClose,
  onNavigate,
  onSaved,
  openingHours,
  rings,
  settings,
  timeZone,
}: {
  client: ApiClient;
  mode: RingBlockDrawerMode;
  modules: readonly string[];
  onClose: () => void;
  onNavigate: (path: string) => void;
  onSaved: (message: string) => void;
  openingHours: OpeningHours;
  rings: readonly Pick<Ring, "id" | "name" | "active">[];
  settings: CalendarSettings;
  timeZone: string;
}) {
  const { t } = useTranslation(["admin-scheduling", "admin-training", "enums", "errors"]);
  const { formatTime } = useClubFormats();
  const errorMessage = useCalendarErrorMessage();
  // One key per submission (CONVENCIONS_API §7, E74, E79): kept while the api has not answered.
  const blockKeys = useSubmissionKeys();
  const block = mode.kind === "edit" ? mode.block : undefined;
  const managed = block?.activityId !== null && block?.activityId !== undefined;
  const activeRings = rings.filter((ring) => ring.active || ring.id === block?.ringId);
  const moduleKinds: Kind[] = modules.includes("FREE_TRAINING")
    ? ["BLOCK", "RESERVATION"]
    : ["BLOCK"];
  // Edit mode always offers the stored kind, also a RESERVATION after FREE_TRAINING was turned off.
  const kinds =
    block === undefined || moduleKinds.includes(block.kind)
      ? moduleKinds
      : [...moduleKinds, block.kind];
  const today = clubToday(timeZone);
  const optionsOf = (day: string) =>
    rangeOptions(openingOf(openingHours, day), settings.slotMinutes, settings.trainingSlotMinutes);
  const [ringId, setRingId] = useState(block?.ringId ?? activeRings[0]?.id ?? "");
  const [date, setDate] = useState(block === undefined ? "" : formatMaskedDate(block.date));
  const isoDate = parseMaskedDate(date, Number(clubToday(timeZone).slice(0, 4)));
  const { ends, starts } = optionsOf(isoDate ?? today);
  /** The typed date is a day the club is closed (absent from `club.openingHours`). */
  const closedDay = isoDate !== undefined && openingOf(openingHours, isoDate) === null;
  const [from, setFrom] = useState(block?.fromLocal ?? starts[0] ?? "");
  const [to, setTo] = useState(block?.toLocal ?? ends[0] ?? "");
  const [kind, setKind] = useState<Kind>(block?.kind ?? "BLOCK");
  const [reason, setReason] = useState<Reason>(block?.reason ?? "MAINTENANCE");
  const [note, setNote] = useState(block?.note ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ field: FieldKey; message: string }>();
  const [conflicts, setConflicts] = useState<RingBlockConflict[]>([]);
  /** The `RING_HAS_BOOKINGS` list with the ring, date and times it was answered for. */
  const [ringBookings, setRingBookings] = useState<{ bookings: unknown[]; placement: string }>();
  const start = blockTime(from);
  const end = blockTime(to);
  const placement = placementKey(ringId, isoDate, start, end);
  /** The placement the fields show now: an answer that arrives late is checked against it. */
  const latestPlacement = useRef(placement);
  useEffect(() => {
    latestPlacement.current = placement;
  }, [placement]);
  const reasons =
    kind === block?.kind && !reasonsByKind[kind].includes(block.reason)
      ? [...reasonsByKind[kind], block.reason]
      : reasonsByKind[kind];

  /** The end stays ≥ start + `training.slotMinutes` and inside the day's opening hours. */
  const fitTo = (start: string, end: string, options: readonly string[]) => {
    const minimum = timeOf(minutesOf(start) + settings.trainingSlotMinutes);
    return clampTime(end < minimum ? minimum : end, options);
  };
  /**
   * The `RING_HAS_BOOKINGS` list belongs to the ring, date and times it was answered for: any
   * change to them drops it, so [Anul·la les reserves i desa] never confirms a slot not shown.
   */
  const dropBookings = () => {
    setRingBookings(undefined);
  };

  /** A new date keeps the times only inside that day's opening hours (clamped otherwise). */
  const changeDate = (value: string) => {
    const next = value === "" ? "" : formatMaskedDate(value);
    setDate(next);
    dropBookings();
    const day = parseMaskedDate(next, Number(clubToday(timeZone).slice(0, 4)));
    if (day === undefined) return;
    const options = optionsOf(day);
    const nextFrom = clampTime(start, options.starts);
    setFrom(nextFrom);
    setTo(fitTo(nextFrom, end, options.ends));
  };
  const readOnly = managed;
  // A day without times (closed, or no block fits its hours) shows none, not the times kept.
  const noTimes = starts.length === 0;
  const timeError = error?.field === "time" ? error.message : undefined;
  const dateError = closedDay
    ? t("admin-scheduling:calendar.closedDay")
    : error?.field === "date"
      ? error.message
      : undefined;

  const fail = (cause: unknown, sent?: string) => {
    const failure = ringBlockFailure(cause);
    if (failure.kind === "conflict") {
      setConflicts(failure.conflicts);
      setError({ field: "general", message: errorMessage(cause) });
      return;
    }
    if (failure.kind === "bookings") {
      // Dropped when the ring, date or times changed while the request was pending.
      if (sent !== undefined && latestPlacement.current === sent) {
        setRingBookings({ bookings: failure.bookings, placement: sent });
      }
      return;
    }
    // IN_PROGRESS reads `common:inProgress` (`errorMessage`) where the form says its errors.
    setError({
      field: failure.kind === "inProgress" ? "general" : failure.kind,
      message: errorMessage(cause),
    });
  };

  const save = async (cancelBookings = false) => {
    if (isoDate === undefined) {
      setError({ field: "date", message: t("admin-scheduling:calendar.createForm.invalidDate") });
      return;
    }
    if (noTimes) return;
    const valid = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;
    if (
      !valid.test(start) ||
      !valid.test(end) ||
      minutesOf(end) - minutesOf(start) < settings.trainingSlotMinutes
    ) {
      setError({ field: "time", message: t("errors:INVALID_TIME_RANGE") });
      return;
    }
    if (minutesOf(start) % settings.slotMinutes || minutesOf(end) % settings.slotMinutes) {
      setError({
        field: "time",
        message: t("admin-scheduling:calendar.blockForm.interval", {
          minutes: settings.slotMinutes,
        }),
      });
      return;
    }
    if (!starts.includes(start) || !ends.includes(end)) {
      setError({ field: "time", message: t("errors:OUTSIDE_OPENING_HOURS") });
      return;
    }
    const sent = placement;
    setPending(true);
    setError(undefined);
    setConflicts([]);
    const fields = ringBlockCreateBody(
      {
        from: clubInstant(isoDate, start, timeZone),
        kind,
        note,
        reason,
        ringId,
        to: clubInstant(isoDate, end, timeZone),
      },
      cancelBookings,
    );
    try {
      if (block === undefined) {
        // One key per submission (its body): a retry of the same body while the api has not
        // answered it (offline, IN_PROGRESS) sends the same key; an answer retires it, and a body
        // with a field fixed is another submission with its own key.
        await blockKeys.send(JSON.stringify(fields), (key) => createRingBlock(client, fields, key));
      } else {
        const patch: RingBlockPatch = { version: block.version };
        if (fields.ringId !== block.ringId) patch.ringId = fields.ringId;
        if (fields.from !== block.from) patch.from = fields.from;
        if (fields.to !== block.to) patch.to = fields.to;
        if (fields.kind !== block.kind) patch.kind = fields.kind;
        if (fields.reason !== block.reason) patch.reason = fields.reason;
        if (fields.note !== (block.note ?? null)) patch.note = fields.note;
        if (cancelBookings) patch.cancelBookings = true;
        await client.PATCH("/ring-blocks/{id}", {
          body: patch,
          params: { path: { id: block.id } },
        });
      }
      setRingBookings(undefined);
      onSaved(t("admin-scheduling:calendar.blockForm.saved"));
    } catch (cause) {
      fail(cause, sent);
    } finally {
      setPending(false);
    }
  };

  const cancelBlock = async () => {
    if (block === undefined) return;
    setPending(true);
    setError(undefined);
    try {
      await client.POST("/ring-blocks/{id}/cancellation", {
        body: {},
        params: { path: { id: block.id } },
      });
      onSaved(t("admin-scheduling:calendar.blockForm.cancelledDone"));
    } catch (cause) {
      fail(cause);
    } finally {
      setPending(false);
    }
  };

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save();
  };

  const conflictTime = (value: string | undefined) =>
    value === undefined ? "" : formatTime(value);

  return (
    <Drawer
      closeLabel={t("admin-scheduling:common.close")}
      onClose={onClose}
      open
      title={
        block === undefined
          ? t("admin-scheduling:calendar.blockForm.title")
          : t("admin-scheduling:calendar.blockForm.editTitle")
      }
    >
      <form className="planning-form calendar-drawer-form" noValidate onSubmit={submit}>
        {block && (
          <p>
            {t("admin-training:blocks.columns.createdBy")} · {block.createdByName || "—"}
          </p>
        )}
        {managed ? (
          <p className="planning-note planning-note--warning" role="note">
            {t("admin-scheduling:calendar.blockForm.managedByActivity")}{" "}
            <a
              href={`/activitats/${block.activityId ?? ""}`}
              onClick={(event) => {
                event.preventDefault();
                onNavigate(`/activitats/${block.activityId ?? ""}`);
              }}
            >
              {t("admin-scheduling:calendar.blockForm.openActivity")}
            </a>
          </p>
        ) : null}
        <fieldset className="planning-form__fieldset" disabled={readOnly || pending}>
          <FormField id="calendar-block-ring" label={t("admin-scheduling:calendar.blockForm.ring")}>
            <Select
              id="calendar-block-ring"
              onChange={(event) => {
                setRingId(event.currentTarget.value);
                dropBookings();
              }}
              value={ringId}
            >
              {activeRings.map((ring) => (
                <option key={ring.id} value={ring.id}>
                  {ring.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            {...errorProp(dateError)}
            id="calendar-block-date"
            label={t("admin-scheduling:calendar.blockForm.date")}
          >
            <Input
              aria-describedby={dateError === undefined ? undefined : "calendar-block-date-error"}
              aria-invalid={dateError !== undefined || undefined}
              autoComplete="off"
              id="calendar-block-date"
              type="date"
              onChange={(event) => {
                changeDate(event.currentTarget.value);
              }}
              placeholder={t("admin-scheduling:calendar.createForm.datePlaceholder")}
              required
              value={isoDate ?? ""}
            />
          </FormField>
          <div className="calendar-form__pair">
            <FormField
              id="calendar-block-from"
              label={t("admin-scheduling:calendar.blockForm.from")}
            >
              <Input
                type="text"
                autoComplete="off"
                inputMode="numeric"
                maxLength={5}
                placeholder="HH:mm"
                aria-invalid={timeError !== undefined || undefined}
                aria-describedby={timeError === undefined ? undefined : "calendar-block-to-error"}
                disabled={noTimes}
                id="calendar-block-from"
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  setFrom(next);
                  const time = blockTime(next);
                  if (
                    starts.includes(time) &&
                    ends.includes(end) &&
                    minutesOf(end) - minutesOf(time) < settings.trainingSlotMinutes
                  ) {
                    setTo(fitTo(time, end, ends));
                  }
                  if (timeError) setError(undefined);
                  dropBookings();
                }}
                onBlur={() => {
                  setFrom(start);
                }}
                value={noTimes ? "" : from}
              />
            </FormField>
            <FormField
              {...errorProp(timeError)}
              id="calendar-block-to"
              label={t("admin-scheduling:calendar.blockForm.to")}
            >
              <Input
                type="text"
                autoComplete="off"
                inputMode="numeric"
                maxLength={5}
                placeholder="HH:mm"
                aria-invalid={timeError !== undefined || undefined}
                aria-describedby={timeError === undefined ? undefined : "calendar-block-to-error"}
                disabled={noTimes}
                id="calendar-block-to"
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  setTo(next);
                  if (timeError) setError(undefined);
                  dropBookings();
                }}
                onBlur={() => {
                  setTo(end);
                }}
                value={noTimes ? "" : to}
              />
            </FormField>
          </div>
          <FormField id="calendar-block-kind" label={t("admin-scheduling:calendar.blockForm.kind")}>
            <Select
              id="calendar-block-kind"
              onChange={(event) => {
                const next = kinds.find((value) => value === event.currentTarget.value) ?? "BLOCK";
                setKind(next);
                if (!reasonsByKind[next].includes(reason))
                  setReason(reasonsByKind[next][0] ?? "OTHER");
              }}
              value={kind}
            >
              {kinds.map((value) => (
                <option key={value} value={value}>
                  {t(`enums:ringBlockKind.${value}`)}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            id="calendar-block-reason"
            label={t("admin-scheduling:calendar.blockForm.reason")}
          >
            <Select
              id="calendar-block-reason"
              onChange={(event) => {
                setReason(reasons.find((value) => value === event.currentTarget.value) ?? "OTHER");
              }}
              value={reason}
            >
              {(managed ? [reason] : reasons).map((value) => (
                <option key={value} value={value}>
                  {t(`enums:ringBlockReason.${value}`)}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField id="calendar-block-note" label={t("admin-scheduling:calendar.blockForm.note")}>
            <Textarea
              id="calendar-block-note"
              maxLength={200}
              onChange={(event) => {
                setNote(event.currentTarget.value);
              }}
              rows={2}
              value={note}
            />
          </FormField>
        </fieldset>
        {error?.field === "general" ? (
          <p className="ah-form-field__error" role="alert">
            {error.message}
          </p>
        ) : null}
        {conflicts.length === 0 ? null : (
          <div className="calendar-conflicts">
            <p>{t("admin-scheduling:calendar.blockForm.conflicts")}</p>
            <ul aria-label={t("admin-scheduling:calendar.blockForm.conflicts")}>
              {conflicts.map((conflict, index) => (
                <li key={`${conflict.label ?? ""}-${String(index)}`}>
                  {t("admin-scheduling:calendar.blockForm.conflictRow", {
                    from: conflictTime(conflict.from),
                    label: conflict.label ?? "",
                    to: conflictTime(conflict.to),
                  })}
                </li>
              ))}
            </ul>
          </div>
        )}
        {ringBookings?.placement !== placement ? null : (
          <div className="calendar-conflicts" role="alert">
            <p>
              <strong>{t("admin-scheduling:calendar.ringBookings.title")}</strong>
            </p>
            <p>{t("admin-scheduling:calendar.ringBookings.text")}</p>
            <RingBookingList bookings={ringBookings.bookings} />
            <div className="calendar-modal__actions">
              <Button
                onClick={() => {
                  setRingBookings(undefined);
                }}
                variant="ghost"
              >
                {t("admin-scheduling:calendar.ringBookings.back")}
              </Button>
              <Button loading={pending} onClick={() => void save(true)} variant="danger">
                {t("admin-scheduling:calendar.ringBookings.confirm")}
              </Button>
            </div>
          </div>
        )}
        {readOnly ? null : (
          <div className="planning-form__actions">
            {block === undefined ? null : (
              <Button disabled={pending} onClick={() => void cancelBlock()} variant="danger">
                {t("admin-scheduling:calendar.blockForm.cancel")}
              </Button>
            )}
            <Button
              disabled={isoDate !== undefined && noTimes}
              loading={pending}
              loadingLabel={t("admin-scheduling:common.saving")}
              type="submit"
            >
              {t("admin-scheduling:calendar.blockForm.submit")}
            </Button>
          </div>
        )}
      </form>
    </Drawer>
  );
}
