import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { createApiClient } from "@agilityhub/api-client";
import {
  catalogState,
  mockScenario,
  planningState,
  resetCatalogState,
  resetPlanningState,
  resetSettingsState,
} from "@agilityhub/api-client/mocks";
import brandingCanicFixture from "@agilityhub/api-client/mocks/branding-canic";
import { server } from "@agilityhub/api-client/mocks/server";
import { createI18n } from "@agilityhub/i18n";
import { type Branding, BrandingProvider } from "@agilityhub/ui";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { I18nextProvider } from "react-i18next";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { CalendarPage } from "./CalendarPage";

const branding: Branding = {
  ...brandingCanicFixture,
  theme: { ...brandingCanicFixture.theme, mode: "dark" },
};
// The D4 mockup is drawn on Wednesday 12 August 2026 (club-local week 2026-08-10…16).
const mockupNow = new Date("2026-08-12T08:00:00Z");

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});
beforeEach(() => {
  vi.useFakeTimers({ now: mockupNow, shouldAdvanceTime: true, toFake: ["Date"] });
  resetCatalogState();
  resetPlanningState();
  resetSettingsState();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  server.events.removeAllListeners();
  vi.useRealTimers();
  resetPlanningState();
  resetCatalogState();
  resetSettingsState();
  mockScenario("admin");
});
afterAll(() => {
  server.close();
});

async function renderCalendar({
  language = "ca",
  messages = {},
  modules = branding.modules,
  readOnly = false,
  search = "",
}: {
  language?: "ca" | "en" | "es";
  /** `admin-scheduling` messages replaced for this render (key → ICU message). */
  messages?: Readonly<Record<string, string>>;
  modules?: readonly string[];
  readOnly?: boolean;
  search?: string;
} = {}) {
  window.history.replaceState(null, "", `/calendari${search}`);
  const clubBranding: Branding = {
    ...branding,
    locales: language === "ca" ? branding.locales : ["ca", "es", "en"],
    modules: [...modules],
  };
  const i18n = await createI18n({
    branding: clubBranding,
    browserLanguages: [language],
    initialNamespaces: ["admin-scheduling", "enums", "errors"],
    storage: undefined,
  });
  if (Object.keys(messages).length > 0) {
    // A copy of the bundle: the loaded one is the locale file itself, shared by every test.
    const bundle = structuredClone(
      i18n.getResourceBundle(language, "admin-scheduling") as Record<string, unknown>,
    );
    for (const [key, message] of Object.entries(messages)) {
      const path = key.split(".");
      const leaf = path.pop() ?? key;
      let node = bundle;
      for (const part of path) node = node[part] as Record<string, unknown>;
      node[leaf] = message;
    }
    i18n.addResourceBundle(language, "admin-scheduling", bundle, false, true);
  }
  const client = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
  const onNavigate = vi.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <BrandingProvider branding={clubBranding}>
        <CalendarPage client={client} onNavigate={onNavigate} readOnly={readOnly} />
      </BrandingProvider>
    </I18nextProvider>,
  );
  return { client, onNavigate };
}

const WEDNESDAY_1850 = "cls-2026-08-12-1850-0";

/** Another admin's change, straight to the mock api: it bumps the class version. */
async function concurrentPatch(
  client: ReturnType<typeof createApiClient>,
  body: { capacity?: number; version: number },
) {
  await client.PATCH("/class-sessions/{id}", { body, params: { path: { id: WEDNESDAY_1850 } } });
}

function optionValues(select: HTMLElement): string[] {
  const options =
    select instanceof HTMLInputElement
      ? (select.list?.options ?? [])
      : (select as HTMLSelectElement).options;
  return [...options].map((option) => option.value);
}

function minutesOfDay(time: string): number {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** The form of a submit button (to submit it while the button is disabled). */
function formOf(element: HTMLElement): HTMLFormElement {
  const form = element.closest("form");
  if (form === null) throw new TypeError("Missing form");
  return form;
}

/** Lets a request that should not exist reach the capture before asserting it did not. */
function settle(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 50);
  });
}

function selectedLabel(select: HTMLElement): string | undefined {
  const element = select as HTMLSelectElement;
  return element.options[element.selectedIndex]?.textContent ?? undefined;
}

function openingHoursWithShortSaturday() {
  const day = { close: "22:00", open: "07:00" };
  return http.get("*/api/v1/club/opening-hours", () =>
    HttpResponse.json({
      key: "club.openingHours",
      value: {
        FRIDAY: day,
        MONDAY: day,
        SATURDAY: { close: "14:00", open: "09:00" },
        SUNDAY: day,
        THURSDAY: day,
        TUESDAY: day,
        WEDNESDAY: day,
      },
    }),
  );
}

const weekdays = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
] as const;

/** `club.openingHours` of the mock club, changed through the api (R-02-09: an absent day is closed). */
async function putOpeningHours(open: string, close: string, days: readonly string[] = weekdays) {
  const api = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
  const current = await api.GET("/club/opening-hours");
  await api.PUT("/club/opening-hours", {
    body: {
      value: Object.fromEntries(days.map((day) => [day, { close, open }])),
      version: current.data?.version ?? 1,
    },
  });
}

/** Captures the JSON bodies of the requests that match `method` and the path suffix. */
function captureBodies(method: string, pathSuffix: string): Record<string, unknown>[] {
  const bodies: Record<string, unknown>[] = [];
  server.events.on("request:start", ({ request }) => {
    if (request.method === method && new URL(request.url).pathname.endsWith(pathSuffix)) {
      void request
        .clone()
        .json()
        .then((body: Record<string, unknown>) => bodies.push(body));
    }
  });
  return bodies;
}

/** A calendar refetch that waits until `release()` once `hold` is set. */
function heldCalendar() {
  let resolveHeld: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    resolveHeld = resolve;
  });
  const control = {
    hold: false,
    release: () => {
      resolveHeld();
    },
  };
  // Resolvers that return nothing fall through to the stateful mock once released.
  server.use(
    http.get("*/api/v1/weeks/:id/calendar", async () => {
      if (control.hold) await held;
    }),
  );
  return control;
}

function grid(range: RegExp) {
  return screen.findByRole("table", { name: range });
}

function selectedCard() {
  return screen.getByRole("region", { name: /^Classe seleccionada/u });
}

/** Every editor and action of the selected ACTIVE class card. */
function cardEditors() {
  const card = selectedCard();
  return [
    within(card).getByRole("spinbutton"),
    within(card).getByLabelText("Pista"),
    within(card).getByLabelText("Hora"),
    within(card).getByLabelText("Descripció"),
    within(card).getByRole("button", { name: /^Nivells/u }),
    within(card).getByRole("button", { name: "Exempta de la revisió de les 7:30" }),
    within(card).getByRole("button", { name: "ACCEPTA" }),
    within(card).getByRole("button", { name: "ANUL·LA LA CLASSE" }),
    within(card).getByRole("button", { name: "ELIMINA" }),
  ];
}

const STALE_MESSAGE =
  "Aquest element s'ha modificat des d'un altre lloc. Actualitza'l i torna-ho a provar.";
const INVALID_STATE_MESSAGE = "Aquest element no està en un estat vàlid per a aquesta operació.";
const CLOSED_DAY = "El club està tancat aquest dia";
const VISIBLE_NOW = "Els alumnes la veuran de seguida";

/** A class on Sunday 16, created while the club still opened on Sundays. */
async function createSundayClass() {
  const api = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
  const created = await api.POST("/class-sessions", {
    body: {
      date: "2026-08-16",
      endTime: "11:00",
      instructorIds: ["instructor-marc"],
      levelIds: ["level-b"],
      ringId: "ring-central",
      startTime: "10:00",
    },
  });
  if (created.data === undefined) throw new TypeError("Missing the Sunday class");
  return created.data;
}

describe("E3-W07 step 9 a D1 risk row opens D4 on its class", () => {
  it("selects the class of `?classe=` in the week of `?setmana=`", async () => {
    await renderCalendar({ search: `?classe=${WEDNESDAY_1850}&estat=actives&setmana=2026-08-10` });
    const week = await grid(/del 10 al 16 d.agost$/u);
    expect(selectedCard()).toHaveTextContent(
      "Classe seleccionada — dc 12 · 18:50 · B+C · Central · Marc",
    );
    // E7-W03: the class cell carries the api's id (the real-core spec selects by it).
    const cell = week.querySelector(`[data-class-id="${WEDNESDAY_1850}"]`);
    expect(cell).toHaveAttribute("aria-pressed", "true");
  });
});

