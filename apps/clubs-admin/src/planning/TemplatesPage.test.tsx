import { createApiClient } from "@agilityhub/api-client";
import {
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

import { TEMPLATE_STORAGE_KEY } from "./shared";
import { TemplatesPage } from "./TemplatesPage";

const branding: Branding = {
  ...brandingCanicFixture,
  theme: { ...brandingCanicFixture.theme, mode: "dark" },
};

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});
beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/plantilles");
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  server.events.removeAllListeners();
  resetPlanningState();
  resetCatalogState();
  resetSettingsState();
  mockScenario("admin");
});
afterAll(() => {
  server.close();
});

async function renderTemplates({ readOnly = false, onNavigate = vi.fn() } = {}) {
  const i18n = await createI18n({
    branding,
    browserLanguages: ["ca"],
    initialNamespaces: ["admin-scheduling", "enums", "errors"],
    storage: undefined,
  });
  const client = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
  render(
    <I18nextProvider i18n={i18n}>
      <BrandingProvider branding={branding}>
        <TemplatesPage client={client} onNavigate={onNavigate} readOnly={readOnly} />
      </BrandingProvider>
    </I18nextProvider>,
  );
  await screen.findByRole("table", { name: "Quadre setmanal de la plantilla «Setmana A»" });
  return { onNavigate };
}

function classCard() {
  return screen.getByRole("region", { name: /Crear classe|Classe seleccionada/u });
}

