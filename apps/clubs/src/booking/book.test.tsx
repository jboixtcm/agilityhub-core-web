import { handlers } from "@agilityhub/api-client/mocks";
import { server } from "@agilityhub/api-client/mocks/server";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { getResponse, http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { BookPage } from "./BookPage";
import {
  availableClassSelector,
  apiClient,
  canic,
  renderApp,
  renderPage,
  setupBookingWorld,
  without,
} from "./test-utils";

setupBookingWorld();

// These original cases exercise the available-class states. Reserved rows have separate coverage.
const rows = () => [...document.querySelectorAll<HTMLElement>(availableClassSelector)];
const clean = (value: string | null | undefined) => (value ?? "").replace(/\s+/gu, " ").trim();

/** «{date · time · description} | {visible badge}[ | {screen-reader badge}]» of a 04 row. */
function text(row: Element): string {
  const badge = row.querySelector(".ah-badge");
  const visible = badge?.querySelector(".class-row__badge-content") ?? badge;
  return [
    clean(row.querySelector(".class-row__text")?.textContent),
    clean(visible?.textContent),
    clean(badge?.querySelector(".ah-sr-only")?.textContent),
  ]
    .filter((part) => part !== "")
    .join(" | ");
}

async function renderBook(options: Parameters<typeof renderPage>[1] = {}) {
  await renderPage(<BookPage client={apiClient()} />, options);
  await screen.findByRole("heading", { name: "Classes" });
}

describe("T-08-37 screen 04 «Reservar»: every row state with its mockup badge (S08 §2, R-08-03)", () => {
  it("renders the selected dog's activity rows from the booking response in a single read", async () => {
    let extraReads = 0;
    server.use(
      http.get("*/api/v1/me/activities", () => {
        extraReads++;
        return HttpResponse.json({ mine: [], bookable: [] });
      }),
      http.get("*/api/v1/me/bookable-classes", async ({ request }) => {
        const response = await getResponse(handlers, request);
        if (response === undefined) throw new Error("Missing fixture");
        const body = (await response.json()) as Record<string, unknown>;
        return HttpResponse.json({
          ...body,
          activities: [
            {
              id: "league-one",
              title: "Lliga de prova",
              startsAtLocal: "2026-09-12T09:00",
              startTime: "09:00",
              endTime: "13:00",
              rowState: "WAITLISTED",
              waiting: 2,
              freeSeats: 0,
            },
          ],
        });
      }),
    );
    await renderBook();
    expect(await screen.findByText("Lliga de prova")).toBeVisible();
    expect(screen.getByText("Lliga de prova").closest("a")).toHaveAttribute(
      "href",
      "/activitats/league-one?dogId=dog-duna",
    );
    expect(screen.getByRole("link", { name: /Lliga de prova/u })).toHaveTextContent(
      "en llista d'espera",
    );
    expect(extraReads).toBe(0);
  });
  it("T-08-37 an empty pack without an expiry keeps the booking screen usable", async () => {
    server.use(
      http.get("*/api/v1/me/bookable-classes", async ({ request }) => {
        const response = await getResponse(handlers, request);
        if (response === undefined) throw new Error("Missing fixture");
        const body = (await response.json()) as Record<string, unknown>;
        return HttpResponse.json({
          ...body,
          pack: {
            planName: "Pack 10",
            sessionsTotal: 0,
            consumed: 0,
            available: 0,
            expiresOn: null,
            state: "EMPTY",
          },
        });
      }),
    );
    await renderBook();
    expect(screen.getByText("Pack 10 — amb la Duna")).toBeVisible();
    expect(document.querySelector(".pack-card")).toHaveTextContent("0 disponibles");
    expect(document.querySelector(".pack-card")).not.toHaveTextContent("caduca");
    expect(rows().length).toBeGreaterThan(0);
  });

  it("Duna: the chips without «Tots», the pack, the intro, the activities and the six rows (mockup 04's, with «ds 8» a normal row: E7-W07 step 6, ruling E85)", async () => {
    await renderBook();
    const chips = screen.getByRole("group", { name: "Gossos" });
    expect(within(chips).getByRole("button", { name: "Duna · C", pressed: true })).toBeVisible();
    expect(within(chips).getByRole("button", { name: "Rock · D", pressed: false })).toBeVisible();
    expect(within(chips).getByRole("button", { name: "Toby · B (Joan Antoni)" })).toBeVisible();
    expect(within(chips).queryByRole("button", { name: "Tots" })).toBeNull();
    const pack = document.querySelector(".pack-card");
    if (!(pack instanceof HTMLElement)) throw new TypeError("Missing the pack card");
    expect(within(pack).getByText("Pack 10 — amb la Duna")).toBeVisible();
    expect(within(pack).getByText("caduca 12/11/2026")).toHaveClass("ah-tone--warning");
    expect(clean(pack.querySelector(".pack-card__counts")?.textContent)).toBe(
      "6 consumides · 4 disponibles",
    );
    expect(
      screen.getByText("Seleccioneu l'activitat o classe que vulgueu reservar."),
    ).toBeVisible();
    expect(
      await screen.findByRole("heading", { level: 2, name: "Properes activitats" }),
    ).toBeVisible();
    expect(rows().map(text)).toEqual([
      "dc 5 · 18:50 · B+C | 2 places",
      "dj 6 · 20:00 · C+D | Completa · 1 | Completa, 1 en llista d'espera",
      "dv 7 · 17:40 · Teràpia | Completa · 3/3 | Completa, llista d'espera plena (3/3)",
      // Mockup 04 draws «Límit setmanal» here, but Duna is at 1 of 2 with Monday 3 swappable:
      // the api sends a normal row (R-08-03). The badge is read in the next test's world.
      "ds 8 · 9:00 · C | 3 places",
      "dl 10 · 18:50 · B+C | 4 places",
      "dl 17 · 9:30 · C | Properament",
    ]);
    // E5-W04: the hooks the real-core E2E selects rows by (the api's state and class id).
    expect(rows().map((row) => row.dataset.bookableState)).toEqual([
      "BOOKABLE",
      "WAITLIST_OPEN",
      "WAITLIST_FULL",
      "BOOKABLE",
      "BOOKABLE",
      "NOT_YET_OPEN",
    ]);
    expect(rows().every((row) => (row.dataset.classId ?? "") !== "")).toBe(true);
    expect(
      rows().map((row) => row.querySelector(".ah-badge")?.className.match(/ah-tone--\w+/u)?.[0]),
    ).toEqual([
      "ah-tone--success",
      "ah-tone--danger",
      "ah-tone--danger",
      "ah-tone--success",
      "ah-tone--success",
      "ah-tone--neutral",
    ]);
    // The hourglass is the mockup's SVG, not a text character.
    expect(rows()[1]?.querySelector("svg.class-row__hourglass")).not.toBeNull();
    // A full waiting list is inert: no action and no ›; every other row acts and shows it.
    const actions = rows().map((row) => [
      row.querySelector("button") !== null,
      row.querySelector(".class-row__chevron") !== null,
    ]);
    expect(actions).toEqual([
      [true, true],
      [true, true],
      [false, false],
      [true, true],
      [true, true],
      [true, true],
    ]);
  });

  it("T-08-05 E7-W07 step 6 (R-08-03, ruling E85): mockup 04's «Límit setmanal» where the api sends it, Duna's week done in the bookingLimitDone world (Monday 3 at 20:00): every row of the week reads it in the warning tone and still acts (29 informs), next week's row is bookable", async () => {
    vi.setSystemTime(new Date("2026-08-03T20:00:00+02:00"));
    await renderBook({ scenario: "bookingLimitDone" });
    await waitFor(() => {
      expect(rows().map(text)).toEqual([
        "dc 5 · 18:50 · B+C | Límit setmanal",
        "dj 6 · 20:00 · C+D | Límit setmanal",
        "dv 7 · 17:40 · Teràpia | Límit setmanal",
        "ds 8 · 9:00 · C | Límit setmanal",
        "dl 10 · 18:50 · B+C | 4 places",
        "dl 17 · 9:30 · C | Properament",
      ]);
    });
    expect(
      rows()
        .slice(0, 4)
        .map((row) => row.dataset.bookableState),
    ).toEqual(Array.from({ length: 4 }, () => "WEEKLY_LIMIT_DONE"));
    expect(
      rows()
        .slice(0, 4)
        .map((row) => row.querySelector(".ah-badge")?.className.match(/ah-tone--\w+/u)?.[0]),
    ).toEqual(Array.from({ length: 4 }, () => "ah-tone--warning"));
    expect(
      rows()
        .slice(0, 4)
        .every(
          (row) =>
            row.querySelector("button") !== null &&
            row.querySelector(".class-row__chevron") !== null,
        ),
    ).toBe(true);
  });

  it("Rock: «Sense sessions» is inert with an expiring pack; Toby: the block banner and inert rows without a badge", async () => {
    await renderBook();
    fireEvent.click(screen.getByRole("button", { name: "Rock · D" }));
    await waitFor(() => {
      expect(rows().map(text)).toEqual([
        "dc 5 · 19:00 · D i sup. | 1 plaça",
        "dc 12 · 19:00 · D i sup. | Sense sessions",
      ]);
    });
    expect(rows()[1]?.querySelector("button")).toBeNull();
    expect(document.querySelector(".pack-card")).toHaveClass("pack-card--expiring");
    expect(screen.getByText("Pack 10 — amb en Rock")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Toby · B (Joan Antoni)" }));
    expect(
      await screen.findByText(
        "Les reserves estan bloquejades: rebut de juliol pendent. Posa't en contacte amb el club.",
      ),
    ).toBeVisible();
    expect(
      rows().every(
        (row) => row.querySelector("button") === null && row.querySelector(".ah-badge") === null,
      ),
    ).toBe(true);
    expect(within(rows()[0] ?? document.body).getByText("no reservable")).toHaveClass("ah-sr-only");
    expect(document.querySelector(".pack-card")).toBeNull();
  });

  it("T-13-32: a NOT_BOOKABLE row carries the published inactivity reason and stays inert", async () => {
    server.use(
      http.get("*/api/v1/me/bookable-classes", () =>
        HttpResponse.json({
          activities: null,
          bookingBlock: null,
          classes: [
            {
              description: "B+C",
              endsAtLocal: "2026-08-05T19:50:00",
              freeSeats: 2,
              id: "class-inactivity",
              notBookableReason: "INACTIVITY",
              opensAt: null,
              price: null,
              ringColor: null,
              ringName: "Central",
              startsAtLocal: "2026-08-05T18:50:00",
              state: "NOT_BOOKABLE",
              waiting: null,
              waitlistMax: null,
              week: "CURRENT",
            },
          ],
          dog: {
            id: "dog-duna",
            levelId: "level-c",
            levelName: "C",
            name: "Duna",
            own: true,
            sex: "FEMALE",
          },
          dogs: [],
          pack: null,
          singleClass: null,
        }),
      ),
    );
    await renderBook();
    expect(screen.getByText("Aquest abonament està en un període d'inactivitat.")).toBeVisible();
    expect(rows()[0]).toHaveAttribute("data-bookable-state", "NOT_BOOKABLE");
    expect(rows()[0]?.querySelector("button")).toBeNull();
  });

  it("modules gate the page: ACTIVITIES off has no «Activitats» block, PACKS off has no pack card", async () => {
    await renderBook({
      branding: { ...canic, modules: without("ACTIVITIES").filter((module) => module !== "PACKS") },
    });
    expect(screen.queryByRole("heading", { level: 2, name: "Properes activitats" })).toBeNull();
    expect(document.querySelector(".pack-card")).toBeNull();
  });

  it("WAITLIST off: the full rows read «Completa» and do nothing", async () => {
    await renderBook({
      branding: { ...canic, modules: without("WAITLIST") },
      scenario: "bookingNoWaitlist",
    });
    expect(rows().slice(1, 3).map(text)).toEqual([
      "dj 6 · 20:00 · C+D | Completa",
      "dv 7 · 17:40 · Teràpia | Completa",
    ]);
    expect(
      rows()
        .slice(1, 3)
        .every((row) => row.querySelector("button") === null),
    ).toBe(true);
  });

  it("SINGLE_CLASS: every badge carries the price (R-08-18)", async () => {
    await renderBook({
      branding: { ...canic, modules: [...canic.modules, "SINGLE_CLASS"] },
      scenario: "bookingSingleClass",
    });
    expect(text(rows()[0] ?? document.body)).toBe("dc 5 · 18:50 · B+C | 2 places · 12,00 €");
    expect(document.querySelector(".pack-card")).toBeNull();
  });

  it("E11-W05 step 1 (INC-41 #7): 04's SINGLE_CLASS price goes through the minor-units helper — «12,00 €» unchanged for EUR, a JPY price never divided by 100", async () => {
    const singleClass = {
      branding: { ...canic, modules: [...canic.modules, "SINGLE_CLASS" as const] },
      scenario: "bookingSingleClass" as const,
    };
    await renderBook(singleClass);
    expect(text(rows()[0] ?? document.body)).toBe("dc 5 · 18:50 · B+C | 2 places · 12,00 €");
    cleanup();

    server.use(
      http.get("*/api/v1/me/bookable-classes", async ({ request }) => {
        const real = await getResponse(handlers, request);
        if (real === undefined) return undefined;
        const body = (await real.json()) as {
          classes: { price?: { amountMinor: number } | null }[];
        };
        return HttpResponse.json({
          ...body,
          classes: body.classes.map((item) =>
            item.price === null || item.price === undefined
              ? item
              : { ...item, price: { amountMinor: 1200, currency: "JPY" } },
          ),
        });
      }),
    );
    await renderBook(singleClass);
    expect(text(rows()[0] ?? document.body)).toBe("dc 5 · 18:50 · B+C | 2 places · 1.200 ¥");
  });

  it("WAITLIST_OPEN asks first, joins with the selected dog, then the row links to the waiting entry with «Ets a la llista d'espera»", async () => {
    const joins: unknown[] = [];
    server.use(
      http.post("*/api/v1/waitlist-entries", async ({ request }) => {
        joins.push(await request.clone().json());
        return undefined;
      }),
    );
    await renderBook();
    fireEvent.click(within(rows()[1] ?? document.body).getByRole("button"));
    const dialog = screen.getByRole("dialog", {
      name: "Vols apuntar-te a la llista d'espera de la classe C+D (dj 6 · 20:00)?",
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "APUNTA'M" }));
    expect(await screen.findByText("Ets a la llista d'espera")).toBeVisible();
    await waitFor(() => {
      expect(rows()).toHaveLength(5);
    });
    const joined = document.querySelector<HTMLElement>(
      '[data-class-id="class-2026-08-06-2000-cd"]',
    );
    if (!joined) throw new Error("Missing joined class");
    expect(within(joined).getByRole("link", { name: /en llista d.espera/u })).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/espera\//u),
    );
    expect(within(joined).queryByRole("button")).toBeNull();
    expect(joins).toEqual([{ classSessionId: "class-2026-08-06-2000-cd", dogId: "dog-duna" }]);
  });

  it("E7-W06 step 3 (E7-W05 review #2): a join whose reload fails shows 04's error with a retry, never the joined row next to the notice; the retry shows its waiting entry", async () => {
    let reads = 0;
    let failing = true;
    server.use(
      http.get("*/api/v1/me/bookable-classes", () => {
        reads += 1;
        if (reads === 1 || !failing) return undefined;
        return HttpResponse.json(
          { code: "INTERNAL_ERROR", details: {}, message: "boom", traceId: "t" },
          { status: 500 },
        );
      }),
    );
    await renderBook();
    fireEvent.click(within(rows()[1] ?? document.body).getByRole("button"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "APUNTA'M" }));
    expect(await screen.findByText("No s'han pogut carregar les classes.")).toBeVisible();
    expect(rows()).toEqual([]);
    expect(document.querySelector('[data-class-id="class-2026-08-06-2000-cd"]')).toBeNull();
    failing = false;
    fireEvent.click(screen.getByRole("button", { name: "Torna-ho a provar" }));
    await waitFor(() => {
      expect(rows()).toHaveLength(5);
    });
    expect(document.querySelector('[data-class-id="class-2026-08-06-2000-cd"]')).toHaveAttribute(
      "data-bookable-state",
      "WAITLISTED",
    );
  });

  it("a refused join keeps its message inside the dialog (409 WAITLIST_LIMIT)", async () => {
    server.use(
      http.post("*/api/v1/waitlist-entries", () =>
        HttpResponse.json(
          { code: "WAITLIST_LIMIT", details: { scope: "DOG_WEEK" }, message: "x", traceId: "t" },
          { status: 409 },
        ),
      ),
    );
    await renderBook();
    fireEvent.click(within(rows()[1] ?? document.body).getByRole("button"));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "APUNTA'M" }));
    expect(
      await within(dialog).findByText("S'ha assolit el límit de la llista d'espera."),
    ).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "APUNTA'M" })).toBeEnabled();
  });

  it("a hold refused with any other code stays on 04 with its errors: message and the list read again", async () => {
    let reads = 0;
    server.use(
      http.post("*/api/v1/seat-holds", () =>
        HttpResponse.json(
          { code: "CLASS_NOT_BOOKABLE", details: {}, message: "x", traceId: "t" },
          { status: 422 },
        ),
      ),
      http.get("*/api/v1/me/bookable-classes", () => {
        reads += 1;
        return undefined;
      }),
    );
    await renderBook();
    fireEvent.click(within(rows()[0] ?? document.body).getByRole("button"));
    expect(await screen.findByText("Aquesta classe no es pot reservar.")).toBeVisible();
    await waitFor(() => {
      expect(reads).toBe(2);
    });
    expect(window.location.pathname).not.toBe("/reservar/confirmar");
  });

  it("the app mounts 04 on /reservar with the «Activitats» tab active", async () => {
    await renderApp("/reservar");
    expect(await screen.findByRole("heading", { level: 1, name: "Activitats" })).toBeVisible();
    expect(await screen.findByRole("heading", { name: "Classes" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Activitats" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
