import { type ApiClient, type components, listFields } from "@agilityhub/api-client";
import { useSession } from "@agilityhub/auth";
import { useClubFormats } from "@agilityhub/i18n";
import { Badge, Button, Card, DataTable, FormField, Input, Select } from "@agilityhub/ui";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { BOOKING_STATE_TONES } from "./ClassRegistrantsPanel";
import { useResource } from "./shared";

type Row = components["schemas"]["BookingListItem"];
const fields = listFields([
  "classStartsAt",
  "levelNames",
  "ringName",
  "dogName",
  "state",
  "origin",
  "bookedAt",
  "cancelledAt",
]);

function minutes(time: string): number {
  const [hours, minute] = time.split(":").map(Number);
  return Number(hours) * 60 + Number(minute);
}

export function ClassBookingRegister({ client }: { client: ApiClient }) {
  const { t } = useTranslation(["admin-census", "census", "enums", "shell"]);
  const formats = useClubFormats();
  const includeInactive = useSession().roles.includes("ADMIN");
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search));
  const [page, setPage] = useState(0);
  const [dog, setDog] = useState(query.get("dog") ?? "");
  const [from, setFrom] = useState(query.get("from") ?? "");
  const [to, setTo] = useState(query.get("to") ?? "");
  const [weekday, setWeekday] = useState(query.get("weekday") ?? "");
  const [level, setLevel] = useState(query.get("level") ?? "");
  const [state, setState] = useState(query.get("state") ?? "");

  const levels = useResource(
    useCallback(async () => {
      const response = await client.GET("/levels", {
        params: { query: includeInactive ? { includeInactive: true } : {} },
      });
      return response.data?.items ?? [];
    }, [client, includeInactive]),
  );
  const list = useResource(
    useCallback(async () => {
      const filter: string[] = [];
      const dogId = query.get("dogId");
      const name = query.get("dog");
      if (dogId) filter.push(`dogId:eq:${dogId}`);
      else if (name) filter.push(`dogName:contains:${name}`);
      for (const [key, field] of Object.entries({
        memberId: "memberId",
        weekday: "weekday",
        level: "levelId",
        state: "state",
      })) {
        const value = query.get(key);
        if (value) filter.push(`${field}:eq:${value}`);
      }
      const start = query.get("from"),
        end = query.get("to");
      if (start) filter.push(`startMinute:gte:${String(minutes(start))}`);
      if (end) filter.push(`startMinute:lte:${String(minutes(end))}`);
      const result = await client.GET("/bookings", {
        params: { query: { fields, filter, page, size: 20, sort: ["classStartsAt,desc"] } },
      });
      if (!result.data) throw new TypeError("Missing booking page");
      return result.data;
    }, [client, page, query]),
  );
  const update = (params: URLSearchParams) => {
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${params.size ? `?${params.toString()}` : ""}`,
    );
    setQuery(params);
    setPage(0);
  };
  const all = <option value="">{t("admin-census:classRegister.all")}</option>;
  const empty = t("admin-census:values.empty");
  const dateTime = (value: string | null | undefined) =>
    value ? formats.formatDateTime(value) : empty;
  return (
    <section className="activities-page">
      <header className="activities-page__header">
        <h1>{t("shell:nav.classBookings")}</h1>
      </header>
      <Card>
        <form
          className="class-register__filters"
          onSubmit={(event) => {
            event.preventDefault();
            const next = new URLSearchParams();
            for (const [key, value] of Object.entries({
              dog: dog.trim(),
              from,
              to,
              weekday,
              level,
              state,
            })) {
              if (value) next.set(key, value);
            }
            if (dog.trim() === (query.get("dog") ?? "")) {
              for (const key of ["dogId", "memberId"]) {
                const value = query.get(key);
                if (value) next.set(key, value);
              }
            }
            update(next);
          }}
        >
          <FormField id="booking-dog" label={t("admin-census:bookings.columns.dog")}>
            <Input
              id="booking-dog"
              value={dog}
              onChange={(e) => {
                setDog(e.target.value);
              }}
            />
          </FormField>
          <FormField id="booking-from" label={t("admin-census:classRegister.from")}>
            <Input
              id="booking-from"
              type="time"
              max={to || undefined}
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
              }}
            />
          </FormField>
          <FormField id="booking-to" label={t("admin-census:classRegister.to")}>
            <Input
              id="booking-to"
              type="time"
              min={from || undefined}
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
              }}
            />
          </FormField>
          <FormField id="booking-weekday" label={t("admin-census:classRegister.weekday")}>
            <Select
              id="booking-weekday"
              value={weekday}
              onChange={(e) => {
                setWeekday(e.target.value);
              }}
            >
              {all}
              {Array.from({ length: 7 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {formats.formatPlainDate(`2026-08-${String(17 + i)}`, "weekdayLong")}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField id="booking-level" label={t("admin-census:classRegister.level")}>
            <Select
              id="booking-level"
              value={level}
              onChange={(e) => {
                setLevel(e.target.value);
              }}
            >
              {all}
              {levels.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField id="booking-state" label={t("admin-census:bookings.columns.state")}>
            <Select
              id="booking-state"
              value={state}
              onChange={(e) => {
                setState(e.target.value);
              }}
            >
              {all}
              {Object.keys(BOOKING_STATE_TONES).map((value) => (
                <option key={value} value={value}>
                  {t(`enums:bookingState.${value}`)}
                </option>
              ))}
            </Select>
          </FormField>
          <Button type="submit">{t("admin-census:classRegister.apply")}</Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setDog("");
              setFrom("");
              setTo("");
              setWeekday("");
              setLevel("");
              setState("");
              update(new URLSearchParams());
            }}
          >
            {t("census:list.clearFilters")}
          </Button>
        </form>
        {levels.error !== undefined && (
          <p role="alert">
            {t("admin-census:classRegister.levelError")}{" "}
            <Button variant="ghost" onClick={levels.reload}>
              {t("admin-census:bookings.retry")}
            </Button>
          </p>
        )}
      </Card>
      {list.error !== undefined && !list.loading ? (
        <p role="alert">
          {t("admin-census:bookings.error")}{" "}
          <Button variant="ghost" onClick={list.reload}>
            {t("admin-census:bookings.retry")}
          </Button>
        </p>
      ) : (
        <DataTable<Row>
          caption={t("shell:nav.classBookings")}
          rowKey={(row) => row.id}
          rows={list.loading ? [] : (list.data?.items ?? [])}
          loading={list.loading}
          loadingLabel={t("admin-census:bookings.loading")}
          empty={t("admin-census:bookings.noClasses")}
          columns={[
            {
              key: "when",
              header: t("admin-census:bookings.columns.when"),
              render: (row) => dateTime(row.classStartsAt),
            },
            {
              key: "level",
              header: t("admin-census:classRegister.level"),
              render: (row) => (row.levelNames?.length ? row.levelNames.join(", ") : empty),
            },
            {
              key: "ring",
              header: t("admin-census:bookings.columns.ring"),
              render: (row) => row.ringName ?? empty,
            },
            {
              key: "dog",
              header: t("admin-census:bookings.columns.dog"),
              render: (row) => (row.dogName?.trim() ? row.dogName : empty),
            },
            {
              key: "state",
              header: t("admin-census:bookings.columns.state"),
              render: (row) =>
                row.state ? (
                  <Badge tone={BOOKING_STATE_TONES[row.state]}>
                    {t(`enums:bookingState.${row.state}`)}
                  </Badge>
                ) : (
                  empty
                ),
            },
            {
              key: "origin",
              header: t("admin-census:bookings.columns.origin"),
              render: (row) => (row.origin ? t(`enums:bookingOrigin.${row.origin}`) : empty),
            },
            {
              key: "bookedAt",
              header: t("admin-census:bookings.columns.bookedAt"),
              render: (row) => dateTime(row.bookedAt),
            },
            {
              key: "cancelledAt",
              header: t("admin-census:bookings.columns.cancelledAt"),
              render: (row) => dateTime(row.cancelledAt),
            },
          ]}
        />
      )}
      {(list.data?.totalPages ?? 0) > 1 && (
        <div className="class-register__pages">
          <Button
            variant="ghost"
            disabled={list.loading || page === 0}
            onClick={() => {
              setPage(page - 1);
            }}
          >
            {t("census:list.previousPage")}
          </Button>
          {t("census:list.page", { page: page + 1, totalPages: list.data?.totalPages })}
          <Button
            variant="ghost"
            disabled={list.loading || page + 1 >= (list.data?.totalPages ?? 0)}
            onClick={() => {
              setPage(page + 1);
            }}
          >
            {t("census:list.nextPage")}
          </Button>
        </div>
      )}
    </section>
  );
}