describe("T-06-26 D3 weekly templates", () => {
  it("renames the selected template with its version and preserves its classes", async () => {
    await renderTemplates();
    const before = structuredClone(planningState.templates[0]);
    const patches: unknown[] = [];
    server.use(
      http.patch("*/api/v1/week-templates/:id", async ({ request }) => {
        patches.push(await request.clone().json());
        return undefined;
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Canvia el nom" }));
    const dialog = screen.getByRole("dialog", { name: "Canvia el nom" });
    const name = within(dialog).getByLabelText("Nom");
    expect(name).toHaveValue("Setmana A");
    expect(within(dialog).getByRole("button", { name: "Desa" })).toBeDisabled();
    fireEvent.change(name, { target: { value: "   " } });
    expect(within(dialog).getByRole("button", { name: "Desa" })).toBeDisabled();
    fireEvent.change(name, { target: { value: "  Setmana de tardor  " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Desa" }));
    expect(
      await screen.findByRole("table", {
        name: "Quadre setmanal de la plantilla «Setmana de tardor»",
      }),
    ).toBeVisible();
    await screen.findByRole("button", { name: "dl–dv: «Setmana de tardor»" });
    expect(patches).toEqual([{ name: "Setmana de tardor", version: before?.version }]);
    expect(planningState.templates[0]?.classes).toEqual(before?.classes);
    expect(planningState.templates[0]?.bands).toEqual(before?.bands);
    expect(window.location.search).toBe("?template=template-setmana-a");
  });

  it("keeps a rejected duplicate name open for correction", async () => {
    await renderTemplates();
    fireEvent.click(screen.getByRole("button", { name: "Canvia el nom" }));
    const dialog = screen.getByRole("dialog", { name: "Canvia el nom" });
    fireEvent.change(within(dialog).getByLabelText("Nom"), { target: { value: "Setmana B" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Desa" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Aquest nom ja està en ús.");
    expect(planningState.templates[0]?.name).toBe("Setmana A");
    fireEvent.change(within(dialog).getByLabelText("Nom"), { target: { value: "Setmana nova" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Desa" }));
    await screen.findByRole("table", { name: "Quadre setmanal de la plantilla «Setmana nova»" });
  });

  it("requires confirmation to retire a populated template and preserves generated sessions", async () => {
    await renderTemplates();
    const before = structuredClone(planningState.templates[0]);
    const sessions = structuredClone(planningState.sessions);
    const weeks = structuredClone(planningState.weeks);
    fireEvent.click(screen.getByRole("button", { name: "Esborra plantilla" }));
    let dialog = screen.getByRole("dialog", { name: "Esborra plantilla" });
    expect(dialog).toHaveTextContent("Les classes ja generades es conservaran.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel·la" }));
    expect(planningState.templates[0]?.active).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Esborra plantilla" }));
    dialog = screen.getByRole("dialog", { name: "Esborra plantilla" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Esborra plantilla" }));
    await screen.findByRole("table", { name: "Quadre setmanal de la plantilla «Setmana B»" });
    expect(planningState.templates[0]?.active).toBe(false);
    expect(planningState.templates[0]?.classes).toEqual(before?.classes);
    expect(planningState.sessions).toEqual(sessions);
    expect(planningState.weeks).toEqual(weeks);
    expect(window.location.search).toBe("?template=template-setmana-b");
    expect(JSON.parse(localStorage.getItem(TEMPLATE_STORAGE_KEY) ?? "{}")).toMatchObject({
      WEEKDAYS: "template-setmana-b",
    });
    fireEvent.click(screen.getByRole("button", { name: "dl–dv: «Setmana B»" }));
    expect(screen.queryByRole("menuitemradio", { name: "Setmana A" })).not.toBeInTheDocument();
  });

  it("retires the last template, clears its saved selection and permits creating another", async () => {
    planningState.templates = planningState.templates.filter(
      (item) => item.id === "template-setmana-a",
    );
    await renderTemplates();
    fireEvent.click(screen.getByRole("button", { name: "Esborra plantilla" }));
    const dialog = screen.getByRole("dialog", { name: "Esborra plantilla" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Esborra plantilla" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("table", { name: /Quadre setmanal/u })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Esborra plantilla" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Canvia el nom" })).toBeDisabled();
    await waitFor(() => {
      expect(window.location.search).toBe("");
    });
    expect(JSON.parse(localStorage.getItem(TEMPLATE_STORAGE_KEY) ?? "null")).toEqual({});
    const createButton = screen.getAllByRole("button", { name: "Nova" })[0];
    if (createButton === undefined) throw new Error("Missing create template button");
    fireEvent.click(createButton);
    const create = screen.getByRole("dialog", { name: "Nova plantilla" });
    fireEvent.change(within(create).getByLabelText("Nom"), { target: { value: "Reinici" } });
    fireEvent.click(within(create).getByRole("button", { name: "Desa" }));
    await screen.findByRole("table", { name: "Quadre setmanal de la plantilla «Reinici»" });
  });

  it("shows a failed removal without removing or navigating away from the template", async () => {
    await renderTemplates();
    server.use(http.patch("*/api/v1/week-templates/:id", () => HttpResponse.error()));
    fireEvent.click(screen.getByRole("button", { name: "Esborra plantilla" }));
    const dialog = screen.getByRole("dialog", { name: "Esborra plantilla" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Esborra plantilla" }));
    expect(await within(dialog).findByRole("alert")).toBeVisible();
    expect(planningState.templates[0]?.active).toBe(true);
    expect(window.location.search).toBe("?template=template-setmana-a");
  });

  it("reports a concurrent change and reloads the version before an explicit retry", async () => {
    await renderTemplates();
    fireEvent.click(screen.getByRole("button", { name: "Canvia el nom" }));
    const dialog = screen.getByRole("dialog", { name: "Canvia el nom" });
    const current = planningState.templates[0];
    if (current === undefined) throw new Error("Missing template fixture");
    planningState.templates[0] = {
      ...current,
      notes: "Another administrator's note",
      version: current.version + 1,
    };
    fireEvent.change(within(dialog).getByLabelText("Nom"), { target: { value: "Setmana nova" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Desa" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Aquest element s'ha modificat des d'un altre lloc.",
    );
    expect(planningState.templates[0].name).toBe("Setmana A");
    fireEvent.click(within(dialog).getByRole("button", { name: "Desa" }));
    await screen.findByRole("table", { name: "Quadre setmanal de la plantilla «Setmana nova»" });
    expect(planningState.templates[0].notes).toBe("Another administrator's note");
  });

  it("prefills band and day from an empty cell, fills the description by levels, keeps the manual text and asks for another class in the band", async () => {
    await renderTemplates();

    fireEvent.click(screen.getByRole("button", { name: "Crear classe: divendres 18:50" }));
    const card = classCard();
    expect(within(card).getByLabelText("Franja")).toHaveValue("tpl-a-b1850");
    expect(within(card).getByRole("radio", { name: "divendres" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(within(card).getByRole("radio", { name: "Sense pista" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    fireEvent.click(within(card).getByRole("button", { name: "B" }));
    fireEvent.click(within(card).getByRole("button", { name: "C" }));
    const description = within(card).getByLabelText("Descripció");
    expect(description).toHaveAttribute("placeholder", "B+C");
    fireEvent.click(within(card).getByRole("button", { name: "D" }));
    expect(description).toHaveAttribute("placeholder", "B+C+D");

    fireEvent.change(description, { target: { value: "Obed. urbana" } });
    fireEvent.click(within(card).getByRole("button", { name: "D" }));
    expect(description).toHaveValue("Obed. urbana");
    expect(description).toHaveAttribute("placeholder", "B+C");

    fireEvent.click(within(card).getByRole("radio", { name: "Petita" }));
    fireEvent.click(within(card).getByRole("button", { name: "CREA LA CLASSE" }));

    const question = await screen.findByRole("dialog", {
      name: "Vols afegir-ne una altra a la mateixa franja?",
    });
    expect(
      await screen.findByRole("button", { name: "Obed. urbana · Laura · Petita" }),
    ).toBeInTheDocument();
    fireEvent.click(within(question).getByRole("button", { name: "Sí" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    const nextCard = classCard();
    expect(within(nextCard).getByLabelText("Franja")).toHaveValue("tpl-a-b1850");
    expect(within(nextCard).getByRole("radio", { name: "divendres" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(within(nextCard).getByLabelText("Descripció")).toHaveValue("");
  });

  it("saves every change of a full cell at once with the template version", async () => {
    await renderTemplates();

    const [mondayClass] = screen.getAllByRole("button", { name: "C+D+E · Laura · Carretera" });
    expect(mondayClass).toBeDefined();
    if (mondayClass === undefined) return;
    fireEvent.click(mondayClass);
    const card = screen.getByRole("region", { name: "Classe seleccionada" });
    expect(within(card).getByRole("radio", { name: "Carretera" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.click(within(card).getByRole("button", { name: "E" }));

    expect(await screen.findByRole("button", { name: "C+D · Laura · Carretera" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(
      within(screen.getByRole("region", { name: "Classe seleccionada" })).getByRole("button", {
        name: "F",
      }),
    );
    expect(
      await screen.findByRole("button", { name: "C+D+F · Laura · Carretera" }),
    ).toBeInTheDocument();
  });

  it("queues two quick changes of a full cell and sends each PATCH with the latest version", async () => {
    const bodies: { levelIds?: string[]; version: number }[] = [];
    server.use(
      http.patch("*/api/v1/week-templates/:id/classes/:classId", async ({ request }) => {
        bodies.push((await request.clone().json()) as { levelIds?: string[]; version: number });
      }),
    );
    await renderTemplates();

    const [mondayClass] = screen.getAllByRole("button", { name: "C+D+E · Laura · Carretera" });
    if (mondayClass === undefined) throw new TypeError("missing Monday class");
    fireEvent.click(mondayClass);
    const card = screen.getByRole("region", { name: "Classe seleccionada" });
    // Two clicks in a row, without waiting for the first response.
    fireEvent.click(within(card).getByRole("button", { name: "E" }));
    fireEvent.click(within(card).getByRole("button", { name: "F" }));

    expect(
      await screen.findByRole("button", { name: "C+D+F · Laura · Carretera" }),
    ).toBeInTheDocument();
    expect(bodies).toHaveLength(2);
    const [first, second] = bodies;
    expect(second?.version).toBe((first?.version ?? Number.NaN) + 1);
    expect(second?.levelIds).toEqual(["level-c", "level-d", "level-f"]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(within(classCard()).getByRole("button", { name: "F" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("reloads the template and remounts the card on STALE_VERSION", async () => {
    let templateReads = 0;
    server.use(
      http.get("*/api/v1/week-templates/:id", () => {
        templateReads += 1;
      }),
      http.patch(
        "*/api/v1/week-templates/:id/classes/:classId",
        () =>
          HttpResponse.json(
            { code: "STALE_VERSION", message: "Stale template version", traceId: "trace-stale" },
            { status: 409 },
          ),
        { once: true },
      ),
    );
    await renderTemplates();
    const readsBefore = templateReads;

    const [mondayClass] = screen.getAllByRole("button", { name: "C+D+E · Laura · Carretera" });
    if (mondayClass === undefined) throw new TypeError("missing Monday class");
    fireEvent.click(mondayClass);
    fireEvent.click(
      within(screen.getByRole("region", { name: "Classe seleccionada" })).getByRole("button", {
        name: "E",
      }),
    );

    expect(
      await screen.findByText(
        "Aquest element s'ha modificat des d'un altre lloc. Actualitza'l i torna-ho a provar.",
      ),
    ).toBeVisible();
    await waitFor(() => {
      expect(templateReads).toBeGreaterThan(readsBefore);
    });
    const card = screen.getByRole("region", { name: "Classe seleccionada" });
    await waitFor(() => {
      expect(within(card).getByRole("button", { name: "E" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });
    // The remounted card works on the fresh version.
    fireEvent.click(within(classCard()).getByRole("button", { name: "E" }));
    expect(
      await screen.findByRole("button", { name: "C+D · Laura · Carretera" }),
    ).toBeInTheDocument();
  });

  it("puts the form back to the saved class when a PATCH fails", async () => {
    server.use(
      http.patch(
        "*/api/v1/week-templates/:id/classes/:classId",
        () =>
          HttpResponse.json(
            { code: "LEVEL_REQUIRED", message: "At least one level", traceId: "trace-level" },
            { status: 422 },
          ),
        { once: true },
      ),
    );
    await renderTemplates();

    const [mondayClass] = screen.getAllByRole("button", { name: "C+D+E · Laura · Carretera" });
    if (mondayClass === undefined) throw new TypeError("missing Monday class");
    fireEvent.click(mondayClass);
    const card = screen.getByRole("region", { name: "Classe seleccionada" });
    fireEvent.click(within(card).getByRole("button", { name: "E" }));

    expect(await within(card).findByText("Tria un nivell.")).toBeVisible();
    expect(within(card).getByRole("button", { name: "E" })).toHaveAttribute("aria-pressed", "true");
    expect(within(card).getByLabelText("Descripció")).toHaveAttribute("placeholder", "C+D+E");
    expect(
      screen.getByRole("button", { name: "C+D+E · Laura · Carretera", pressed: true }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "C+D · Laura · Carretera" }),
    ).not.toBeInTheDocument();
  });

  it("shows a failed load of the weeks and the coverage with [Torna-ho a provar] instead of a loading table", async () => {
    const failure = () =>
      HttpResponse.json(
        { code: "INTERNAL_ERROR", message: "Unexpected error", traceId: "trace-load" },
        { status: 500 },
      );
    server.use(
      http.get("*/api/v1/weeks", failure, { once: true }),
      http.get("*/api/v1/coverage", failure, { once: true }),
    );
    await renderTemplates();

    const retry = await screen.findByRole("button", { name: "Torna-ho a provar" });
    const weeks = screen.getByRole("table", { name: "Setmanes" });
    expect(within(weeks).queryByText("Carregant…")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("table", { name: "Cobertura per nivell (places de la setmana)" }),
    ).not.toBeInTheDocument();

    fireEvent.click(retry);
    expect(
      (await within(weeks).findAllByText(/^\d{2}\/\d{2} · \d{2}:\d{2}$/u)).length,
    ).toBeGreaterThan(0);
    expect(
      await screen.findByRole("table", { name: "Cobertura per nivell (places de la setmana)" }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Torna-ho a provar" })).not.toBeInTheDocument();
  });

  it("shows each band error on the field that caused it", async () => {
    await renderTemplates();

    fireEvent.click(screen.getByRole("button", { name: "Franja" }));
    const drawer = await screen.findByRole("dialog", { name: "Nova franja" });
    const start = within(drawer).getByLabelText("Inici");
    const end = within(drawer).getByLabelText("Final");
    const fieldOf = (input: HTMLElement) => input.closest(".ah-form-field");

    fireEvent.change(start, { target: { value: "21:10" } });
    fireEvent.change(end, { target: { value: "21:34" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "Desa" }));
    expect(
      await within(drawer).findByText("Tria una hora en intervals de cinc minuts."),
    ).toBeVisible();
    expect(fieldOf(end)).toHaveClass("ah-form-field--error");
    expect(fieldOf(start)).not.toHaveClass("ah-form-field--error");

    fireEvent.change(start, { target: { value: "19:30" } });
    fireEvent.change(end, { target: { value: "21:40" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "Desa" }));
    expect(
      await within(drawer).findByText("Aquesta franja se superposa amb una altra."),
    ).toBeVisible();
    expect(fieldOf(start)).toHaveClass("ah-form-field--error");
    expect(fieldOf(end)).not.toHaveClass("ah-form-field--error");

    fireEvent.change(start, { target: { value: "21:10" } });
    fireEvent.change(end, { target: { value: "23:00" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "Desa" }));
    expect(
      await within(drawer).findByText("L'hora seleccionada és fora de l'horari d'obertura."),
    ).toBeVisible();
    expect(fieldOf(end)).toHaveClass("ah-form-field--error");
    expect(fieldOf(start)).not.toHaveClass("ah-form-field--error");
  });

  it("marks the inconsistency on the cells and in the footer note and blocks the generation", async () => {
    await renderTemplates();

    fireEvent.click(screen.getByRole("button", { name: "dl–dv: «Setmana A»" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Setmana B" }));

    await screen.findByRole("table", { name: "Quadre setmanal de la plantilla «Setmana B»" });
    expect(
      screen.getByText(
        "Incoherència: dimecres 20:00 — pista Central amb dues classes alhora. Mentre hi hagi incoherències no es poden generar classes d'aquesta plantilla.",
      ),
    ).toBeVisible();
    const flagged = screen.getAllByRole("button", {
      name: /Central · Pista amb dues classes alhora$/u,
    });
    expect(flagged).toHaveLength(2);
    flagged.forEach((cell) => {
      expect(cell).toHaveClass("ah-schedule-cell--warning");
    });
    expect(await screen.findByText("bloquejat: 1 incoherència a la plantilla")).toBeVisible();
    expect(screen.getByRole("button", { name: "GENERAR CLASSES" })).toBeDisabled();
    expect(
      screen.getByText(/Clica el nom d'un dia per veure'l per pista o per instructor/u),
    ).toBeVisible();
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem(TEMPLATE_STORAGE_KEY) ?? "{}")).toMatchObject({
        SATURDAY: "template-dissabtes",
        WEEKDAYS: "template-setmana-b",
      });
    });
    expect(window.location.search).toBe("?template=template-setmana-b");
  });

  it("confirms «Es generaran com a esborrany les classes de la setmana del …» and generates the proposed week", async () => {
    await renderTemplates();

    const generate = await screen.findByRole("button", { name: "GENERAR CLASSES" });
    await waitFor(() => {
      expect(generate).toBeEnabled();
    });
    expect(screen.getByRole("combobox", { name: "Setmana" })).toHaveDisplayValue(
      /^Setmana del \d+.* al \d+/u,
    );
    fireEvent.click(generate);

    const dialog = await screen.findByRole("dialog", { name: "Generar classes — per setmanes" });
    expect(
      within(dialog).getByText(
        /^Es generaran com a esborrany les classes de la setmana del \d{2}\/\d{2}\/\d{4}$/u,
      ),
    ).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "GENERAR CLASSES" }));

    expect(await screen.findByText("46 classes generades")).toBeVisible();
    const weeks = screen.getByRole("table", { name: "Setmanes" });
    await waitFor(() => {
      expect(within(weeks).queryByText("pendent")).not.toBeInTheDocument();
    });
    const undo = within(weeks).getByRole("button", { name: "Anul·la la generació" });
    fireEvent.click(undo);
    const cancelled = await screen.findByRole("dialog", { name: "Anul·la la generació" });
    fireEvent.click(within(cancelled).getByRole("button", { name: "Cancel·la" }));
    await waitFor(() => expect(cancelled).not.toBeInTheDocument());
    // Refreshing the generated weeks can replace the original button.
    const currentWeeks = await screen.findByRole("table", { name: "Setmanes" });
    const reopen = await within(currentWeeks).findByRole("button", {
      name: "Anul·la la generació",
    });
    expect(reopen).toBeEnabled();
    fireEvent.click(reopen);
    const confirmed = await screen.findByRole("dialog", { name: "Anul·la la generació" });
    fireEvent.click(within(confirmed).getByRole("button", { name: "Anul·la la generació" }));
    expect(await screen.findByText("La setmana torna a estar pendent de generar.")).toBeVisible();
    expect(
      await within(screen.getByRole("table", { name: "Setmanes" })).findByText("pendent"),
    ).toBeVisible();
  });

  it("offers undo on the last generated draft even when that week has already ended", async () => {
    const previous = planningState.weeks.find((week) => week.state === "GENERATED");
    if (previous === undefined) throw new TypeError("missing generated week fixture");
    planningState.weeks.splice(0, planningState.weeks.length, {
      ...previous,
      id: "week-2020-01-06",
      startDate: "2020-01-06",
      endDate: "2020-01-12",
      isoWeek: 2,
      isoYear: 2020,
      generatedAt: "2020-01-01T08:00:00Z",
    });
    await renderTemplates();
    const row = await screen.findByRole("row", { name: /2020/u });
    expect(within(row).getByRole("button", { name: "Anul·la la generació" })).toBeVisible();
  });

  it("hides every action from INSTRUCTOR and keeps the cells inert (A22 c)", async () => {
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
    const { onNavigate } = await renderTemplates({ readOnly: true });

    for (const name of [
      "Nova",
      "Duplica",
      "Canvia el nom",
      "Esborra plantilla",
      "Franja",
      "Crear classe",
      "GENERAR CLASSES",
    ]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole("region", { name: "Crear classe" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Crear classe:/u })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "A · Laura · Petita" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("group", { name: "A · Laura · Petita" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Franja 08:30–09:30" })).not.toBeInTheDocument();
    expect(
      await screen.findByRole("table", { name: "Cobertura per nivell (places de la setmana)" }),
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "dilluns" }));
    expect(onNavigate).toHaveBeenCalledWith("/plantilles/template-setmana-a/dia/monday");
  });

  it("shows the coverage table with the D3 vocabulary and one-decimal places", async () => {
    await renderTemplates();

    const coverage = await screen.findByRole("table", {
      name: "Cobertura per nivell (places de la setmana)",
    });
    expect(
      within(coverage).getByRole("row", { name: /^A 100 70,5 233% 227% ajustat$/u }),
    ).toBeInTheDocument();
    expect(
      within(coverage).getByRole("row", { name: /^F 28 14 175% 140% cal ampliar$/u }),
    ).toBeInTheDocument();
    expect(
      within(coverage).getByRole("row", { name: /^C 105 60,5 250% 173% manca oferta$/u }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /bé > 240 % · ajustat 190–240 % · manca oferta 150–190 % · cal ampliar < 150 %$/u,
      ),
    ).toBeVisible();
  });

  it("R-06-15 offers instructor chips with maxInstructorsPerClass = 2", async () => {
    mockScenario("planningTwoInstructors");
    await renderTemplates();

    const card = await waitFor(() => classCard());
    const instructors = await within(card).findByRole("group", { name: "Instructors (màx. 2)" });
    fireEvent.click(within(instructors).getByRole("button", { name: "Laura" }));
    fireEvent.click(within(instructors).getByRole("button", { name: "Marc" }));
    expect(within(instructors).getByRole("button", { name: "Anna" })).toBeDisabled();
  });

  it("R-06-15 hides levels and coverage with levels.enabled = false and requires a manual description", async () => {
    mockScenario("planningNoLevels");
    await renderTemplates();

    const card = await waitFor(() => classCard());
    await waitFor(() => {
      expect(within(card).queryByRole("group", { name: "Nivells" })).not.toBeInTheDocument();
    });
    fireEvent.click(within(card).getByRole("button", { name: "CREA LA CLASSE" }));
    expect(await within(card).findByText("Escriu una descripció.")).toBeVisible();
    expect(
      screen.queryByRole("table", { name: "Cobertura per nivell (places de la setmana)" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).toHaveTextContent("Escriu una descripció.");
  });
});

/** `club.openingHours` of the mock club through the api (R-02-09: an absent weekday is closed). */
async function putOpeningHours(days: readonly string[]) {
  const api = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
  const current = await api.GET("/club/opening-hours");
  await api.PUT("/club/opening-hours", {
    body: {
      value: Object.fromEntries(days.map((day) => [day, { close: "22:00", open: "07:00" }])),
      version: current.data?.version ?? 1,
    },
  });
}

/** The JSON bodies of the band requests (`POST …/bands`, `PATCH …/bands/{id}`) sent. */
function captureBandBodies(): { body: unknown; method: string }[] {
  const seen: { body: unknown; method: string }[] = [];
  server.events.on("request:start", ({ request }) => {
    if (!/\/bands(\/[^/]+)?$/u.test(new URL(request.url).pathname)) return;
    if (request.method !== "POST" && request.method !== "PATCH") return;
    void request
      .clone()
      .json()
      .then((body: unknown) => seen.push({ body, method: request.method }));
  });
  return seen;
}

function settle(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 50);
  });
}

const CLOSED_MONDAY = "Dies de tancament: dilluns. Aquesta plantilla no admet franges.";

describe("T-06-26 E4-W06 D3 edit-mode leftovers of the E4-W01 round-2 review", () => {
  function openMondayClass() {
    const [mondayClass] = screen.getAllByRole("button", { name: "C+D+E · Laura · Carretera" });
    if (mondayClass === undefined) throw new TypeError("missing Monday class");
    fireEvent.click(mondayClass);
    return screen.getByRole("region", { name: "Classe seleccionada" });
  }

  it("R-06-02 #3 «Treu de la plantilla» waits for the level PATCH queued before it: the DELETE never overtakes it", async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const events: string[] = [];
    server.use(
      // Falls through to the stateful mock once released.
      http.patch("*/api/v1/week-templates/:id/classes/:classId", async () => {
        await held;
        events.push("PATCH answered");
      }),
    );
    server.events.on("request:start", ({ request }) => {
      if (request.method === "DELETE") events.push("DELETE sent");
    });
    await renderTemplates();
    const card = openMondayClass();
    fireEvent.click(within(card).getByRole("button", { name: "E" }));
    fireEvent.click(within(card).getByRole("button", { name: "Treu de la plantilla" }));
    await settle();
    expect(events).toEqual([]);

    release();
    await waitFor(() => {
      expect(events).toEqual(["PATCH answered", "DELETE sent"]);
    });
    await waitFor(() => {
      expect(screen.getByRole("region", { name: "Crear classe" })).toBeVisible();
    });
  });

  it("S06 §3 #4 without the opening hours, OUTSIDE_OPENING_HOURS lands on the time the admin moved; a new band gets it without a field", async () => {
    server.use(
      http.get("*/api/v1/club/opening-hours", () =>
        HttpResponse.json(
          { code: "INTERNAL_ERROR", message: "Internal error", traceId: "trace-e4-w06" },
          { status: 500 },
        ),
      ),
    );
    await renderTemplates();
    await screen.findByRole("button", { name: "Torna-ho a provar" });
    const fieldOf = (input: HTMLElement) => input.closest(".ah-form-field");
    const outside = "L'hora seleccionada és fora de l'horari d'obertura.";

    fireEvent.click(screen.getByRole("button", { name: "Franja 08:30–09:30" }));
    const edit = await screen.findByRole("dialog", { name: "Franja 08:30–09:30" });
    const start = within(edit).getByLabelText("Inici");
    const end = within(edit).getByLabelText("Final");
    // Only the end moved (the mock club opens 07:00–22:00): the end is to blame.
    fireEvent.change(end, { target: { value: "23:00" } });
    fireEvent.click(within(edit).getByRole("button", { name: "Desa" }));
    expect(await within(edit).findByText(outside)).toBeVisible();
    expect(fieldOf(end)).toHaveClass("ah-form-field--error");
    expect(fieldOf(start)).not.toHaveClass("ah-form-field--error");

    // Only the start moved: the start is to blame.
    fireEvent.change(end, { target: { value: "09:30" } });
    fireEvent.change(start, { target: { value: "06:00" } });
    fireEvent.click(within(edit).getByRole("button", { name: "Desa" }));
    await waitFor(() => {
      expect(fieldOf(start)).toHaveClass("ah-form-field--error");
    });
    expect(fieldOf(end)).not.toHaveClass("ah-form-field--error");
    fireEvent.click(within(edit).getByRole("button", { name: "Tanca" }));

    // A new band sends both times: no hours are assumed to pick one.
    fireEvent.click(screen.getByRole("button", { name: "Franja" }));
    const create = await screen.findByRole("dialog", { name: "Nova franja" });
    const newStart = within(create).getByLabelText("Inici");
    const newEnd = within(create).getByLabelText("Final");
    fireEvent.change(newStart, { target: { value: "22:10" } });
    fireEvent.change(newEnd, { target: { value: "23:00" } });
    fireEvent.click(within(create).getByRole("button", { name: "Desa" }));
    expect(await within(create).findByRole("alert")).toHaveTextContent(outside);
    expect(fieldOf(newStart)).not.toHaveClass("ah-form-field--error");
    expect(fieldOf(newEnd)).not.toHaveClass("ah-form-field--error");
  });

  it("R-06-02 #7 a failed chip PATCH puts back only the chips: the text still being typed in «Descripció» and «Límit» stays", async () => {
    server.use(
      http.patch(
        "*/api/v1/week-templates/:id/classes/:classId",
        () =>
          HttpResponse.json(
            { code: "LEVEL_REQUIRED", message: "At least one level", traceId: "trace-level" },
            { status: 422 },
          ),
        { once: true },
      ),
    );
    await renderTemplates();
    const card = openMondayClass();
    // Typed, not committed yet (the commit happens on blur).
    fireEvent.change(within(card).getByLabelText("Descripció"), {
      target: { value: "Obed. prova" },
    });
    fireEvent.change(within(card).getByLabelText("Límit"), { target: { value: "6" } });
    fireEvent.click(within(card).getByRole("button", { name: "E" }));

    expect(await within(card).findByText("Tria un nivell.")).toBeVisible();
    expect(within(card).getByRole("button", { name: "E" })).toHaveAttribute("aria-pressed", "true");
    expect(within(card).getByLabelText("Descripció")).toHaveValue("Obed. prova");
    expect(within(card).getByLabelText("Límit")).toHaveValue(6);
  });
});

/**
 * The first class `PATCH` waits until `release()`, then answers `answer` (or falls through to the
 * stateful mock). `events` records, in order, what is sent and when the held PATCH answers.
 */
function holdFirstClassPatch(answer?: () => Response) {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const events: string[] = [];
  let first = true;
  server.use(
    http.patch("*/api/v1/week-templates/:id/classes/:classId", async () => {
      if (!first) return undefined;
      first = false;
      await held;
      events.push("PATCH answered");
      return answer?.();
    }),
  );
  server.events.on("request:start", ({ request }) => {
    if (request.method === "PATCH" || request.method === "DELETE") {
      events.push(`${request.method} sent`);
    }
  });
  return {
    events,
    release: () => {
      release();
    },
  };
}

const UNEXPECTED_ERROR =
  "S'ha produït un error inesperat. Torna-ho a provar; si persisteix, posa't en contacte amb el club.";

/** An empty band 21:00–22:00 on «Setmana A» (the mock refuses to remove a band with classes). */
async function addEmptyBand() {
  const api = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
  await api.POST("/week-templates/{id}/bands", {
    body: { endTime: "22:00", startTime: "21:00" },
    params: { path: { id: "template-setmana-a" } },
  });
}

describe("T-06-26 E4-W14 D3 coverage of the progression levels (E4-W06 review #8)", () => {
  it("R-06-06 the coverage table lists only the progression levels: Teràpia and Pendent never, Cadells not once it leaves the progression", async () => {
    await renderTemplates();
    const title = "Cobertura per nivell (places de la setmana)";
    const levelsOf = (table: HTMLElement) =>
      within(table)
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.querySelector("th, td")?.textContent.trim());
    const coverage = await screen.findByRole("table", { name: title });
    expect(levelsOf(coverage)).toEqual(["Cadells", "A", "B", "C", "D", "E", "F", "G"]);
    cleanup();

    // The admin takes Cadells out of the progression on D11 (PATCH /levels/{id}, S05 §2).
    const api = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
    const cadells = (await api.GET("/levels")).data?.items.find((level) => level.code === "P");
    if (cadells === undefined) throw new TypeError("Missing Cadells");
    await api.PATCH("/levels/{id}", {
      body: { progression: false, version: cadells.version },
      params: { path: { id: cadells.id } },
    });
    await renderTemplates();
    const without = await screen.findByRole("table", { name: title });
    await waitFor(() => {
      expect(levelsOf(without)).toEqual(["A", "B", "C", "D", "E", "F", "G"]);
    });
  });

  it("R-06-06 T-06-05 E4-W14 round 2 (review nit #8) a level put into the progression gets its row: no dogs yet, so «sense gossos» and no ratios", async () => {
    const api = createApiClient({ baseUrl: `${window.location.origin}/api/v1` });
    const therapy = (await api.GET("/levels")).data?.items.find((level) => level.code === "T");
    if (therapy === undefined) throw new TypeError("Missing Teràpia");
    await api.PATCH("/levels/{id}", {
      body: { progression: true, version: therapy.version },
      params: { path: { id: therapy.id } },
    });
    const answer = await api.GET("/coverage", {
      params: { query: { templateId: "template-setmana-a" } },
    });
    expect(answer.data?.levels.find((level) => level.levelId === therapy.id)).toEqual({
      booked: null,
      dogsActive: 0,
      dogsTotal: 0,
      levelId: therapy.id,
      maxRatioPct: null,
      maxSeats: 0,
      name: "Teràpia",
      propRatioPct: null,
      propSeats: 0,
      status: "NO_DOGS",
    });

    await renderTemplates();
    const coverage = await screen.findByRole("table", {
      name: "Cobertura per nivell (places de la setmana)",
    });
    const row = await within(coverage).findByRole("row", { name: /^Teràpia /u });
    expect(within(row).getByText("sense gossos")).toBeVisible();
  });
});

describe("T-06-26 E4-W14 D3 the removal queue (E4-W06 review #3 and #4)", () => {
  function openMondayClass() {
    const [mondayClass] = screen.getAllByRole("button", { name: "C+D+E · Laura · Carretera" });
    if (mondayClass === undefined) throw new TypeError("missing Monday class");
    fireEvent.click(mondayClass);
    return screen.getByRole("region", { name: "Classe seleccionada" });
  }

  it("R-06-02 «Esborra la franja» (removeBand) waits in the queue for the level PATCH before it; then the drawer closes", async () => {
    await addEmptyBand();
    const queue = holdFirstClassPatch();
    await renderTemplates();
    const card = openMondayClass();
    fireEvent.click(within(card).getByRole("button", { name: "E" }));
    fireEvent.click(screen.getByRole("button", { name: "Franja 21:00–22:00" }));
    const drawer = await screen.findByRole("dialog", { name: "Franja 21:00–22:00" });
    fireEvent.click(within(drawer).getByRole("button", { name: "Esborra la franja" }));
    await settle();
    expect(queue.events).toEqual(["PATCH sent"]);

    queue.release();
    await waitFor(() => {
      expect(queue.events).toEqual(["PATCH sent", "PATCH answered", "DELETE sent"]);
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Franja 21:00–22:00" })).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Franja 21:00–22:00" })).not.toBeInTheDocument();
    });
  });

  it("R-06-02 a band removal never drops a class change queued after it: the PATCH is sent once the DELETE answers", async () => {
    await addEmptyBand();
    const queue = holdFirstClassPatch();
    await renderTemplates();
    const card = openMondayClass();
    fireEvent.click(within(card).getByRole("button", { name: "E" }));
    fireEvent.click(screen.getByRole("button", { name: "Franja 21:00–22:00" }));
    const drawer = await screen.findByRole("dialog", { name: "Franja 21:00–22:00" });
    fireEvent.click(within(drawer).getByRole("button", { name: "Esborra la franja" }));
    // The removal waits behind the held PATCH; the admin moves the class to Central meanwhile.
    fireEvent.click(within(classCard()).getByRole("radio", { name: "Central" }));
    await settle();
    expect(queue.events).toEqual(["PATCH sent"]);

    queue.release();
    await waitFor(() => {
      expect(queue.events).toEqual(["PATCH sent", "PATCH answered", "DELETE sent", "PATCH sent"]);
    });
    await waitFor(() => {
      expect(within(classCard()).getByRole("radio", { name: "Central" })).toHaveAttribute(
        "aria-checked",
        "true",
      );
    });
    expect(
      await screen.findByRole("button", { name: "C+D · Laura · Central" }),
    ).toBeInTheDocument();
  });

  it("R-06-02 a failed «Treu de la plantilla» keeps the change queued after it: its PATCH is sent", async () => {
    server.use(
      http.delete("*/api/v1/week-templates/:id/classes/:classId", () =>
        HttpResponse.json(
          { code: "INTERNAL_ERROR", message: "Unexpected error", traceId: "trace-e4-w14" },
          { status: 500 },
        ),
      ),
    );
    const queue = holdFirstClassPatch();
    await renderTemplates();
    const card = openMondayClass();
    fireEvent.click(within(card).getByRole("button", { name: "E" }));
    fireEvent.click(within(card).getByRole("button", { name: "Treu de la plantilla" }));
    fireEvent.click(within(card).getByRole("radio", { name: "Central" }));
    await settle();

    queue.release();
    await waitFor(() => {
      expect(queue.events).toEqual(["PATCH sent", "PATCH answered", "DELETE sent", "PATCH sent"]);
    });
    // The class is still there, with both changes saved, and the DELETE's error in the card.
    await waitFor(() => {
      expect(within(classCard()).getByRole("radio", { name: "Central" })).toHaveAttribute(
        "aria-checked",
        "true",
      );
    });
    expect(screen.getByRole("region", { name: "Classe seleccionada" })).toBeVisible();
    expect(await screen.findByRole("button", { name: "C+D · Laura · Central" })).toBeVisible();
    expect(await within(classCard()).findByText(UNEXPECTED_ERROR)).toBeVisible();
  });

  it("R-06-02 #7 a change dropped after a failed PATCH is never left on screen: its chip goes back and the first error stays", async () => {
    const queue = holdFirstClassPatch(() =>
      HttpResponse.json(
        { code: "LEVEL_REQUIRED", message: "At least one level", traceId: "trace-level" },
        { status: 422 },
      ),
    );
    await renderTemplates();
    const card = openMondayClass();
    fireEvent.click(within(card).getByRole("button", { name: "E" }));
    fireEvent.click(within(card).getByRole("radio", { name: "Central" }));
    expect(within(card).getByRole("radio", { name: "Central" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    queue.release();
    expect(await within(card).findByText("Tria un nivell.")).toBeVisible();
    // The ring change was built on the refused one: dropped, and its chip is put back.
    await waitFor(() => {
      expect(within(card).getByRole("radio", { name: "Carretera" })).toHaveAttribute(
        "aria-checked",
        "true",
      );
    });
    expect(within(card).getByRole("radio", { name: "Central" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(within(card).getByText("Tria un nivell.")).toBeVisible();
    await settle();
    expect(queue.events).toEqual(["PATCH sent", "PATCH answered"]);
  });
});

describe("T-06-26 E4-W14 round 2 D3 the queue drops only the removed or refused class's changes (review #2)", () => {
  const LEVEL_REQUIRED = "Tria un nivell.";
  const NOT_FOUND = "No s'ha trobat l'element sol·licitat.";

  function openClass(name: string) {
    const [cell] = screen.getAllByRole("button", { name });
    if (cell === undefined) throw new TypeError(`missing class ${name}`);
    fireEvent.click(cell);
    return screen.getByRole("region", { name: "Classe seleccionada" });
  }

  function toastText() {
    return document.querySelector(".ah-toast")?.textContent ?? "";
  }

  it("R-06-02 class B's chip change, queued behind class A's removal, is saved with the template's new version", async () => {
    const queue = holdFirstClassPatch();
    await renderTemplates();
    const classA = openClass("C+D+E · Laura · Carretera");
    fireEvent.click(within(classA).getByRole("button", { name: "E" }));
    fireEvent.click(within(classA).getByRole("button", { name: "Treu de la plantilla" }));
    // While A's removal waits behind its held PATCH, the admin opens class B and moves it.
    const classB = openClass("A · Laura · Petita");
    fireEvent.click(within(classB).getByRole("radio", { name: "Central" }));
    await settle();
    expect(queue.events).toEqual(["PATCH sent"]);

    queue.release();
    await waitFor(() => {
      expect(queue.events).toEqual(["PATCH sent", "PATCH answered", "DELETE sent", "PATCH sent"]);
    });
    // B's change was saved (a stale version would have answered 409 STALE_VERSION).
    expect(
      (await screen.findAllByRole("button", { name: /^A · Laura · Central/u })).length,
    ).toBeGreaterThan(0);
    expect(within(classCard()).getByRole("radio", { name: "Central" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.queryByRole("button", { name: "C+D · Laura · Carretera" })).toBeNull();
    expect(toastText()).toBe("");
  });

  it("R-06-02 class B's change queued behind class A's refused PATCH is sent; A's error goes to the page, since A's form is gone", async () => {
    const queue = holdFirstClassPatch(() =>
      HttpResponse.json(
        { code: "LEVEL_REQUIRED", message: "At least one level", traceId: "trace-level" },
        { status: 422 },
      ),
    );
    await renderTemplates();
    const classCellsBefore = screen.getAllByRole("button", {
      name: "C+D+E · Laura · Carretera",
    }).length;
    const classA = openClass("C+D+E · Laura · Carretera");
    fireEvent.click(within(classA).getByRole("button", { name: "E" }));
    const classB = openClass("A · Laura · Petita");
    fireEvent.click(within(classB).getByRole("radio", { name: "Central" }));
    await settle();

    queue.release();
    await waitFor(() => {
      expect(queue.events).toEqual(["PATCH sent", "PATCH answered", "PATCH sent"]);
    });
    expect(
      (await screen.findAllByRole("button", { name: /^A · Laura · Central/u })).length,
    ).toBeGreaterThan(0);
    await waitFor(() => {
      expect(toastText()).toContain(LEVEL_REQUIRED);
    });
    // B's card shows B's saved change and no error of A.
    expect(within(classCard()).queryByText(LEVEL_REQUIRED)).toBeNull();
    expect(screen.getAllByRole("button", { name: "C+D+E · Laura · Carretera" }).length).toBe(
      classCellsBefore,
    );
  });

  it("R-06-02 a change of class A queued after A's own removal is dropped with a message: the class no longer exists", async () => {
    const queue = holdFirstClassPatch();
    await renderTemplates();
    const classA = openClass("C+D+E · Laura · Carretera");
    fireEvent.click(within(classA).getByRole("button", { name: "E" }));
    fireEvent.click(within(classA).getByRole("button", { name: "Treu de la plantilla" }));
    fireEvent.click(within(classA).getByRole("radio", { name: "Central" }));
    await settle();

    queue.release();
    await waitFor(() => {
      expect(screen.getByRole("region", { name: "Crear classe" })).toBeVisible();
    });
    await waitFor(() => {
      expect(toastText()).toContain(NOT_FOUND);
    });
    await settle();
    expect(queue.events).toEqual(["PATCH sent", "PATCH answered", "DELETE sent"]);
  });
});

describe("T-06-26 E4-W10 D3 closed days (S06 R-06-01, S02 R-02-09)", () => {
  it("R-06-01 R-02-09 a template whose kind has a closed day takes no band: the drawer says which day and sends nothing; the Saturday template still takes one", async () => {
    // Monday is absent from club.openingHours: every WEEKDAYS band would be refused by the api.
    await putOpeningHours(["TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]);
    const bands = captureBandBodies();
    await renderTemplates();

    fireEvent.click(screen.getByRole("button", { name: "Franja" }));
    const drawer = await screen.findByRole("dialog", { name: "Nova franja" });
    expect(await within(drawer).findByText(CLOSED_MONDAY)).toBeVisible();
    fireEvent.change(within(drawer).getByLabelText("Inici"), { target: { value: "10:00" } });
    fireEvent.change(within(drawer).getByLabelText("Final"), { target: { value: "11:00" } });
    const save = within(drawer).getByRole("button", { name: "Desa" });
    expect(save).toBeDisabled();
    const form = save.closest("form");
    if (form === null) throw new TypeError("Missing the band form");
    fireEvent.submit(form);
    await settle();
    expect(bands).toEqual([]);
    fireEvent.click(within(drawer).getByRole("button", { name: "Tanca" }));

    // An existing band is refused the same way.
    fireEvent.click(screen.getByRole("button", { name: "Franja 08:30–09:30" }));
    const edit = await screen.findByRole("dialog", { name: "Franja 08:30–09:30" });
    expect(within(edit).getByText(CLOSED_MONDAY)).toBeVisible();
    expect(within(edit).getByRole("button", { name: "Desa" })).toBeDisabled();
    fireEvent.click(within(edit).getByRole("button", { name: "Tanca" }));

    // The Saturday template has no closed day: its band is sent and saved.
    fireEvent.click(screen.getByRole("button", { name: "Dissabtes" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Dissabtes" }));
    await screen.findByRole("table", { name: "Quadre setmanal de la plantilla «Dissabtes»" });
    fireEvent.click(screen.getByRole("button", { name: "Franja" }));
    const saturday = await screen.findByRole("dialog", { name: "Nova franja" });
    expect(within(saturday).queryByText(/El club està tancat/u)).not.toBeInTheDocument();
    fireEvent.change(within(saturday).getByLabelText("Inici"), { target: { value: "13:00" } });
    fireEvent.change(within(saturday).getByLabelText("Final"), { target: { value: "14:00" } });
    fireEvent.click(within(saturday).getByRole("button", { name: "Desa" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Nova franja" })).not.toBeInTheDocument();
    });
    expect(bands).toEqual([{ body: { endTime: "14:00", startTime: "13:00" }, method: "POST" }]);
  });

  it("S06 §3 a failed GET /club/opening-hours shows its error with [Torna-ho a provar] instead of assuming 07:00–22:00; after the retry the closed Monday is named again", async () => {
    // Monday closed: once the hours are read, the WEEKDAYS band drawer must say so.
    await putOpeningHours(["TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]);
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
    await renderTemplates();
    const retry = await screen.findByRole("button", { name: "Torna-ho a provar" });
    expect(
      screen.getByText(
        "S'ha produït un error inesperat. Torna-ho a provar; si persisteix, posa't en contacte amb el club.",
      ),
    ).toBeVisible();
    failOpeningHours = false;
    fireEvent.click(retry);
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Torna-ho a provar" })).not.toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Franja" }));
    const drawer = await screen.findByRole("dialog", { name: "Nova franja" });
    expect(await within(drawer).findByText(CLOSED_MONDAY)).toBeVisible();
    expect(within(drawer).getByRole("button", { name: "Desa" })).toBeDisabled();
  });
});

describe("T-06-26 E4-W11 D3 follow-ups of the E4-W10 review", () => {
  it("R-06-01 R-02-09 the closed days read as a label with the days joined as a list: «Dies de tancament: dilluns i dimarts. …»", async () => {
    await putOpeningHours(["WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]);
    await renderTemplates();
    fireEvent.click(screen.getByRole("button", { name: "Franja" }));
    const drawer = await screen.findByRole("dialog", { name: "Nova franja" });
    expect(
      await within(drawer).findByText(
        "Dies de tancament: dilluns i dimarts. Aquesta plantilla no admet franges.",
      ),
    ).toBeVisible();
    fireEvent.click(within(drawer).getByRole("button", { name: "Tanca" }));

    // The Saturday template: a closed Saturday reads the same way.
    await putOpeningHours(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SUNDAY"]);
    cleanup();
    await renderTemplates();
    fireEvent.click(screen.getByRole("button", { name: "Dissabtes" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Dissabtes" }));
    await screen.findByRole("table", { name: "Quadre setmanal de la plantilla «Dissabtes»" });
    fireEvent.click(screen.getByRole("button", { name: "Franja" }));
    const saturday = await screen.findByRole("dialog", { name: "Nova franja" });
    expect(
      await within(saturday).findByText(
        "Dies de tancament: dissabte. Aquesta plantilla no admet franges.",
      ),
    ).toBeVisible();
  });

  it("MATRIU_PERMISOS an INSTRUCTOR on D3 never calls GET /club/opening-hours (read-only)", async () => {
    mockScenario("instructor");
    const seen: string[] = [];
    server.events.on("request:start", ({ request }) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/club/opening-hours")) seen.push(`${request.method} ${path}`);
    });
    await renderTemplates({ readOnly: true });
    expect(
      await screen.findByRole("table", { name: "Cobertura per nivell (places de la setmana)" }),
    ).toBeVisible();
    await settle();
    expect(seen).toEqual([]);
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

describe("T-06-22 E7-W06 step 1 (CONVENCIONS_API §7, E79, E80): D3's week generation keeps its key on IN_PROGRESS", () => {
  it("E7-W06 step 1: D3's generation modal stays open with its Idempotency-Key on IN_PROGRESS, says «L'operació encara està en curs…» in the modal, the retry sends the same key, and the same generation after the api's answer takes a new key", async () => {
    const sent: { body: unknown; key: string | null }[] = [];
    server.use(
      http.post("*/api/v1/weeks/:id/generation", async ({ request }) => {
        sent.push({
          body: await request.clone().json(),
          key: request.headers.get("Idempotency-Key"),
        });
        if (sent.length === 1) return HttpResponse.json(IN_PROGRESS_BODY, { status: 409 });
        if (sent.length === 2) {
          return HttpResponse.json(
            { code: "WEEK_IN_PAST", details: {}, message: "past", traceId: "t-past" },
            { status: 422 },
          );
        }
        return undefined;
      }),
    );
    await renderTemplates();
    const generate = await screen.findByRole("button", { name: "GENERAR CLASSES" });
    await waitFor(() => {
      expect(generate).toBeEnabled();
    });
    const confirm = async () => {
      const dialog = await screen.findByRole("dialog", { name: "Generar classes — per setmanes" });
      fireEvent.click(within(dialog).getByRole("button", { name: "GENERAR CLASSES" }));
      return dialog;
    };
    fireEvent.click(generate);
    const dialog = await confirm();
    expect(await within(dialog).findByText(IN_PROGRESS_TEXT)).toBeVisible();
    // Not the generation's answer: the modal stays, and its button sends the same submission.
    expect(screen.getByRole("dialog", { name: "Generar classes — per setmanes" })).toBe(dialog);
    await waitFor(() => {
      expect(within(dialog).getByRole("button", { name: "GENERAR CLASSES" })).toBeEnabled();
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "GENERAR CLASSES" }));
    expect(await screen.findByText("Aquesta setmana ja ha passat.")).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    // The api answered: generating the same week again is a new submission.
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "GENERAR CLASSES" })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole("button", { name: "GENERAR CLASSES" }));
    await confirm();
    expect(await screen.findByText("46 classes generades")).toBeVisible();
    expect(sent).toHaveLength(3);
    expect(sent[1]?.body).toEqual(sent[0]?.body);
    expect(sent[2]?.body).toEqual(sent[0]?.body);
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/u);
    expect(sent[1]?.key).toBe(sent[0]?.key);
    expect(sent[2]?.key).not.toBe(sent[0]?.key);
  });

  it("E7-W06 step 1 (its review #1): the modal stays on the week the admin confirmed — when the first request did generate it meanwhile (the candidates reload no longer offers it), the modal closes and never sends the next week", async () => {
    const sent: { path: string }[] = [];
    let confirmedDate: string | undefined;
    server.use(
      http.post("*/api/v1/weeks/:id/generation", ({ params }) => {
        sent.push({ path: String(params.id) });
        // The first request commits behind the IN_PROGRESS answer: its week is generated now.
        const week = planningState.weeks.find((item) => item.id === String(params.id));
        if (week !== undefined) {
          confirmedDate = week.startDate;
          week.generatedAt = new Date().toISOString();
        }
        return HttpResponse.json(IN_PROGRESS_BODY, { status: 409 });
      }),
    );
    await renderTemplates();
    const generate = await screen.findByRole("button", { name: "GENERAR CLASSES" });
    await waitFor(() => {
      expect(generate).toBeEnabled();
    });
    fireEvent.click(generate);
    const dialog = await screen.findByRole("dialog", { name: "Generar classes — per setmanes" });
    const confirmText = dialog.textContent;
    fireEvent.click(within(dialog).getByRole("button", { name: "GENERAR CLASSES" }));
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    // The candidates read again after the answer no longer hold the confirmed week.
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(confirmedDate).toBeDefined();
    expect(confirmText).not.toBe("");
    expect(sent).toHaveLength(1);
  });
});

describe("E7-W07 step 4 (CONVENCIONS_API §7, E85): D3's week generation follows the shared submission-key rule", () => {
  it("T-06-26 T-06-22 E7-W07 step 4 (CONVENCIONS_API §7, E85): a 503 with the api's body keeps the generation modal open with its Idempotency-Key, so the retry sends the same key; a 422 TEMPLATE_KIND_MISMATCH retires it, so the same generation sent again takes a new key", async () => {
    const sent: { body: unknown; key: string | null }[] = [];
    server.use(
      http.post("*/api/v1/weeks/:id/generation", async ({ request }) => {
        sent.push({
          body: await request.clone().json(),
          key: request.headers.get("Idempotency-Key"),
        });
        if (sent.length === 1) {
          return HttpResponse.json(
            { code: "INTERNAL_ERROR", details: {}, message: "Unexpected error", traceId: "t-503" },
            { status: 503 },
          );
        }
        if (sent.length === 2) {
          return HttpResponse.json(
            { code: "TEMPLATE_KIND_MISMATCH", details: {}, message: "kind", traceId: "t-422" },
            { status: 422 },
          );
        }
        return undefined;
      }),
    );
    await renderTemplates();
    const generate = await screen.findByRole("button", { name: "GENERAR CLASSES" });
    await waitFor(() => {
      expect(generate).toBeEnabled();
    });
    const confirm = async () => {
      const dialog = await screen.findByRole("dialog", { name: "Generar classes — per setmanes" });
      fireEvent.click(within(dialog).getByRole("button", { name: "GENERAR CLASSES" }));
      return dialog;
    };
    fireEvent.click(generate);
    const dialog = await confirm();
    expect(
      await within(dialog).findByText(
        "S'ha produït un error inesperat. Torna-ho a provar; si persisteix, posa't en contacte amb el club.",
      ),
    ).toBeVisible();
    // Not the generation's answer: the modal stays, and its button sends the same submission.
    expect(screen.getByRole("dialog", { name: "Generar classes — per setmanes" })).toBe(dialog);
    await waitFor(() => {
      expect(within(dialog).getByRole("button", { name: "GENERAR CLASSES" })).toBeEnabled();
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "GENERAR CLASSES" }));
    expect(await screen.findByText("El tipus de plantilla no coincideix.")).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    // The api answered (a 4xx with its body): generating the same week again is a new submission.
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "GENERAR CLASSES" })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole("button", { name: "GENERAR CLASSES" }));
    await confirm();
    expect(await screen.findByText("46 classes generades")).toBeVisible();
    expect(sent).toHaveLength(3);
    expect(sent[1]?.body).toEqual(sent[0]?.body);
    expect(sent[2]?.body).toEqual(sent[0]?.body);
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/u);
    expect(sent[1]?.key).toBe(sent[0]?.key);
    expect(sent[2]?.key).not.toBe(sent[0]?.key);
  });
});