describe("T-06-28 D4 / D4b / D4c class calendar (front half, MSW)", () => {
  it("opens «Esborrany» on the first week with drafts, with the validation card and its count", async () => {
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    expect(screen.getByRole("button", { name: "Setmana" })).toHaveTextContent(
      "Setmana en curs · del 10 al 16 d’agost",
    );
    expect(window.location.search).toBe("?estat=actives&setmana=2026-08-10");

    fireEvent.click(screen.getByRole("button", { name: "Esborrany" }));
    const drafts = await grid(/del 17 al 23 d.agost$/u);
    expect(window.location.search).toBe("?estat=esborrany&setmana=2026-08-17");
    expect(screen.getByRole("button", { name: "Setmana" })).toHaveTextContent(
      "Setmana vinent · del 17 al 23 d’agost",
    );
    expect(drafts.querySelectorAll(".ah-schedule-cell--dashed")).toHaveLength(28);
    expect(
      screen.getByText(
        "contorn discontinu = esborrany (els alumnes encara no la veuen) · Clica el nom d'un dia per veure'l per pista o per instructor",
      ),
    ).toBeVisible();

    const validation = screen.getByRole("region", { name: "Validació de la setmana" });
    expect(validation).toHaveTextContent(
      "Setmana vinent · del 17 al 23 d’agost · 28 classes en esborrany · cap incoherència",
    );
    expect(within(validation).getByText("28 classes").tagName).toBe("STRONG");
    expect(validation).toHaveTextContent(
      "En validar, les 28 classes passen a actives alhora i els alumnes ja les poden reservar. No es pot validar una classe sola.",
    );
    expect(within(validation).getByRole("button", { name: "VALIDAR LA SETMANA" })).toBeEnabled();

    // ‹ › move inside the filter: the next week with drafts has an inconsistency.
    fireEvent.click(screen.getByRole("button", { name: "Setmana següent" }));
    await grid(/del 24 al 30 d.agost$/u);
    const blocked = screen.getByRole("region", { name: "Validació de la setmana" });
    // Neither current nor next: the summary starts with the range only (step 1).
    expect(blocked.querySelector(".calendar-validation-card__summary")).toHaveTextContent(
      /^del 24 al 30 d’agost · 6 classes en esborrany · 1 incoherència$/u,
    );
    expect(within(blocked).getByRole("button", { name: "VALIDAR LA SETMANA" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Setmana següent" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /pista Central amb dues classes alhora/u }),
    ).toBeVisible();
  });

  it("[VALIDAR LA SETMANA] turns every draft of the week active at once", async () => {
    await renderCalendar({ search: "?estat=esborrany" });
    await grid(/del 17 al 23 d.agost$/u);

    fireEvent.click(screen.getByRole("button", { name: "VALIDAR LA SETMANA" }));
    const dialog = await screen.findByRole("dialog", { name: "Validació de la setmana" });
    fireEvent.click(within(dialog).getByRole("button", { name: "VALIDAR LA SETMANA" }));

    expect(await screen.findByText("28 classes validades")).toBeVisible();
    await waitFor(() => {
      expect(window.location.search).toBe("?estat=actives&setmana=2026-08-17");
    });
    expect(screen.getByRole("button", { name: "Actives" })).toHaveAttribute("aria-pressed", "true");
    const active = await grid(/del 17 al 23 d.agost$/u);
    await waitFor(() => {
      expect(active.querySelectorAll("button.ah-schedule-cell")).toHaveLength(28);
    });
    expect(active.querySelectorAll(".ah-schedule-cell--dashed")).toHaveLength(0);
    expect(within(active).getAllByText("0/5").length).toBeGreaterThan(0);
  });

  it("cancels an active class with registrants through D4c: four rows, text required, «ANUL·LA I AVISA ELS 4 ALUMNES»", async () => {
    const keys: string[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.method === "POST" && request.url.endsWith("/cancellation")) {
        keys.push(request.headers.get("Idempotency-Key") ?? "");
      }
    });
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);

    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C · 4\/5 \+2/u }));
    expect(selectedCard()).toHaveTextContent(
      "Classe seleccionada — dc 12 · 18:50 · B+C · Central · Marcactiva4/5 +2",
    );
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ANUL·LA LA CLASSE" }));

    const dialog = await screen.findByRole("dialog", {
      name: "Anul·lar la classe — dc 12 · 18:50 · B+C · Central · Marc",
    });
    expect(dialog).toHaveTextContent(
      "Aquesta classe té 4 alumnes inscrits. Si l'anul·les, rebran un avís a l'app, per correu i per SMS amb el text que escriguis a sota.",
    );
    const rows = within(
      within(dialog).getByRole("table", { name: "Alumnes inscrits" }),
    ).getAllByRole("row");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Laura Serra + DunaCapp · correu · SMS (2 telèfons)",
      "Marc Prats + Chun-liBapp · correu · SMS",
      "Aina Roca + NassBapp · correu · SMS",
      "Biel Puig + ThaiCapp · correu · SMS",
    ]);
    expect(dialog).toHaveTextContent(
      "S'envia amb la plantilla «Classe anul·lada pel club» · també a la llista d'espera (2)",
    );
    const confirm = within(dialog).getByRole("button", { name: "ANUL·LA I AVISA ELS 4 ALUMNES" });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Text de l'avís"), {
      target: { value: "La classe queda anul·lada per la pluja. Disculpeu les molèsties!" },
    });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);

    expect(await screen.findByText("Classe anul·lada")).toBeVisible();
    await waitFor(() =>
      expect(
        within(week).queryByRole("button", { name: /^dc 12 18:50 · B/u }),
      ).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Anul·lades" }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: /^dc 12 18:50 · B\+C · 0\/5 · anul·lada · pel club/u,
        }),
      ).toBeVisible();
    });
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/u);
  });

  it("[ELIMINA] of an active class goes through the same D4c modal", async () => {
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);

    // PLAN-02: a class still ahead (Friday); a started one offers no [ELIMINA].
    fireEvent.click(within(week).getByRole("button", { name: /^dv 14 18:50 · A\+B · 4\/5/u }));
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ELIMINA" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Anul·lar la classe — dv 14 · 18:50 · A+B · Central · Laura",
    });
    const confirm = within(dialog).getByRole("button", { name: "ANUL·LA I AVISA ELS 4 ALUMNES" });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Text de l'avís"), {
      target: { value: "Eliminem la classe." },
    });
    fireEvent.click(confirm);

    expect(await screen.findByText("Classe eliminada")).toBeVisible();
    await waitFor(() =>
      expect(
        within(week).queryByRole("button", { name: /^dv 14 18:50 · A/u }),
      ).not.toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Anul·lades" }));
    const cancelled = await grid(/del 10 al 16 d.agost$/u);
    await waitFor(() => {
      expect(cancelled.querySelectorAll("button.ah-schedule-cell--struck")).toHaveLength(2);
    });
  });

  it("PLAN-02: a class that has started offers neither [ANUL·LA LA CLASSE] nor [ELIMINA]; one still ahead offers both", async () => {
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);

    // Tuesday 11 18:50 is still ACTIVE (bookings, attendance) but started before the mockup's Wednesday.
    fireEvent.click(within(week).getByRole("button", { name: /^dt 11 18:50 · A\+B · 3\/5/u }));
    expect(selectedCard()).toHaveTextContent("Classe seleccionada — dt 11 · 18:50 · A+B");
    expect(within(selectedCard()).queryByRole("button", { name: "ANUL·LA LA CLASSE" })).toBeNull();
    expect(within(selectedCard()).queryByRole("button", { name: "ELIMINA" })).toBeNull();
    expect(within(selectedCard()).getByRole("button", { name: "ACCEPTA" })).toBeVisible();

    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    await waitFor(() => {
      expect(selectedCard()).toHaveTextContent("Classe seleccionada — dc 12 · 18:50 · B+C");
    });
    expect(within(selectedCard()).getByRole("button", { name: "ANUL·LA LA CLASSE" })).toBeVisible();
    expect(within(selectedCard()).getByRole("button", { name: "ELIMINA" })).toBeVisible();
  });

  it("R-06-09 saves the diff with the version; STALE_VERSION keeps its message after the refetch remounts the card", async () => {
    const { client } = await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));

    const accept = within(selectedCard()).getByRole("button", { name: "ACCEPTA" });
    const exempt = within(selectedCard()).getByRole("button", {
      name: "Exempta de la revisió de les 7:30",
    });
    expect(accept).toBeDisabled();
    expect(exempt).toBeEnabled();
    fireEvent.change(within(selectedCard()).getByRole("spinbutton"), { target: { value: "3" } });
    // Unsaved chip edits: the exemption (which reloads the class) waits for them.
    expect(exempt).toBeDisabled();
    fireEvent.click(accept);
    expect(
      await within(selectedCard()).findByText(
        "La capacitat no pot ser inferior a les reserves actuals.",
      ),
    ).toBeVisible();

    // Another admin raises the limit to 7 meanwhile: the class is now at version 2.
    await concurrentPatch(client, { capacity: 7, version: 1 });
    const bodies: unknown[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.method === "PATCH") {
        void request
          .clone()
          .json()
          .then((body: unknown) => bodies.push(body));
      }
    });
    fireEvent.change(within(selectedCard()).getByRole("spinbutton"), { target: { value: "6" } });
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ACCEPTA" }));

    // The refetch brings version 2, so the card remounts with the other admin's limit…
    await waitFor(() => {
      expect(
        within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C · 4\/7 \+2/u }),
      ).toBeVisible();
    });
    await waitFor(() => {
      expect(within(selectedCard()).getByRole("spinbutton")).toHaveValue(7);
    });
    // …and the conflict message is still on the page.
    expect(
      screen.getByText(
        "Aquest element s'ha modificat des d'un altre lloc. Actualitza'l i torna-ho a provar.",
      ),
    ).toBeVisible();
    expect(bodies).toEqual([{ capacity: 6, version: 1 }]);

    fireEvent.change(within(selectedCard()).getByRole("spinbutton"), { target: { value: "6" } });
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ACCEPTA" }));
    expect(await screen.findByText("Canvis desats")).toBeVisible();
    await waitFor(() => {
      expect(
        within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C · 4\/6 \+2/u }),
      ).toBeVisible();
    });
    expect(bodies).toEqual([
      { capacity: 6, version: 1 },
      { capacity: 6, version: 2 },
    ]);
    server.events.removeAllListeners();
  });

  it("R-06-09 keeps the INVALID_STATE message of the «Exempta…» toggle after the refetch", async () => {
    const { client } = await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    // Another admin cancels the class meanwhile (new state, new version).
    await client.POST("/class-sessions/{id}/cancellation", {
      body: { adminText: "Plou massa.", reason: "CLUB_MANUAL" },
      params: { header: { "Idempotency-Key": "concurrent-cancel" }, path: { id: WEDNESDAY_1850 } },
    });
    fireEvent.click(
      within(selectedCard()).getByRole("button", { name: "Exempta de la revisió de les 7:30" }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: /^Classe seleccionada/u }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByText("Aquest element no està en un estat vàlid per a aquesta operació."),
    ).toBeVisible();
  });

  it("R-06-05 moving a class onto training bookings asks first and resends with cancelBookings", async () => {
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    const bodies: unknown[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.method === "PATCH") {
        void request
          .clone()
          .json()
          .then((body: unknown) => bodies.push(body));
      }
    });
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    fireEvent.change(within(selectedCard()).getByLabelText("Pista"), {
      target: { value: "ring-muntanya" },
    });
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ACCEPTA" }));

    const dialog = await screen.findByRole("dialog", {
      name: "Aquesta pista té reserves d'entrenament",
    });
    expect(
      within(dialog)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Clara Font + Trevi"]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Anul·la les reserves i desa" }));

    expect(await screen.findByText("Canvis desats")).toBeVisible();
    await waitFor(() => {
      expect(
        within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C · 4\/5 \+2 · Muntanya/u }),
      ).toBeVisible();
    });
    expect(bodies).toEqual([
      { ringId: "ring-muntanya", version: 1 },
      { cancelBookings: true, ringId: "ring-muntanya", version: 1 },
    ]);
    server.events.removeAllListeners();
  });

  it("R-06-10 D4c with only a waitlist: no «0 alumnes», a waitlist intro and button", async () => {
    server.use(
      http.get("*/api/v1/class-sessions/:id/cancellation-preview", () =>
        HttpResponse.json({ bookings: [], waitlistCount: 2 }),
      ),
    );
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ANUL·LA LA CLASSE" }));

    const dialog = await screen.findByRole("dialog", {
      name: "Anul·lar la classe — dc 12 · 18:50 · B+C · Central · Marc",
    });
    expect(dialog).toHaveTextContent(
      "Aquesta classe no té alumnes inscrits, però té 2 alumnes a la llista d'espera. Si l'anul·les, rebran un avís a l'app, per correu i per SMS amb el text que escriguis a sota.",
    );
    expect(within(dialog).getByText("2 alumnes a la llista d'espera").tagName).toBe("STRONG");
    expect(dialog).not.toHaveTextContent(/\b0 alumnes/u);
    expect(within(dialog).queryByRole("table")).not.toBeInTheDocument();
    expect(dialog).toHaveTextContent(
      "S'envia amb la plantilla «Classe anul·lada pel club» · també a la llista d'espera (2)",
    );
    const confirm = within(dialog).getByRole("button", {
      name: "ANUL·LA I AVISA LA LLISTA D'ESPERA",
    });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Text de l'avís"), {
      target: { value: "Plou massa." },
    });
    expect(confirm).toBeEnabled();
  });

  it("R-06-11 the block drawer starts on the club-local today and a Saturday date offers Saturday's hours only", async () => {
    server.use(openingHoursWithShortSaturday());
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);

    fireEvent.click(screen.getByRole("button", { name: "Bloqueja pista" }));
    const drawer = await screen.findByRole("dialog", { name: "Bloqueja pista" });
    // No date yet: the options of today (Wednesday 12, 7:00–22:00).
    expect(within(drawer).getByLabelText("De")).toHaveValue("07:00");
    fireEvent.change(within(drawer).getByLabelText("Data"), { target: { value: "2026-08-15" } });

    const from = within(drawer).getByLabelText("De");
    const to = within(drawer).getByLabelText("A");
    expect(from).toHaveAttribute("type", "text");
    expect(to).toHaveAttribute("type", "text");
    expect(from).not.toHaveAttribute("list");
    expect(to).not.toHaveAttribute("list");
    expect(from).toHaveValue("09:00");
    expect(to).toHaveValue("09:30");

    // A later start keeps the minimum length and never leaves the opening hours.
    fireEvent.change(from, { target: { value: "13:30" } });
    expect(to).toHaveValue("14:00");
    fireEvent.change(from, { target: { value: "930" } });
    fireEvent.blur(from);
    expect(from).toHaveValue("09:30");
    fireEvent.change(to, { target: { value: "14:10" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "DESA EL BLOQUEIG" }));
    expect(within(drawer).getByRole("alert")).toHaveTextContent("fora de l'horari");
  });

  it("R-06-09 [Crear classe] clamps its start and end times to a Saturday's hours", async () => {
    server.use(openingHoursWithShortSaturday());
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);

    fireEvent.click(screen.getByRole("button", { name: "Crear classe" }));
    const drawer = await screen.findByRole("dialog", { name: "Crear classe" });
    expect(within(drawer).getByLabelText("Inici")).toHaveValue("07:00");
    expect(within(drawer).getByLabelText("Final")).toHaveValue("08:00");
    fireEvent.change(within(drawer).getByLabelText("Data"), { target: { value: "2026-08-15" } });

    const start = within(drawer).getByLabelText("Inici");
    const end = within(drawer).getByLabelText("Final");
    await waitFor(() => {
      expect(optionValues(start)[0]).toBe("09:00");
    });
    expect(optionValues(start).at(-1)).toBe("13:50");
    expect(optionValues(end).at(-1)).toBe("14:00");
    expect(optionValues(end).every((time) => time >= "09:10" && time <= "14:00")).toBe(true);
    expect(start).toHaveValue("09:00");
    expect(end).toHaveValue("10:00");

    // The last start keeps the class length only up to the closing time (13:50 + 1 h → 14:00).
    fireEvent.change(start, { target: { value: "13:50" } });
    expect(start).toHaveValue("13:50");
    expect(end).toHaveValue("14:00");
    expect(optionValues(end).every((time) => time <= "14:00")).toBe(true);
  });

  it("R-06-11 a new ring after RING_HAS_BOOKINGS drops the confirmation: no cancelBookings for a ring not shown", async () => {
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    const bodies: Record<string, unknown>[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.method === "POST" && new URL(request.url).pathname.endsWith("/ring-blocks")) {
        void request
          .clone()
          .json()
          .then((body: Record<string, unknown>) => bodies.push(body));
      }
    });

    fireEvent.click(screen.getByRole("button", { name: "Bloqueja pista" }));
    const drawer = await screen.findByRole("dialog", { name: "Bloqueja pista" });
    fireEvent.change(within(drawer).getByLabelText("Pista"), {
      target: { value: "ring-muntanya" },
    });
    fireEvent.change(within(drawer).getByLabelText("Data"), { target: { value: "2026-08-12" } });
    fireEvent.change(within(drawer).getByLabelText("De"), { target: { value: "19:00" } });
    fireEvent.change(within(drawer).getByLabelText("A"), { target: { value: "19:30" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "DESA EL BLOQUEIG" }));
    expect(await within(drawer).findByText("Clara Font + Trevi")).toBeVisible();
    expect(
      within(drawer).getByRole("button", { name: "Anul·la les reserves i desa" }),
    ).toBeVisible();

    fireEvent.change(within(drawer).getByLabelText("Pista"), { target: { value: "ring-cadells" } });
    expect(within(drawer).queryByText("Clara Font + Trevi")).not.toBeInTheDocument();
    expect(
      within(drawer).queryByRole("button", { name: "Anul·la les reserves i desa" }),
    ).not.toBeInTheDocument();

    fireEvent.click(within(drawer).getByRole("button", { name: "DESA EL BLOQUEIG" }));
    expect(await screen.findByText("Bloqueig desat")).toBeVisible();
    await waitFor(() => {
      expect(bodies.map((body) => body.ringId)).toEqual(["ring-muntanya", "ring-cadells"]);
    });
    expect(bodies.some((body) => "cancelBookings" in body)).toBe(false);
    server.events.removeAllListeners();
  });

  it("R-06-09 [Crear classe]: a new time or ring after RING_HAS_BOOKINGS drops the confirmation", async () => {
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    const bodies: Record<string, unknown>[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.method === "POST" && new URL(request.url).pathname.endsWith("/class-sessions")) {
        void request
          .clone()
          .json()
          .then((body: Record<string, unknown>) => bodies.push(body));
      }
    });

    fireEvent.click(screen.getByRole("button", { name: "Crear classe" }));
    const drawer = await screen.findByRole("dialog", { name: "Crear classe" });
    fireEvent.change(within(drawer).getByLabelText("Data"), { target: { value: "2026-08-12" } });
    await waitFor(() => {
      expect(within(drawer).getByLabelText("Inici")).toBeEnabled();
    });
    fireEvent.change(within(drawer).getByLabelText("Inici"), { target: { value: "19:00" } });
    fireEvent.click(within(drawer).getByRole("radio", { name: "Muntanya" }));
    fireEvent.click(within(drawer).getByRole("button", { name: "B" }));
    fireEvent.click(within(drawer).getByRole("button", { name: "CREA LA CLASSE" }));
    expect(await within(drawer).findByText("Clara Font + Trevi")).toBeVisible();

    // Another start: the list answered for 19:00 no longer applies.
    fireEvent.change(within(drawer).getByLabelText("Inici"), { target: { value: "19:10" } });
    expect(within(drawer).queryByText("Clara Font + Trevi")).not.toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("button", { name: "CREA LA CLASSE" }));
    expect(await within(drawer).findByText("Clara Font + Trevi")).toBeVisible();

    // Another ring: same thing, and the new ring is saved without cancelBookings.
    fireEvent.click(within(drawer).getByRole("radio", { name: "Cadells" }));
    expect(
      within(drawer).queryByRole("button", { name: "Anul·la les reserves i desa" }),
    ).not.toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("button", { name: "CREA LA CLASSE" }));
    await waitFor(() => {
      expect(bodies.map((body) => body.ringId)).toEqual([
        "ring-muntanya",
        "ring-muntanya",
        "ring-cadells",
      ]);
    });
    expect(bodies.some((body) => "cancelBookings" in body)).toBe(false);
    expect(await screen.findByText("Classe creada")).toBeVisible();
    server.events.removeAllListeners();
  });

  it("R-06-09 [Crear classe]: a RING_HAS_BOOKINGS answer that arrives after a ring change is dropped", async () => {
    let releaseFirst: () => void = () => undefined;
    const firstHeld = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let calls = 0;
    // Only the first POST waits; returning nothing falls through to the stateful mock.
    server.use(
      http.post("*/api/v1/class-sessions", async () => {
        calls += 1;
        if (calls === 1) await firstHeld;
      }),
    );
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    const bodies: Record<string, unknown>[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.method === "POST" && new URL(request.url).pathname.endsWith("/class-sessions")) {
        void request
          .clone()
          .json()
          .then((body: Record<string, unknown>) => bodies.push(body));
      }
    });

    fireEvent.click(screen.getByRole("button", { name: "Crear classe" }));
    const drawer = await screen.findByRole("dialog", { name: "Crear classe" });
    fireEvent.change(within(drawer).getByLabelText("Data"), { target: { value: "2026-08-12" } });
    await waitFor(() => {
      expect(within(drawer).getByLabelText("Inici")).toBeEnabled();
    });
    fireEvent.change(within(drawer).getByLabelText("Inici"), { target: { value: "19:00" } });
    fireEvent.click(within(drawer).getByRole("radio", { name: "Muntanya" }));
    fireEvent.click(within(drawer).getByRole("button", { name: "B" }));
    const submit = () => within(drawer).getByRole("button", { name: /^CREA LA CLASSE/u });
    fireEvent.click(submit());
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(submit()).toBeDisabled();

    // The Muntanya request is still pending when the admin picks Cadells; then its answer arrives.
    fireEvent.click(within(drawer).getByRole("radio", { name: "Cadells" }));
    releaseFirst();
    await waitFor(() => {
      expect(submit()).toBeEnabled();
    });
    expect(within(drawer).queryByText("Clara Font + Trevi")).not.toBeInTheDocument();
    expect(
      within(drawer).queryByRole("button", { name: "Anul·la les reserves i desa" }),
    ).not.toBeInTheDocument();
    // Dropped, not hidden: going back to Muntanya does not revive the old list either.
    fireEvent.click(within(drawer).getByRole("radio", { name: "Muntanya" }));
    expect(within(drawer).queryByText("Clara Font + Trevi")).not.toBeInTheDocument();

    fireEvent.click(within(drawer).getByRole("radio", { name: "Cadells" }));
    fireEvent.click(submit());
    expect(await screen.findByText("Classe creada")).toBeVisible();
    await waitFor(() => {
      expect(bodies.map((body) => body.ringId)).toEqual(["ring-muntanya", "ring-cadells"]);
    });
    expect(bodies.some((body) => "cancelBookings" in body)).toBe(false);
    server.events.removeAllListeners();
  });

  it("R-06-11 the block drawer locks ring, date and times until a delayed RING_HAS_BOOKINGS arrives", async () => {
    let releaseFirst: () => void = () => undefined;
    const firstHeld = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let calls = 0;
    server.use(
      http.post("*/api/v1/ring-blocks", async () => {
        calls += 1;
        if (calls === 1) await firstHeld;
      }),
    );
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    const bodies: Record<string, unknown>[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.method === "POST" && new URL(request.url).pathname.endsWith("/ring-blocks")) {
        void request
          .clone()
          .json()
          .then((body: Record<string, unknown>) => bodies.push(body));
      }
    });

    fireEvent.click(screen.getByRole("button", { name: "Bloqueja pista" }));
    const drawer = await screen.findByRole("dialog", { name: "Bloqueja pista" });
    const placement = () => [
      within(drawer).getByLabelText("Pista"),
      within(drawer).getByLabelText("Data"),
      within(drawer).getByLabelText("De"),
      within(drawer).getByLabelText("A"),
    ];
    fireEvent.change(within(drawer).getByLabelText("Pista"), {
      target: { value: "ring-muntanya" },
    });
    fireEvent.change(within(drawer).getByLabelText("Data"), { target: { value: "2026-08-12" } });
    fireEvent.change(within(drawer).getByLabelText("De"), { target: { value: "19:00" } });
    fireEvent.change(within(drawer).getByLabelText("A"), { target: { value: "19:30" } });
    fireEvent.click(within(drawer).getByRole("button", { name: /^DESA EL BLOQUEIG/u }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    // While the request is pending, the ring, date and times cannot change.
    for (const field of placement()) expect(field).toBeDisabled();

    releaseFirst();
    expect(await within(drawer).findByText("Clara Font + Trevi")).toBeVisible();
    for (const field of placement()) expect(field).toBeEnabled();
    expect(within(drawer).getByLabelText("Pista")).toHaveValue("ring-muntanya");
    // The confirmation resends the placement that was answered, the one still shown.
    fireEvent.click(within(drawer).getByRole("button", { name: "Anul·la les reserves i desa" }));
    expect(await screen.findByText("Bloqueig desat")).toBeVisible();
    await waitFor(() => {
      expect(bodies.map((body) => [body.ringId, body.cancelBookings])).toEqual([
        ["ring-muntanya", undefined],
        ["ring-muntanya", true],
      ]);
    });
    server.events.removeAllListeners();
  });

  it("R-06-09 keeps every editor disabled from [ACCEPTA] until the saved version is shown", async () => {
    let releasePatch: () => void = () => undefined;
    const patchHeld = new Promise<void>((resolve) => {
      releasePatch = resolve;
    });
    let holdCalendar = false;
    let releaseCalendar: () => void = () => undefined;
    const calendarHeld = new Promise<void>((resolve) => {
      releaseCalendar = resolve;
    });
    // Resolvers that return nothing fall through to the stateful mock once released.
    server.use(
      http.patch("*/api/v1/class-sessions/:id", async () => {
        await patchHeld;
      }),
      http.get("*/api/v1/weeks/:id/calendar", async () => {
        if (holdCalendar) await calendarHeld;
      }),
    );
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    fireEvent.change(within(selectedCard()).getByRole("spinbutton"), { target: { value: "6" } });
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ACCEPTA" }));

    const editors = () => [
      within(selectedCard()).getByRole("spinbutton"),
      within(selectedCard()).getByLabelText("Pista"),
      within(selectedCard()).getByLabelText("Hora"),
      within(selectedCard()).getByLabelText("Descripció"),
      within(selectedCard()).getByRole("button", { name: /^Nivells/u }),
      within(selectedCard()).getByRole("button", { name: "Exempta de la revisió de les 7:30" }),
      within(selectedCard()).getByRole("button", { name: "ANUL·LA LA CLASSE" }),
      within(selectedCard()).getByRole("button", { name: "ELIMINA" }),
    ];
    // The PATCH is on its way: nothing can be edited.
    await waitFor(() => {
      for (const editor of editors()) expect(editor).toBeDisabled();
    });

    // The PATCH answers, the refetch is still on its way: still nothing can be edited.
    holdCalendar = true;
    releasePatch();
    expect(await screen.findByText("Canvis desats")).toBeVisible();
    for (const editor of editors()) expect(editor).toBeDisabled();
    expect(within(selectedCard()).getByRole("spinbutton")).toHaveValue(6);

    // The new version arrives: the card shows the saved values and is editable again.
    releaseCalendar();
    await waitFor(() => {
      expect(
        within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C · 4\/6 \+2/u }),
      ).toBeVisible();
    });
    await waitFor(() => {
      expect(within(selectedCard()).getByRole("spinbutton")).toBeEnabled();
    });
    expect(within(selectedCard()).getByRole("spinbutton")).toHaveValue(6);
    expect(within(selectedCard()).getByRole("button", { name: "ACCEPTA" })).toBeDisabled();
  });

  it("R-06-09 corrects the instructor of a finished class without enabling the other planning fields", async () => {
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    const bodies = captureBodies("PATCH", "");
    fireEvent.click(within(week).getByRole("button", { name: /^dl 10 0?8:30 · A\+B/u }));
    const card = within(selectedCard());
    const instructor = card.getByLabelText("Instructor");
    expect(card.queryByRole("spinbutton")).toBeNull();
    expect(card.queryByLabelText("Hora")).toBeNull();
    expect(card.getByLabelText("Notes")).toBeEnabled();
    fireEvent.change(instructor, { target: { value: "instructor-marc" } });
    fireEvent.click(card.getByRole("button", { name: "ACCEPTA" }));
    await waitFor(() =>
      expect(within(selectedCard()).getByLabelText("Instructor")).toHaveValue("instructor-marc"),
    );
    await waitFor(() =>
      expect(within(selectedCard()).getByRole("button", { name: "ACCEPTA" })).toBeDisabled(),
    );
    expect(bodies).toHaveLength(1);
    expect(bodies[0]?.version).toBeTypeOf("number");
    expect(bodies[0]).toEqual({ version: bodies[0]?.version, instructorIds: ["instructor-marc"] });
  });

  it("shows the value the class holds: inactive ring and instructor stay selected", async () => {
    for (const item of [
      ...catalogState.rings.filter((ring) => ring.id === "ring-central"),
      ...catalogState.instructors.filter((instructor) => instructor.id === "instructor-marc"),
    ]) {
      item.active = false;
    }
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));

    const ring = within(selectedCard()).getByLabelText("Pista");
    expect(ring).toHaveValue("ring-central");
    expect(selectedLabel(ring)).toBe("Central");
    const instructor = within(selectedCard()).getByLabelText("Instructor");
    expect(instructor).toHaveValue("instructor-marc");
    expect(selectedLabel(instructor)).toBe("Marc");
    expect(within(selectedCard()).getByRole("button", { name: "ACCEPTA" })).toBeDisabled();
  });

  it("shows a RESERVATION block as it is when FREE_TRAINING was turned off later", async () => {
    const [template] = planningState.blocks;
    if (template === undefined) throw new TypeError("Missing the fixture block");
    planningState.blocks.push({
      ...template,
      date: "2026-08-14",
      from: "2026-08-14T14:00:00Z",
      fromLocal: "16:00",
      id: "block-2026-08-14-petita",
      kind: "RESERVATION",
      reason: "THERAPY",
      ringId: "ring-petita",
      to: "2026-08-14T15:00:00Z",
      toLocal: "17:00",
    });
    await renderCalendar({ modules: branding.modules.filter((item) => item !== "FREE_TRAINING") });
    const week = await grid(/del 10 al 16 d.agost$/u);

    fireEvent.click(
      within(week).getByRole("button", { name: "Petita bloquejada · teràpia 16:00–17:00" }),
    );
    const drawer = await screen.findByRole("dialog", { name: "Bloqueig de pista" });
    const kind = within(drawer).getByLabelText("Tipus");
    expect(kind).toHaveValue("RESERVATION");
    expect(selectedLabel(kind)).toBe("Reserva de pista");
    expect(within(drawer).getByLabelText("Motiu")).toHaveValue("THERAPY");
  });

  it("R-06-15 without WAITLIST there is no «+e» in the cell nor in the card", async () => {
    await renderCalendar({ modules: branding.modules.filter((item) => item !== "WAITLIST") });
    const week = await grid(/del 10 al 16 d.agost$/u);
    const cell = within(week).getByRole("button", {
      name: /^dc 12 18:50 · B\+C · 4\/5 · Central/u,
    });
    expect(cell).not.toHaveTextContent("+2");
    fireEvent.click(cell);
    expect(selectedCard().querySelector(".calendar-selected-card__counts")).toHaveTextContent(
      /^4\/5$/u,
    );
  });

  it("R-06-15 without FREE_TRAINING [Bloqueja pista] offers only «Bloqueig»", async () => {
    await renderCalendar({ modules: branding.modules.filter((item) => item !== "FREE_TRAINING") });
    await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(screen.getByRole("button", { name: "Bloqueja pista" }));
    const drawer = await screen.findByRole("dialog", { name: "Bloqueja pista" });
    expect(optionValues(within(drawer).getByLabelText("Tipus"))).toEqual(["BLOCK"]);
  });

  it("R-06-15 with levels.enabled=false the card has no «Nivells» chip", async () => {
    mockScenario("planningNoLevels");
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    expect(within(selectedCard()).getByRole("button", { name: "ACCEPTA" })).toBeInTheDocument();
    await waitFor(() => {
      expect(within(selectedCard()).queryByText("Nivells")).not.toBeInTheDocument();
    });
  });

  it("R-06-15 INSTRUCTOR (no /parameters) sees «Nivells» only on a class with levels", async () => {
    server.use(
      ...["rings", "levels", "instructors"].map((catalog) =>
        http.get(`*/api/v1/${catalog}`, ({ request }) => {
          if (new URL(request.url).searchParams.get("includeInactive") === "true") {
            return HttpResponse.json({ code: "FORBIDDEN", message: "Forbidden" }, { status: 403 });
          }
          return undefined;
        }),
      ),
    );
    mockScenario("instructor");
    planningState.sessions = planningState.sessions.map((session) =>
      session.id === WEDNESDAY_1850 ? { ...session, levelIds: [] } : session,
    );
    await renderCalendar({ readOnly: true });
    const week = await grid(/del 10 al 16 d.agost$/u);

    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    expect(within(selectedCard()).queryByText("Nivells")).not.toBeInTheDocument();
    fireEvent.click(within(week).getByRole("button", { name: /^dt 11 18:50 · A\+B/u }));
    expect(selectedCard()).toHaveTextContent(/Nivells\s+A, B/u);
  });

  it("R-06-11 lists the RING_BLOCK_CONFLICT conflicts inside the block drawer", async () => {
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);

    fireEvent.click(screen.getByRole("button", { name: "Bloqueja pista" }));
    const drawer = await screen.findByRole("dialog", { name: "Bloqueja pista" });
    fireEvent.change(within(drawer).getByLabelText("Pista"), { target: { value: "ring-cadells" } });
    fireEvent.change(within(drawer).getByLabelText("Data"), { target: { value: "2026-08-13" } });
    expect(within(drawer).getByLabelText("Data")).toHaveValue("2026-08-13");
    fireEvent.change(within(drawer).getByLabelText("De"), { target: { value: "18:00" } });
    fireEvent.change(within(drawer).getByLabelText("A"), { target: { value: "19:00" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "DESA EL BLOQUEIG" }));

    const conflicts = await within(drawer).findByRole("list", { name: "Coincideix amb:" });
    expect(
      within(conflicts)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["dj 18:50 · Cadells · 18:50–19:50"]);
    expect(within(drawer).getByRole("alert")).toHaveTextContent(
      "Aquest bloqueig de pista coincideix amb un altre element.",
    );

    fireEvent.change(within(drawer).getByLabelText("De"), { target: { value: "16:00" } });
    fireEvent.change(within(drawer).getByLabelText("A"), { target: { value: "17:00" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "DESA EL BLOQUEIG" }));
    expect(await screen.findByText("Bloqueig desat")).toBeVisible();
    expect(
      await screen.findByRole("button", {
        name: /^Cadells bloquejada · manteniment 16:00–17:00$/u,
      }),
    ).toBeVisible();
  });

  it("INSTRUCTOR reads the calendar without actions and with inert chips (A22 c)", async () => {
    mockScenario("instructor");
    await renderCalendar({ readOnly: true });
    const week = await grid(/del 10 al 16 d.agost$/u);

    expect(screen.queryByRole("button", { name: "Crear classe" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bloqueja pista" })).not.toBeInTheDocument();
    expect(
      within(week).queryByRole("button", { name: /Carretera bloquejada/u }),
    ).not.toBeInTheDocument();
    expect(within(week).getByRole("group", { name: /Carretera bloquejada/u })).toBeVisible();

    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    const card = selectedCard();
    expect(within(card).queryByRole("button", { name: "ACCEPTA" })).not.toBeInTheDocument();
    expect(
      within(card).queryByRole("button", { name: "ANUL·LA LA CLASSE" }),
    ).not.toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "ELIMINA" })).not.toBeInTheDocument();
    expect(within(card).queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(card).queryByRole("spinbutton")).not.toBeInTheDocument();
    expect(card).toHaveTextContent(/Pista\s+Central/u);

    fireEvent.click(screen.getByRole("button", { name: "Esborrany" }));
    await grid(/del 17 al 23 d.agost$/u);
    expect(screen.queryByRole("button", { name: "VALIDAR LA SETMANA" })).not.toBeInTheDocument();
  });

  it("shows the week warnings and selects the class of a warning; day headers open the day view", async () => {
    const { onNavigate } = await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);

    const warnings = screen.getByRole("region", { name: "Avisos d'incoherència de la setmana" });
    fireEvent.click(
      within(warnings).getByRole("button", {
        name: "dj 18:50 — Marc assignat a dues pistes alhora (Cadells i Petita)",
      }),
    );
    expect(selectedCard()).toHaveTextContent("Classe seleccionada — dj 13 · 18:50 · Cadells");
    expect(
      screen.getByText(
        (_, element) =>
          element?.classList.contains("calendar-footer") === true &&
          element.textContent ===
            "n/n +e = inscrits/places + llista d'espera ·  = pista bloquejada · Clica el nom d'un dia per veure'l per pista o per instructor",
      ),
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "dc 12" }));
    expect(onNavigate).toHaveBeenCalledWith("/calendari/dia/2026-08-12?estat=actives");
  });
});

describe("T-06-28 E4-W09 D4 follow-ups of the E4-W02 round-4 review", () => {
  it("T-06-09 manual time entry is independent of the planning grid; creation and editing offer the configured five-minute grid", async () => {
    await putOpeningHours("07:05", "21:55");
    server.use(
      http.get("*/api/v1/parameters/classes.slotMinutes", () =>
        HttpResponse.json({ key: "classes.slotMinutes", value: 5, version: 1 }),
      ),
    );
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    const bodies = captureBodies("POST", "/class-sessions");

    // The card of a 60-minute class: starts on slot boundaries that end by 21:55.
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    const hour = within(selectedCard()).getByLabelText("Hora");
    expect(hour).toHaveAttribute("type", "time");
    expect(hour).toHaveAttribute("step", "60");
    expect(hour).toHaveAttribute("min", "07:05");
    expect(hour).toHaveAttribute("max", "21:55");
    expect(hour).toHaveValue("18:50");
    expect(optionValues(hour).slice(0, 3)).toEqual(["07:05", "07:10", "07:15"]);
    const editedEnd = within(selectedCard()).getByLabelText("Final");
    expect(optionValues(editedEnd)).toContain("08:15");
    const patches = captureBodies("PATCH", `/class-sessions/${WEDNESDAY_1850}`);
    fireEvent.change(hour, { target: { value: "07:07" } });
    fireEvent.change(editedEnd, { target: { value: "08:18" } });
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ACCEPTA" }));
    expect(await screen.findByText("Canvis desats")).toBeVisible();
    await waitFor(() => {
      expect(patches).toEqual([{ endTime: "08:18", startTime: "07:07", version: 1 }]);
    });

    fireEvent.click(screen.getByRole("button", { name: "Crear classe" }));
    const drawer = await screen.findByRole("dialog", { name: "Crear classe" });
    fireEvent.change(within(drawer).getByLabelText("Data"), { target: { value: "2026-08-13" } });
    const start = within(drawer).getByLabelText("Inici");
    const end = within(drawer).getByLabelText("Final");
    await waitFor(() => {
      expect(optionValues(start).slice(0, 3)).toEqual(["07:05", "07:10", "07:15"]);
    });
    expect(optionValues(start).at(-1)).toBe("21:50");
    expect(optionValues(end)[0]).toBe("07:10");
    expect(optionValues(end).at(-1)).toBe("21:55");
    expect(
      [...optionValues(start), ...optionValues(end)].every((time) => minutesOfDay(time) % 5 === 0),
    ).toBe(true);
    fireEvent.change(start, { target: { value: "10:07" } });
    fireEvent.change(end, { target: { value: "11:18" } });

    fireEvent.click(within(drawer).getByRole("button", { name: "B" }));
    fireEvent.click(within(drawer).getByRole("button", { name: "CREA LA CLASSE" }));
    expect(await screen.findByText("Classe creada")).toBeVisible();
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ date: "2026-08-13", endTime: "11:18", startTime: "10:07" });
  });

  it("R-06-11 T-06-32 an opening at 07:05: [Bloqueja pista] offers 07:10–07:40 first and saves on slot boundaries", async () => {
    await putOpeningHours("07:05", "21:55");
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    const bodies = captureBodies("POST", "/ring-blocks");

    fireEvent.click(screen.getByRole("button", { name: "Bloqueja pista" }));
    const drawer = await screen.findByRole("dialog", { name: "Bloqueja pista" });
    const from = within(drawer).getByLabelText("De");
    const to = within(drawer).getByLabelText("A");
    // No date yet: today's options (Wednesday 12).
    expect(from).toHaveValue("07:10");
    expect(to).toHaveValue("07:40");
    fireEvent.change(within(drawer).getByLabelText("Data"), { target: { value: "2026-08-13" } });
    const submit = within(drawer).getByRole("button", { name: "DESA EL BLOQUEIG" });
    for (const invalid of ["", "9x", "26:00", "07:15", "07:00"]) {
      fireEvent.change(from, { target: { value: invalid } });
      fireEvent.click(submit);
      expect(within(drawer).getByRole("alert")).toBeVisible();
      expect(bodies).toHaveLength(0);
    }
    fireEvent.change(from, { target: { value: "7:10" } });
    fireEvent.blur(from);
    expect(from).toHaveValue("07:10");
    expect(to).toHaveValue("07:40");

    fireEvent.click(within(drawer).getByRole("button", { name: "DESA EL BLOQUEIG" }));
    expect(await screen.findByText("Bloqueig desat")).toBeVisible();
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    // 07:10 and 07:40 club-local (CEST, UTC+2).
    expect(bodies[0]).toMatchObject({ from: "2026-08-13T05:10:00Z", to: "2026-08-13T05:40:00Z" });
  });

  it("R-06-09 after STALE_VERSION every editor stays locked until the refetched version is shown, so no edit is lost", async () => {
    const calendar = heldCalendar();
    const { client } = await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    // Another admin raises the limit to 7 meanwhile: the class is now at version 2.
    await concurrentPatch(client, { capacity: 7, version: 1 });
    const bodies = captureBodies("PATCH", `/class-sessions/${WEDNESDAY_1850}`);

    fireEvent.change(within(selectedCard()).getByRole("spinbutton"), { target: { value: "6" } });
    calendar.hold = true;
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ACCEPTA" }));

    // The 409 has answered and the refetch that brings version 2 is still on its way: an edit
    // typed now would be dropped by the remount, so nothing can be edited.
    expect(await screen.findByText(STALE_MESSAGE)).toBeVisible();
    for (const editor of cardEditors()) expect(editor).toBeDisabled();
    expect(within(selectedCard()).getByRole("spinbutton")).toHaveValue(6);

    calendar.release();
    await waitFor(() => {
      expect(
        within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C · 4\/7 \+2/u }),
      ).toBeVisible();
    });
    await waitFor(() => {
      expect(within(selectedCard()).getByRole("spinbutton")).toBeEnabled();
    });
    // The card shows version 2, and the edit made on it is saved with it.
    expect(within(selectedCard()).getByRole("spinbutton")).toHaveValue(7);
    expect(screen.getByText(STALE_MESSAGE)).toBeVisible();
    fireEvent.change(within(selectedCard()).getByRole("spinbutton"), { target: { value: "6" } });
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ACCEPTA" }));
    expect(await screen.findByText("Canvis desats")).toBeVisible();
    await waitFor(() => {
      expect(
        within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C · 4\/6 \+2/u }),
      ).toBeVisible();
    });
    expect(bodies).toEqual([
      { capacity: 6, version: 1 },
      { capacity: 6, version: 2 },
    ]);
  });

  it("R-06-09 after INVALID_STATE on «Exempta…» every editor stays locked until the refetched class is shown", async () => {
    const calendar = heldCalendar();
    const { client } = await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    // Another admin cancels the class meanwhile (new state, new version).
    await client.POST("/class-sessions/{id}/cancellation", {
      body: { adminText: "Plou massa.", reason: "CLUB_MANUAL" },
      params: { header: { "Idempotency-Key": "concurrent-cancel" }, path: { id: WEDNESDAY_1850 } },
    });
    calendar.hold = true;
    fireEvent.click(
      within(selectedCard()).getByRole("button", { name: "Exempta de la revisió de les 7:30" }),
    );

    expect(await screen.findByText(INVALID_STATE_MESSAGE)).toBeVisible();
    for (const editor of cardEditors()) expect(editor).toBeDisabled();

    calendar.release();
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: /^Classe seleccionada/u }),
      ).not.toBeInTheDocument();
    });
    // A concurrent cancellation removes the card from Active; its conflict feedback remains.
    expect(screen.getByText(INVALID_STATE_MESSAGE)).toBeVisible();
  });

  it("R-06-09 a conflict refetch that fails unlocks the card with the admin's edit kept", async () => {
    let failCalendar = false;
    server.use(
      http.get("*/api/v1/weeks/:id/calendar", () =>
        failCalendar
          ? HttpResponse.json(
              { code: "INTERNAL_ERROR", message: "Internal error", traceId: "trace-e4-w09" },
              { status: 500 },
            )
          : undefined,
      ),
    );
    const { client } = await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    await concurrentPatch(client, { capacity: 7, version: 1 });
    fireEvent.change(within(selectedCard()).getByRole("spinbutton"), { target: { value: "6" } });
    failCalendar = true;
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ACCEPTA" }));

    expect(await screen.findByText(STALE_MESSAGE)).toBeVisible();
    // The refetch fails: the card is still the one shown, so it is not left locked for good.
    expect(await screen.findByRole("button", { name: "Torna-ho a provar" })).toBeVisible();
    await waitFor(() => {
      expect(within(selectedCard()).getByRole("spinbutton")).toBeEnabled();
    });
    expect(within(selectedCard()).getByRole("spinbutton")).toHaveValue(6);
    expect(within(selectedCard()).getByRole("button", { name: "ACCEPTA" })).toBeEnabled();
  });

  it("R-02-09 Sunday absent from club.openingHours is closed: the card and [Crear classe] offer no times there, say so and do not submit", async () => {
    const api = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
    // A class on Sunday 16, created while the club still opened on Sundays.
    await api.POST("/class-sessions", {
      body: {
        date: "2026-08-16",
        endTime: "11:00",
        instructorIds: ["instructor-marc"],
        levelIds: ["level-b"],
        ringId: "ring-central",
        startTime: "10:00",
      },
    });
    await putOpeningHours(
      "07:00",
      "22:00",
      weekdays.filter((day) => day !== "SUNDAY"),
    );
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    const bodies = captureBodies("POST", "/class-sessions");

    // The Sunday class keeps its own time and offers no other.
    fireEvent.click(within(week).getByRole("button", { name: /^dg 16 10:00/u }));
    expect(within(selectedCard()).getByLabelText("Hora")).toHaveValue("10:00");
    expect(within(selectedCard()).getByText(CLOSED_DAY)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Crear classe" }));
    const drawer = await screen.findByRole("dialog", { name: "Crear classe" });
    const date = within(drawer).getByLabelText("Data");
    const start = within(drawer).getByLabelText("Inici");
    const end = within(drawer).getByLabelText("Final");
    const submit = within(drawer).getByRole("button", { name: "CREA LA CLASSE" });
    fireEvent.click(within(drawer).getByRole("button", { name: "B" }));
    fireEvent.change(date, { target: { value: "2026-08-16" } });
    expect(within(drawer).getByRole("alert")).toHaveTextContent(CLOSED_DAY);
    expect(date).toHaveAttribute("aria-invalid", "true");
    expect(optionValues(start)).toEqual([]);
    expect(optionValues(end)).toEqual([]);
    expect(start).toBeDisabled();
    expect(end).toBeDisabled();
    expect(submit).toBeDisabled();
    fireEvent.submit(formOf(submit));
    await settle();
    expect(bodies).toEqual([]);

    // Monday is open again: times from the opening and the form can be sent.
    fireEvent.change(date, { target: { value: "2026-08-17" } });
    expect(within(drawer).queryByText(CLOSED_DAY)).not.toBeInTheDocument();
    await waitFor(() => {
      expect(optionValues(start)[0]).toBe("07:00");
    });
    expect(start).toBeEnabled();
    expect(submit).toBeEnabled();
  });

  it("R-02-09 R-06-11 Sunday absent from club.openingHours: [Bloqueja pista] offers no times there, says so and does not submit", async () => {
    await putOpeningHours(
      "07:00",
      "22:00",
      weekdays.filter((day) => day !== "SUNDAY"),
    );
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    const bodies = captureBodies("POST", "/ring-blocks");

    fireEvent.click(screen.getByRole("button", { name: "Bloqueja pista" }));
    const drawer = await screen.findByRole("dialog", { name: "Bloqueja pista" });
    const date = within(drawer).getByLabelText("Data");
    const submit = within(drawer).getByRole("button", { name: "DESA EL BLOQUEIG" });
    fireEvent.change(date, { target: { value: "2026-08-16" } });
    expect(within(drawer).getByRole("alert")).toHaveTextContent(CLOSED_DAY);
    expect(date).toHaveAttribute("aria-invalid", "true");
    expect(optionValues(within(drawer).getByLabelText("De"))).toEqual([]);
    expect(optionValues(within(drawer).getByLabelText("A"))).toEqual([]);
    expect(submit).toBeDisabled();
    fireEvent.submit(formOf(submit));
    await settle();
    expect(bodies).toEqual([]);

    fireEvent.change(date, { target: { value: "2026-08-17" } });
    expect(within(drawer).queryByText(CLOSED_DAY)).not.toBeInTheDocument();
    expect(within(drawer).getByLabelText("De")).toHaveValue("07:00");
    expect(submit).toBeEnabled();
  });
});

describe("T-06-28 E4-W10 D4 follow-ups of the E4-W09 review", () => {
  it("R-02-09 R-06-09 on a closed day [Crear classe] does not say «Els alumnes la veuran de seguida»", async () => {
    await putOpeningHours(
      "07:00",
      "22:00",
      weekdays.filter((day) => day !== "SUNDAY"),
    );
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(screen.getByRole("button", { name: "Crear classe" }));
    const drawer = await screen.findByRole("dialog", { name: "Crear classe" });
    const date = within(drawer).getByLabelText("Data");

    // Saturday 15, in the validated week: the class would be born active, and the drawer says so.
    fireEvent.change(date, { target: { value: "2026-08-15" } });
    expect(await within(drawer).findByText(VISIBLE_NOW)).toBeVisible();
    // Sunday 16, same week, closed: only the closed-day message.
    fireEvent.change(date, { target: { value: "2026-08-16" } });
    expect(within(drawer).getByRole("alert")).toHaveTextContent(CLOSED_DAY);
    await settle();
    expect(within(drawer).queryByText(VISIBLE_NOW)).not.toBeInTheDocument();
  });

  it("S06 §3 a failed GET /club/opening-hours shows its error with [Torna-ho a provar] and offers no times until it loads", async () => {
    let failOpeningHours = true;
    server.use(
      http.get("*/api/v1/club/opening-hours", () =>
        failOpeningHours
          ? HttpResponse.json(
              { code: "INTERNAL_ERROR", message: "Internal error", traceId: "trace-e4-w10" },
              { status: 500 },
            )
          : undefined,
      ),
    );
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    const retry = await screen.findByRole("button", { name: "Torna-ho a provar" });
    expect(
      screen.getByText(
        "S'ha produït un error inesperat. Torna-ho a provar; si persisteix, posa't en contacte amb el club.",
      ),
    ).toBeVisible();
    // No default hours are assumed: nothing that picks a time can open.
    expect(screen.getByRole("button", { name: "Crear classe" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bloqueja pista" })).toBeDisabled();
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    expect(within(selectedCard()).getByLabelText("Hora")).toHaveValue("18:50");

    failOpeningHours = false;
    fireEvent.click(retry);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Crear classe" })).toBeEnabled();
    });
    expect(screen.getByRole("button", { name: "Bloqueja pista" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Torna-ho a provar" })).not.toBeInTheDocument();
    expect(within(selectedCard()).getByLabelText("Hora")).toHaveAttribute("min", "07:00");
  });
});

/** Records `METHOD path` of the requests whose path ends with `suffix`. */
function recordRequests(suffix: string): string[] {
  const seen: string[] = [];
  server.events.on("request:start", ({ request }) => {
    const path = new URL(request.url).pathname;
    if (path.endsWith(suffix)) seen.push(`${request.method} ${path}`);
  });
  return seen;
}

describe("T-06-28 E4-W11 D4 follow-ups of the E4-W10 review", () => {
  it("S06 §3 R-02-09 R-06-09 on a closed Sunday only «Notes» is editable: every chip editor is disabled, and [ACCEPTA] saves the notes alone", async () => {
    const sunday = await createSundayClass();
    await putOpeningHours(
      "07:00",
      "22:00",
      weekdays.filter((day) => day !== "SUNDAY"),
    );
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    const bodies = captureBodies("PATCH", `/class-sessions/${sunday.id}`);

    fireEvent.click(within(week).getByRole("button", { name: /^dg 16 10:00/u }));
    const card = selectedCard();
    expect(within(card).getByText(CLOSED_DAY)).toBeVisible();
    // The api re-validates the whole class on any patch but notes (OUTSIDE_OPENING_HOURS): no
    // editor can make [ACCEPTA] disable itself without saying why.
    for (const editor of [
      within(card).getByLabelText("Pista"),
      within(card).getByRole("button", { name: /^Nivells/u }),
      within(card).getByLabelText("Instructor"),
      within(card).getByRole("spinbutton"),
      within(card).getByLabelText("Hora"),
      within(card).getByLabelText("Descripció"),
    ]) {
      expect(editor).toBeDisabled();
    }
    // The exemption is its own action, accepted on a closed day (E4-W14, organizer 26-09).
    expect(within(card).getByRole("button", { name: "ANUL·LA LA CLASSE" })).toBeEnabled();
    const accept = within(card).getByRole("button", { name: "ACCEPTA" });
    expect(accept).toBeDisabled();
    const notes = within(card).getByLabelText("Notes");
    expect(notes).toBeEnabled();
    fireEvent.change(notes, { target: { value: "Porteu aigua" } });
    expect(accept).toBeEnabled();
    fireEvent.click(accept);
    expect(await screen.findByText("Canvis desats")).toBeVisible();
    await waitFor(() => {
      expect(bodies).toEqual([{ notes: "Porteu aigua", version: sunday.version }]);
    });
    await waitFor(() => {
      expect(within(selectedCard()).getByLabelText("Notes")).toHaveValue("Porteu aigua");
    });
  });

  it("S06 §3 an open day keeps the chip editors enabled", async () => {
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    await waitFor(() => {
      expect(within(selectedCard()).getByLabelText("Hora")).toHaveAttribute("min", "07:00");
    });
    const card = selectedCard();
    expect(within(card).queryByText(CLOSED_DAY)).not.toBeInTheDocument();
    for (const editor of cardEditors().slice(0, 6)) expect(editor).toBeEnabled();
  });

  it("MATRIU_PERMISOS an INSTRUCTOR on D4 never calls GET /club/opening-hours (read-only)", async () => {
    mockScenario("instructor");
    const openingHours = recordRequests("/club/opening-hours");
    const calendars = recordRequests("/calendar");
    await renderCalendar({ readOnly: true });
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    expect(selectedCard()).toBeVisible();
    await settle();
    expect(calendars.length).toBeGreaterThan(0);
    expect(openingHours).toEqual([]);
  });
});

/** The declarations of a CSS rule whose selector list is exactly `selector`. */
function cssRule(css: string, selector: string): Map<string, string> | undefined {
  const rule = [
    ...css.replaceAll(/\/\*[\s\S]*?\*\//gu, "").matchAll(/([^{}]+)\{([^{}]*)\}/gu),
  ].find(([, selectors = ""]) => selectors.trim().replaceAll(/\s+/gu, " ") === selector);
  if (rule === undefined) return undefined;
  return new Map(
    (rule[2] ?? "")
      .split(";")
      .map((declaration) => declaration.split(":").map((part) => part.trim()))
      .filter((parts): parts is [string, string] => parts.length === 2 && parts[0] !== "")
      .map(([property, value]) => [property, value]),
  );
}

describe("T-06-28 E4-W14 D4 follow-ups of the E4-W11 review", () => {
  it("S06 §3 R-02-09 on a closed Sunday the disabled chip editors look disabled (muted, not-allowed); an open day's do not", async () => {
    const sunday = await createSundayClass();
    await putOpeningHours(
      "07:00",
      "22:00",
      weekdays.filter((day) => day !== "SUNDAY"),
    );
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dg 16 10:00/u }));
    const card = selectedCard();
    expect(within(card).getByText(CLOSED_DAY)).toBeVisible();
    const chipOf = (editor: HTMLElement) => editor.closest(".calendar-chip");
    const editors = [
      within(card).getByLabelText("Pista"),
      within(card).getByRole("button", { name: /^Nivells/u }),
      within(card).getByLabelText("Instructor"),
      within(card).getByRole("spinbutton"),
      within(card).getByLabelText("Hora"),
      within(card).getByLabelText("Descripció"),
    ];
    for (const editor of editors) {
      expect(editor).toBeDisabled();
      expect(chipOf(editor)).toHaveClass("calendar-chip--disabled");
    }
    expect(sunday.state).toBe("ACTIVE");

    // The look is token-based: the muted text colour and a `not-allowed` cursor, on the chip and
    // on the control inside it (which would otherwise keep its `pointer`).
    const css = readFileSync(resolve(import.meta.dirname, "calendar.css"), "utf8");
    const disabled = cssRule(css, ".calendar-chip--disabled");
    expect(disabled?.get("color")).toBe("var(--ah-color-text-muted)");
    expect(disabled?.get("cursor")).toBe("not-allowed");
    expect(Number(disabled?.get("opacity"))).toBeLessThan(1);
    expect(
      cssRule(
        css,
        ".calendar-chip--disabled .ah-select, .calendar-chip--disabled .ah-input, .calendar-chip--disabled .calendar-chip__toggle",
      )?.get("cursor"),
    ).toBe("not-allowed");
    for (const value of disabled?.values() ?? []) expect(value).not.toMatch(/#|rgb|hsl/u);
    cleanup();

    // An open Wednesday: the same chips are enabled and look it.
    await renderCalendar();
    const open = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(open).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    await waitFor(() => {
      expect(within(selectedCard()).getByLabelText("Hora")).toHaveAttribute("min", "07:00");
    });
    expect(selectedCard().querySelector(".calendar-chip--disabled")).toBeNull();
  });

  it("S06 §3 R-06-09 on a closed Sunday the «Exempta de la revisió de les 7:30» chip stays enabled and is saved through its own action", async () => {
    const sunday = await createSundayClass();
    await putOpeningHours(
      "07:00",
      "22:00",
      weekdays.filter((day) => day !== "SUNDAY"),
    );
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    const exemptions = captureBodies("POST", `/class-sessions/${sunday.id}/risk-exemption`);
    const patches = captureBodies("PATCH", `/class-sessions/${sunday.id}`);
    fireEvent.click(within(week).getByRole("button", { name: /^dg 16 10:00/u }));
    const exempt = within(selectedCard()).getByRole("button", {
      name: "Exempta de la revisió de les 7:30",
    });
    expect(exempt).toBeEnabled();
    expect(exempt).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(exempt);
    await waitFor(() => {
      expect(exemptions).toEqual([{ exempt: true }]);
    });
    await waitFor(() => {
      expect(
        within(selectedCard()).getByRole("button", { name: "Exempta de la revisió de les 7:30" }),
      ).toHaveAttribute("aria-pressed", "true");
    });
    expect(patches).toEqual([]);

    // Unsaved notes go first: the exemption reloads the class.
    fireEvent.change(within(selectedCard()).getByLabelText("Notes"), {
      target: { value: "Porteu aigua" },
    });
    expect(
      within(selectedCard()).getByRole("button", { name: "Exempta de la revisió de les 7:30" }),
    ).toBeDisabled();
  });
});

/** The ring blocks a published activity leaves on D4 (S07 R-07-05), one per linked ring. */
function activityBlocks(
  activityId: string,
  activityTitle: string,
  date: string,
  from: string,
  to: string,
  ringIds: readonly string[],
) {
  for (const ringId of ringIds) {
    planningState.blocks.push({
      activityId,
      activityTitle,
      createdByName: "Marc",
      date,
      from: `${date}T${from}:00+02:00`,
      fromLocal: from,
      id: `block-${activityId}-${ringId}`,
      kind: "BLOCK",
      note: null,
      reason: "ACTIVITY",
      ringId,
      state: "ACTIVE",
      to: `${date}T${to}:00+02:00`,
      toLocal: to,
      version: 1,
    });
  }
}

const EVERY_RING = [
  "ring-muntanya",
  "ring-central",
  "ring-carretera",
  "ring-cadells",
  "ring-petita",
] as const;

describe("T-06-28 E4-W12 D4 real-core follow-ups of E4-W05", () => {
  it("S06 §2 D4: an activity that blocks every ring of a band is one cell «Activitat · {title} · totes les pistes»", async () => {
    activityBlocks(
      "activity-torneig",
      "Torneig d'Estiu 2026",
      "2026-08-15",
      "18:30",
      "20:30",
      EVERY_RING,
    );
    // Another activity on one ring keeps its ring.
    activityBlocks("activity-seminari", "Seminari E4", "2026-08-15", "10:00", "12:00", [
      "ring-central",
    ]);
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);

    const tournament = within(week).getAllByRole("link", { name: /Torneig d'Estiu 2026/u });
    expect(tournament).toHaveLength(1);
    expect(tournament[0]).toHaveAccessibleName(
      "Activitat · Torneig d'Estiu 2026 · totes les pistes",
    );
    expect(tournament[0]).toHaveTextContent(
      "Activitat · Torneig d'Estiu 2026totes les pistes · 18:30–20:30",
    );
    expect(tournament[0]).toHaveAttribute("href", "/activitats/activity-torneig");

    const seminar = within(week).getAllByRole("link", { name: /Seminari E4/u });
    expect(seminar).toHaveLength(1);
    expect(seminar[0]).toHaveTextContent("Activitat · Seminari E4Central · 10:00–12:00");
  });

  it("S06 §2 D4: an activity on some rings keeps one cell per ring", async () => {
    activityBlocks(
      "activity-torneig",
      "Torneig d'Estiu 2026",
      "2026-08-15",
      "18:30",
      "20:30",
      EVERY_RING.slice(0, 4),
    );
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    const cells = within(week).getAllByRole("link", { name: /Torneig d'Estiu 2026/u });
    expect(cells.map((cell) => cell.textContent)).toEqual([
      "Activitat · Torneig d'Estiu 2026Muntanya · 18:30–20:30",
      "Activitat · Torneig d'Estiu 2026Central · 18:30–20:30",
      "Activitat · Torneig d'Estiu 2026Carretera · 18:30–20:30",
      "Activitat · Torneig d'Estiu 2026Cadells · 18:30–20:30",
    ]);
    expect(within(week).queryByText(/totes les pistes/u)).toBeNull();
  });
});

describe("T-06-28 E4-W15 step 7 (E4-W12 review #7): the all-rings cell's name is one ICU key", () => {
  it("AGENTS rule 1: the accessible name follows calendar.cell.activityAllRings, whatever its word order", async () => {
    activityBlocks(
      "activity-torneig",
      "Torneig d'Estiu 2026",
      "2026-08-15",
      "18:30",
      "20:30",
      EVERY_RING,
    );
    // A locale may put the title anywhere: the name is the key's, never «{activity} · {allRings}».
    await renderCalendar({
      messages: { "calendar.cell.activityAllRings": "Totes les pistes: {title} (activitat)" },
    });
    const week = await grid(/del 10 al 16 d.agost$/u);
    const [tournament] = within(week).getAllByRole("link", { name: /Torneig d'Estiu 2026/u });
    expect(tournament).toHaveAccessibleName("Totes les pistes: Torneig d'Estiu 2026 (activitat)");
  });

  it.each([
    ["es", "Actividad · Torneig d'Estiu 2026 · todas las pistas"],
    ["en", "Activity · Torneig d'Estiu 2026 · all rings"],
  ] as const)("in %s the all-rings cell reads «%s»", async (language, name) => {
    activityBlocks(
      "activity-torneig",
      "Torneig d'Estiu 2026",
      "2026-08-15",
      "18:30",
      "20:30",
      EVERY_RING,
    );
    await renderCalendar({ language });
    const cells = await screen.findAllByRole("link", { name: /Torneig d'Estiu 2026/u });
    expect(cells).toHaveLength(1);
    expect(cells[0]).toHaveAccessibleName(name);
  });
});

/** `409 IDEMPOTENCY_KEY_REUSED {reason: IN_PROGRESS}` as the api answers it (CONVENCIONS_API §6, §7). */
const IN_PROGRESS_BODY = {
  code: "IDEMPOTENCY_KEY_REUSED",
  details: { reason: "IN_PROGRESS" },
  message: "The first request with this Idempotency-Key is still in progress",
  traceId: "t-in-progress",
};
/** `common:inProgress` in ca (E80); never `errors:IDEMPOTENCY_KEY_REUSED`'s text. */
const IN_PROGRESS_TEXT = "L'operació encara està en curs. Torna-ho a provar d'aquí a un moment.";

describe("T-06-32 E7-W06 step 1 (CONVENCIONS_API §7, E74, E79, E80): the block drawer keeps one key per submission", () => {
  it("E7-W06 step 1: the ring-block drawer keeps its Idempotency-Key on IN_PROGRESS (one key per submission, not per attempt), says «L'operació encara està en curs…», the retry sends the same key, and the same block after the api's answer takes a new key", async () => {
    const keys: string[] = [];
    const bodies = captureBodies("POST", "/ring-blocks");
    server.use(
      http.post("*/api/v1/ring-blocks", ({ request }) => {
        keys.push(request.headers.get("Idempotency-Key") ?? "");
        if (keys.length === 1) return HttpResponse.json(IN_PROGRESS_BODY, { status: 409 });
        if (keys.length === 2) {
          return HttpResponse.json(
            { code: "INVALID_TIME_RANGE", details: {}, message: "range", traceId: "trace-range" },
            { status: 400 },
          );
        }
        return undefined;
      }),
    );
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(screen.getByRole("button", { name: "Bloqueja pista" }));
    const drawer = await screen.findByRole("dialog", { name: "Bloqueja pista" });
    fireEvent.change(within(drawer).getByLabelText("Pista"), { target: { value: "ring-cadells" } });
    fireEvent.change(within(drawer).getByLabelText("Data"), { target: { value: "2026-08-13" } });
    fireEvent.change(within(drawer).getByLabelText("De"), { target: { value: "16:00" } });
    fireEvent.change(within(drawer).getByLabelText("A"), { target: { value: "17:00" } });
    const save = () => within(drawer).getByRole("button", { name: "DESA EL BLOQUEIG" });
    fireEvent.click(save());
    expect(await within(drawer).findByText(IN_PROGRESS_TEXT)).toBeVisible();
    fireEvent.click(save());
    expect(await within(drawer).findByText("L'interval horari no és vàlid.")).toBeVisible();
    // The api answered: the same block sent again is a new submission.
    fireEvent.click(save());
    expect(await screen.findByText("Bloqueig desat")).toBeVisible();
    await waitFor(() => {
      expect(bodies).toHaveLength(3);
    });
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/u);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });
});

/** A `503` with the api's error body (CONVENCIONS_API §6): the api undid the attempt (R-08-08). */
const INTERNAL_ERROR_BODY = {
  code: "INTERNAL_ERROR",
  details: {},
  message: "Unexpected error",
  traceId: "t-503",
};
const INTERNAL_ERROR_TEXT =
  "S'ha produït un error inesperat. Torna-ho a provar; si persisteix, posa't en contacte amb el club.";

describe("E7-W07 step 4 (CONVENCIONS_API §7, E74, E80, E85): D4's keyed writes follow the shared submission-key rule", () => {
  it("T-06-28 E7-W07 step 4 (CONVENCIONS_API §7, E85): D4c's class cancellation keeps its Idempotency-Key through IN_PROGRESS and a 503 with the api's body, and a 422 ADMIN_TEXT_REQUIRED retires it, so the same notice sent again takes a new key", async () => {
    const sent: { body: unknown; key: string | null }[] = [];
    server.use(
      http.post("*/api/v1/class-sessions/:id/cancellation", async ({ request }) => {
        sent.push({
          body: await request.clone().json(),
          key: request.headers.get("Idempotency-Key"),
        });
        if (sent.length === 1) return HttpResponse.json(IN_PROGRESS_BODY, { status: 409 });
        if (sent.length === 2) return HttpResponse.json(INTERNAL_ERROR_BODY, { status: 503 });
        if (sent.length === 3) {
          return HttpResponse.json(
            { code: "ADMIN_TEXT_REQUIRED", details: {}, message: "text", traceId: "t-422" },
            { status: 422 },
          );
        }
        return undefined;
      }),
    );
    await renderCalendar();
    const week = await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C · 4\/5 \+2/u }));
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "ANUL·LA LA CLASSE" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Anul·lar la classe — dc 12 · 18:50 · B+C · Central · Marc",
    });
    fireEvent.change(within(dialog).getByLabelText("Text de l'avís"), {
      target: { value: "La classe queda anul·lada per la pluja." },
    });
    const confirm = () =>
      within(dialog).getByRole("button", { name: "ANUL·LA I AVISA ELS 4 ALUMNES" });
    const press = async () => {
      await waitFor(() => {
        expect(confirm()).toBeEnabled();
      });
      fireEvent.click(confirm());
    };
    await press();
    expect(await within(dialog).findByText(IN_PROGRESS_TEXT)).toBeVisible();
    await press();
    expect(await within(dialog).findByText(INTERNAL_ERROR_TEXT)).toBeVisible();
    await press();
    expect(
      await within(dialog).findByText("Cal escriure el text de l'avís per als alumnes."),
    ).toBeVisible();
    // The api answered (a 4xx with its body): the same notice sent again is a new submission.
    await press();
    expect(await screen.findByText("Classe anul·lada")).toBeVisible();
    expect(sent).toHaveLength(4);
    expect(new Set(sent.map((request) => JSON.stringify(request.body))).size).toBe(1);
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/u);
    expect(sent[1]?.key).toBe(sent[0]?.key);
    expect(sent[2]?.key).toBe(sent[0]?.key);
    expect(sent[3]?.key).not.toBe(sent[0]?.key);
  });

  it("T-06-28 T-06-16 E7-W07 step 4 (CONVENCIONS_API §7, E85): the ring-block drawer keeps its Idempotency-Key after a 503 with the api's body, and a 422 OUTSIDE_OPENING_HOURS retires it, so the same block sent again takes a new key", async () => {
    const keys: string[] = [];
    const bodies = captureBodies("POST", "/ring-blocks");
    server.use(
      http.post("*/api/v1/ring-blocks", ({ request }) => {
        keys.push(request.headers.get("Idempotency-Key") ?? "");
        if (keys.length === 1) return HttpResponse.json(INTERNAL_ERROR_BODY, { status: 503 });
        if (keys.length === 2) {
          return HttpResponse.json(
            { code: "OUTSIDE_OPENING_HOURS", details: {}, message: "hours", traceId: "t-422" },
            { status: 422 },
          );
        }
        return undefined;
      }),
    );
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(screen.getByRole("button", { name: "Bloqueja pista" }));
    const drawer = await screen.findByRole("dialog", { name: "Bloqueja pista" });
    fireEvent.change(within(drawer).getByLabelText("Pista"), { target: { value: "ring-cadells" } });
    fireEvent.change(within(drawer).getByLabelText("Data"), { target: { value: "2026-08-13" } });
    fireEvent.change(within(drawer).getByLabelText("De"), { target: { value: "16:00" } });
    fireEvent.change(within(drawer).getByLabelText("A"), { target: { value: "17:00" } });
    const save = () => within(drawer).getByRole("button", { name: "DESA EL BLOQUEIG" });
    fireEvent.click(save());
    expect(await within(drawer).findByText(INTERNAL_ERROR_TEXT)).toBeVisible();
    await waitFor(() => {
      expect(save()).toBeEnabled();
    });
    fireEvent.click(save());
    expect(
      await within(drawer).findByText("L'hora seleccionada és fora de l'horari d'obertura."),
    ).toBeVisible();
    await waitFor(() => {
      expect(save()).toBeEnabled();
    });
    // The api answered: the same block sent again is a new submission.
    fireEvent.click(save());
    expect(await screen.findByText("Bloqueig desat")).toBeVisible();
    await waitFor(() => {
      expect(bodies).toHaveLength(3);
    });
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/u);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });
});

describe("R-06-13 / R-15-12 E11-W05 step 2 (INC-41 #10): the risk review's time comes from the data, not the copy", () => {
  /** `classes.riskReviewTime` of the mock club, changed through the api. */
  async function reviewAt(time: string) {
    const api = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
    const current = await api.GET("/parameters/{key}", {
      params: { path: { key: "classes.riskReviewTime" } },
    });
    await api.PUT("/parameters/{key}", {
      body: { value: time, version: current.data?.version ?? 0 },
      params: { path: { key: "classes.riskReviewTime" } },
    });
  }

  /** The Wednesday 9:30 «Cadells» the review cancelled (the D4 mockup's struck cell). */
  function reviewedClass() {
    const session = planningState.sessions.find(
      (item) => item.date === "2026-08-12" && item.startTime === "09:30",
    );
    if (session?.cancellation?.reason !== "RISK_REVIEW") {
      throw new TypeError("Missing the class the review cancelled");
    }
    return session;
  }

  it("R-06-13 D4: under a review at 08:00 the struck cell reads «revisió de les 8:00» (the cancellation's reviewTime) and the exempt chip «Exempta de la revisió de les 8:00» (classes.riskReviewTime)", async () => {
    await reviewAt("08:00");
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(screen.getByRole("button", { name: "Anul·lades" }));
    await screen.findByRole("button", { name: /^dc 12 9:30/u });

    expect(
      screen.getByRole("button", { name: /^dc 12 9:30 · Cadells · .*revisió de les 8:00/u }),
    ).toBeVisible();
    expect(screen.queryByText(/7:30/u)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Actives" }));
    fireEvent.click(await screen.findByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    expect(
      await within(selectedCard()).findByRole("button", {
        name: "Exempta de la revisió de les 8:00",
      }),
    ).toBeVisible();
  });

  it("R-06-13 D4: a cancellation that carries reviewTime 07:30 reads «7:30» (the time it ran) under a parameter now at 08:00", async () => {
    await reviewAt("08:00");
    const reviewed = reviewedClass();
    const api = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
    const answered = await api.GET("/weeks/{id}/calendar", {
      params: { path: { id: reviewed.weekId }, query: { filter: "CANCELLED" } },
    });
    if (answered.data === undefined) throw new TypeError("Missing calendar");
    const cancelledCalendar = structuredClone(answered.data);
    for (const session of cancelledCalendar.classes) {
      if (session.id === reviewed.id && session.cancellation)
        session.cancellation.reviewTime = "07:30";
    }
    server.use(
      http.get("*/api/v1/weeks/:id/calendar", ({ params, request }) =>
        params.id === reviewed.weekId &&
        new URL(request.url).searchParams.get("filter") === "CANCELLED"
          ? HttpResponse.json(cancelledCalendar)
          : undefined,
      ),
    );
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(screen.getByRole("button", { name: "Anul·lades" }));
    await screen.findByRole("button", { name: /^dc 12 9:30/u });

    expect(
      screen.getByRole("button", { name: /^dc 12 9:30 · Cadells · .*revisió de les 7:30/u }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Actives" }));
    fireEvent.click(await screen.findByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    expect(
      await within(selectedCard()).findByRole("button", {
        name: "Exempta de la revisió de les 8:00",
      }),
    ).toBeVisible();
  });

  it("R-06-15 INSTRUCTOR (no /parameters): the exempt chip takes the time GET /risk-review answers", async () => {
    await reviewAt("08:00");
    planningState.sessions = planningState.sessions.map((session) =>
      session.id === WEDNESDAY_1850 ? { ...session, riskExempt: true } : session,
    );
    mockScenario("instructor");
    await renderCalendar({ readOnly: true });
    const week = await grid(/del 10 al 16 d.agost$/u);

    fireEvent.click(within(week).getByRole("button", { name: /^dc 12 18:50 · B\+C/u }));
    expect(
      await within(selectedCard()).findByText("Exempta de la revisió de les 8:00"),
    ).toBeVisible();
  });
});

describe("Josep feedback: generated daily bands", () => {
  it("offers only the selected day's band starts and defaults the end to its band", async () => {
    server.use(
      http.get("*/api/v1/calendar/time-bands", ({ request }) => {
        const date = new URL(request.url).searchParams.get("date");
        return HttpResponse.json({
          date,
          configured: true,
          bands:
            date === "2026-08-16"
              ? []
              : [
                  { startTime: "17:40", endTime: "18:40" },
                  { startTime: "18:50", endTime: "19:50" },
                ],
        });
      }),
    );
    await renderCalendar();
    await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(screen.getByRole("button", { name: "Crear classe" }));
    const drawer = await screen.findByRole("dialog", { name: "Crear classe" });
    const date = within(drawer).getByLabelText("Data");
    expect(date).toHaveAttribute("type", "date");
    fireEvent.change(date, { target: { value: "2026-08-12" } });
    const start = within(drawer).getByLabelText("Inici");
    const end = within(drawer).getByLabelText("Final");
    await waitFor(() => {
      expect(optionValues(start)).toEqual(expect.arrayContaining(["17:40", "18:50"]));
    });
    expect(start).toHaveValue("17:40");
    expect(end).toHaveValue("18:40");
    fireEvent.change(start, { target: { value: "18:50" } });
    expect(end).toHaveValue("19:50");
    fireEvent.change(date, { target: { value: "2026-08-16" } });
    // Wait for the loaded day's suggestions to hydrate before simulating the admin's edits.
    await waitFor(() => {
      expect(start).toBeEnabled();
      expect(start).toHaveValue("07:00");
      expect(end).toHaveValue("08:00");
    });
    fireEvent.change(start, { target: { value: "10:15" } });
    fireEvent.change(end, { target: { value: "11:20" } });
    expect(start).toHaveValue("10:15");
    expect(end).toHaveValue("11:20");
  });
});

describe("SCH-01 D4: an ADMIN restores a cancelled class that has not started yet", () => {
  /** Another admin's cancellation (or an earlier one), straight to the mock api. */
  async function cancelOnApi(id: string, reason: "CLUB_MANUAL" | "DELETED") {
    const api = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
    await api.POST("/class-sessions/{id}/cancellation", {
      body: { adminText: "Plou massa.", reason },
      params: { header: { "Idempotency-Key": `cancel-${id}` }, path: { id } },
    });
  }

  /** A future class of the mock week other than the Wednesday 18:50 (Thursday 13). */
  function thursdayClass(): string {
    const session = planningState.sessions.find(
      (item) => item.date === "2026-08-13" && item.state === "ACTIVE" && item.ringId !== null,
    );
    if (session === undefined) throw new TypeError("Missing a Thursday class");
    return session.id;
  }

  async function openCancelled() {
    await grid(/del 10 al 16 d.agost$/u);
    fireEvent.click(screen.getByRole("button", { name: "Anul·lades" }));
    return grid(/del 10 al 16 d.agost$/u);
  }

  it("[RESTAURA LA CLASSE] asks first, sends {} and shows the class active and selected under «Actives»", async () => {
    await cancelOnApi(WEDNESDAY_1850, "CLUB_MANUAL");
    const bodies = captureBodies("POST", "/restoration");
    await renderCalendar();
    const cancelled = await openCancelled();
    fireEvent.click(
      await within(cancelled).findByRole("button", {
        name: /^dc 12 18:50 · B\+C · 0\/5 · anul·lada · pel club/u,
      }),
    );
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "RESTAURA LA CLASSE" }));

    const dialog = await screen.findByRole("dialog", {
      name: "Restaurar la classe — dc 12 · 18:50 · B+C · Central · Marc",
    });
    expect(dialog).toHaveTextContent(
      "La classe tornarà a estar activa. Les reserves i la llista d'espera que tenia quan es va anul·lar no es recuperen, i no s'avisa ningú.",
    );
    expect(bodies).toEqual([]);
    fireEvent.click(within(dialog).getByRole("button", { name: "RESTAURA LA CLASSE" }));

    expect(await screen.findByText("Classe restaurada")).toBeVisible();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(bodies).toEqual([{}]);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Actives" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });
    await waitFor(() => {
      expect(selectedCard()).toHaveTextContent(
        "Classe seleccionada — dc 12 · 18:50 · B+C · Central · Marcactiva0/5",
      );
    });
    expect(
      within(selectedCard()).queryByRole("button", { name: "RESTAURA LA CLASSE" }),
    ).not.toBeInTheDocument();
  });

  it("offers no restore for a deleted class, a class that has started, or an INSTRUCTOR", async () => {
    const thursday = thursdayClass();
    await cancelOnApi(thursday, "DELETED");
    await cancelOnApi(WEDNESDAY_1850, "CLUB_MANUAL");
    await renderCalendar();
    const cancelled = await openCancelled();

    // The review cancelled the Wednesday 9:30 class, which started at 9:30 (now 10:00 local).
    fireEvent.click(await within(cancelled).findByRole("button", { name: /^dc 12 9:30/u }));
    expect(selectedCard()).toHaveTextContent(/^Classe seleccionada — dc 12 · 9:30/u);
    expect(
      within(selectedCard()).queryByRole("button", { name: "RESTAURA LA CLASSE" }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      within(cancelled).getByRole("button", { name: /^dj 13 .*anul·lada · eliminada/u }),
    );
    expect(selectedCard()).toHaveTextContent(/^Classe seleccionada — dj 13/u);
    expect(
      within(selectedCard()).queryByRole("button", { name: "RESTAURA LA CLASSE" }),
    ).not.toBeInTheDocument();
    fireEvent.click(within(cancelled).getByRole("button", { name: /^dc 12 18:50/u }));
    expect(
      within(selectedCard()).getByRole("button", { name: "RESTAURA LA CLASSE" }),
    ).toBeVisible();

    cleanup();
    mockScenario("instructor");
    await renderCalendar({ readOnly: true });
    const readOnly = await openCancelled();
    fireEvent.click(await within(readOnly).findByRole("button", { name: /^dc 12 18:50/u }));
    expect(
      within(selectedCard()).queryByRole("button", { name: "RESTAURA LA CLASSE" }),
    ).not.toBeInTheDocument();
  });

  it("says why the api refuses: another class on the ring (CLASS_CONFLICT) and a blocked ring", async () => {
    await cancelOnApi(WEDNESDAY_1850, "CLUB_MANUAL");
    const api = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
    const cancelledClass = planningState.sessions.find((item) => item.id === WEDNESDAY_1850);
    await api.POST("/class-sessions", {
      body: {
        date: "2026-08-12",
        endTime: cancelledClass?.endTime ?? "",
        instructorIds: ["instructor-marc"],
        levelIds: ["level-b"],
        ringId: cancelledClass?.ringId ?? null,
        startTime: cancelledClass?.startTime ?? "",
      },
    });
    await renderCalendar();
    const cancelled = await openCancelled();
    fireEvent.click(await within(cancelled).findByRole("button", { name: /^dc 12 18:50/u }));
    fireEvent.click(within(selectedCard()).getByRole("button", { name: "RESTAURA LA CLASSE" }));
    const dialog = await screen.findByRole("dialog", { name: /^Restaurar la classe/u });
    fireEvent.click(within(dialog).getByRole("button", { name: "RESTAURA LA CLASSE" }));

    expect(
      await within(dialog).findByText(
        "Ja hi ha una altra classe a aquesta pista a la mateixa hora.",
      ),
    ).toBeVisible();

    server.use(
      http.post("*/api/v1/class-sessions/:id/restoration", () =>
        HttpResponse.json(
          { code: "RING_BLOCKED", details: null, message: "Ring blocked", traceId: "trace-1" },
          { status: 422 },
        ),
      ),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "RESTAURA LA CLASSE" }));
    expect(await within(dialog).findByText("Aquesta pista està bloquejada.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Anul·lades" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
