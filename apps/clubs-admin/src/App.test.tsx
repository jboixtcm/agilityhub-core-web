import {
  currentMockScenario,
  mockScenario,
  resetOnboardingMockState,
} from "@agilityhub/api-client/mocks";
import brandingCanicFixture from "@agilityhub/api-client/mocks/branding-canic";
import { server } from "@agilityhub/api-client/mocks/server";
import {
  AuthClient,
  IMPERSONATION_STORAGE_KEY,
  MemoryRefreshTokenStore,
  RETURN_PATH_STORAGE_KEY,
  SessionProvider,
} from "@agilityhub/auth";
import { createI18n, LOCALE_STORAGE_KEY } from "@agilityhub/i18n";
import { type Branding, BrandingProvider, requiredModulesForUiItem } from "@agilityhub/ui";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { I18nextProvider } from "react-i18next";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ADMIN_ROUTES, AdminNavigation, App } from "./App";
import { ADMIN_AUTH_OPTIONS } from "./auth-options";

const branding: Branding = {
  ...brandingCanicFixture,
  theme: { ...brandingCanicFixture.theme, mode: "dark" },
};

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});
beforeEach(() => {
  resetOnboardingMockState();
});
afterEach(() => {
  vi.unstubAllEnvs();
  cleanup();
  server.resetHandlers();
  mockScenario("admin");
  resetOnboardingMockState();
});
afterAll(() => {
  server.close();
});

function authClient() {
  return new AuthClient({
    ...ADMIN_AUTH_OPTIONS,
    apiBaseUrl: `${window.location.origin}/api/v1`,
    identityBaseUrl: window.location.origin,
    mockMode: true,
    mockRefreshTokenStore: new MemoryRefreshTokenStore(),
  });
}

async function renderApplication(client: AuthClient, appBranding: Branding = branding) {
  const i18n = await createI18n({
    branding: appBranding,
    browserLanguages: ["ca"],
    initialNamespaces: ["admin-audit", "auth", "shell"],
    storage: undefined,
  });
  render(
    <I18nextProvider i18n={i18n}>
      <BrandingProvider branding={appBranding}>
        <SessionProvider client={client}>
          <App authClient={client} />
        </SessionProvider>
      </BrandingProvider>
    </I18nextProvider>,
  );
}

async function renderNavigation(roles: ("ADMIN" | "INSTRUCTOR" | "MEMBER")[]) {
  const i18n = await createI18n({
    branding,
    browserLanguages: ["ca"],
    initialNamespaces: ["shell"],
    storage: undefined,
  });
  render(
    <I18nextProvider i18n={i18n}>
      <BrandingProvider branding={branding}>
        <AdminNavigation modules={branding.modules} pathname="/tauler" roles={roles} />
      </BrandingProvider>
    </I18nextProvider>,
  );
}

describe("T-02-14 clubs-admin shell", () => {
  it("uses the compact mark with the runtime club name", async () => {
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    window.history.pushState(null, "", "/tauler");
    await renderApplication(client);

    await waitFor(() => {
      expect(document.querySelector(".admin-shell__brand img")).toHaveAttribute(
        "src",
        brandingCanicFixture.theme.markUrl,
      );
    });
    expect(document.querySelector(".admin-shell__brand img")).toHaveAttribute("alt", "");
    expect(screen.getByText(brandingCanicFixture.club.name)).toBeVisible();
  });

  it("T-02-14 recovers a failed public mark on the dog list using a retry and the configured logo", async () => {
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    window.history.pushState(null, "", "/gossos");
    await renderApplication(client, {
      ...branding,
      theme: {
        ...branding.theme,
        markUrl: "/api/v1/public/example/theme/mark",
        logoDarkUrl: "/api/v1/public/example/theme/logo-dark",
      },
    });
    await screen.findByRole("heading", { name: /Gossos/u, level: 1 });
    const image = () => {
      const element = document.querySelector(".admin-shell__brand img");
      if (!(element instanceof HTMLImageElement)) throw new Error("Expected club image");
      return element;
    };
    expect(image()).toHaveAttribute("src", "/api/v1/public/example/theme/mark");
    fireEvent.error(image());
    expect(image()).toHaveAttribute("src", "/api/v1/public/example/theme/mark?imageRetry=1");
    fireEvent.error(image());
    expect(image()).toHaveAttribute("src", "/api/v1/public/example/theme/logo-dark");
    fireEvent.error(image());
    fireEvent.error(image());
    expect(document.querySelector(".admin-shell__brand img")).toBeNull();
    expect(document.querySelector(".admin-shell__mark")).toHaveTextContent("C");
  });

  it("hides the Configuració group from instructors", async () => {
    await renderNavigation(["INSTRUCTOR"]);

    expect(screen.queryByRole("heading", { name: "Configuració" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Paràmetres" })).not.toBeInTheDocument();
  });

  it("T-06-26 shows «Plantilla setmanal» to instructors (read-only D3, S06 §13-10)", async () => {
    await renderNavigation(["INSTRUCTOR"]);

    expect(screen.getByRole("link", { name: "Plantilla setmanal" })).toHaveAttribute(
      "href",
      "/plantilles",
    );
  });

  it("T-06-28 shows «Calendari de classes» to instructors (read-only D4, A22 c)", async () => {
    await renderNavigation(["INSTRUCTOR"]);

    expect(screen.getByRole("link", { name: "Calendari de classes" })).toHaveAttribute(
      "href",
      "/calendari",
    );
  });

  it("shows the fixed sidebar groups to administrators", async () => {
    await renderNavigation(["ADMIN"]);

    expect(screen.getByRole("heading", { name: "Persones" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Camp" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Gestió" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Configuració" })).toBeInTheDocument();
  });

  it("registers every desktop route from the frontend plan", () => {
    expect(ADMIN_ROUTES.map((route) => route.path)).toEqual(
      expect.arrayContaining([
        "/tauler",
        "/preinscripcions/:id",
        "/plantilles",
        "/plantilles/:templateId/dia/:dayOfWeek",
        "/calendari",
        "/calendari/dia/:date",
        "/abonats",
        "/abonats/:id",
        "/gossos",
        "/gossos/:id",
        "/facturacio",
        "/facturacio/remeses",
        "/activitats",
        "/modalitats",
        "/comunicats",
        "/parametres",
        "/agenda",
        "/entrenaments",
        "/alumnes/:id",
        "/seguiment",
        "/pistes",
        "/equip",
        "/recorreguts",
        "/inactivitats",
        "/auditoria",
        "/consola/*",
      ]),
    );
  });

  it("E8-W03 round 2 #1 keeps leave management reachable when INACTIVITY is disabled", async () => {
    const modules = branding.modules.filter((module) => module !== "INACTIVITY");
    expect(requiredModulesForUiItem("routes", "/inactivitats")).toEqual([]);
    expect(requiredModulesForUiItem("menuEntries", "inactivity")).toEqual([]);

    const i18n = await createI18n({
      branding,
      browserLanguages: ["ca"],
      initialNamespaces: ["shell"],
      storage: undefined,
    });
    render(
      <I18nextProvider i18n={i18n}>
        <BrandingProvider branding={{ ...branding, modules }}>
          <AdminNavigation modules={modules} pathname="/inactivitats" roles={["ADMIN"]} />
        </BrandingProvider>
      </I18nextProvider>,
    );
    expect(screen.getByRole("link", { name: "Inactivitats i baixes" })).toHaveAttribute(
      "href",
      "/inactivitats",
    );

    cleanup();
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    window.history.pushState(null, "", "/inactivitats");
    await renderApplication(client, { ...branding, modules });
    expect(await screen.findByRole("heading", { name: "Inactivitats i baixes" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Baixes" })).toBeVisible();
    expect(screen.queryByRole("tab", { name: "Inactivitats" })).not.toBeInTheDocument();
  });
});

describe("E9-W03 R-16-15: D18 and D16 «Geometria» belong to COURSES", () => {
  it("R-16-15 the course routes are registered and gated by COURSES; the menu entry stays lit inside them", async () => {
    expect(ADMIN_ROUTES.map((route) => route.path)).toEqual(
      expect.arrayContaining([
        "/recorreguts",
        "/recorreguts/:id",
        "/recorreguts/:id/col-locacio",
        "/pistes/:id/geometria",
      ]),
    );
    for (const path of [
      "/recorreguts",
      "/recorreguts/:id",
      "/recorreguts/:id/col-locacio",
      "/pistes/:id/geometria",
    ]) {
      expect(requiredModulesForUiItem("routes", path)).toEqual(["COURSES"]);
    }
    const i18n = await createI18n({
      branding,
      browserLanguages: ["ca"],
      initialNamespaces: ["shell"],
      storage: undefined,
    });
    render(
      <I18nextProvider i18n={i18n}>
        <BrandingProvider branding={branding}>
          <AdminNavigation
            modules={branding.modules}
            pathname="/recorreguts/course-1/col-locacio"
            roles={["INSTRUCTOR"]}
          />
        </BrandingProvider>
      </I18nextProvider>,
    );
    expect(screen.getByRole("link", { name: "Recorreguts" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    cleanup();
    const modules = branding.modules.filter((module) => module !== "COURSES");
    render(
      <I18nextProvider i18n={i18n}>
        <BrandingProvider branding={{ ...branding, modules }}>
          <AdminNavigation modules={modules} pathname="/tauler" roles={["ADMIN"]} />
        </BrandingProvider>
      </I18nextProvider>,
    );
    expect(screen.queryByRole("link", { name: "Recorreguts" })).not.toBeInTheDocument();
  });

  it("R-16-15 without COURSES a ring's geometry page shows the module's refusal, never the editor", async () => {
    const modules = branding.modules.filter((module) => module !== "COURSES");
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    window.history.pushState(null, "", "/pistes/ring-muntanya/geometria");
    await renderApplication(client, { ...branding, modules });
    // RequireModule's refusal is what the page shows (not merely the editor not loaded yet).
    expect(await screen.findByRole("heading", { level: 1, name: "No disponible" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: /^Geometria/u })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Recorreguts" })).not.toBeInTheDocument();

    // Control case: with COURSES the same address opens the editor.
    cleanup();
    window.history.pushState(null, "", "/pistes/ring-muntanya/geometria");
    await renderApplication(client, branding);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Geometria · Muntanya" }),
    ).toBeVisible();
    expect(screen.queryByRole("heading", { name: "No disponible" })).not.toBeInTheDocument();
    window.history.pushState(null, "", "/");
  });
});

describe("E8-W01 step 1: D6 «Facturació» is ADMIN only and belongs to BILLING (MATRIU_PERMISOS, R-12-28)", () => {
  async function renderBillingNavigation(
    roles: ("ADMIN" | "INSTRUCTOR")[],
    modules: readonly string[],
    pathname: string,
  ) {
    const i18n = await createI18n({
      branding,
      browserLanguages: ["ca"],
      initialNamespaces: ["shell"],
      storage: undefined,
    });
    render(
      <I18nextProvider i18n={i18n}>
        <BrandingProvider branding={{ ...branding, modules: [...modules] }}>
          <AdminNavigation modules={modules} pathname={pathname} roles={roles} />
        </BrandingProvider>
      </I18nextProvider>,
    );
  }

  it("E8-W01, PAY-02: the billing routes are ADMIN only and need BILLING; an INSTRUCTOR has no «Facturació» entry", async () => {
    expect(
      ADMIN_ROUTES.filter((route) => route.path.startsWith("/facturacio")).map((route) => [
        route.path,
        route.roles,
        requiredModulesForUiItem("routes", route.path),
      ]),
    ).toEqual([
      ["/facturacio", ["ADMIN"], ["BILLING"]],
      ["/facturacio/remeses", ["ADMIN"], ["BILLING"]],
      ["/facturacio/esdeveniments-stripe", ["ADMIN"], ["BILLING"]],
    ]);
    await renderBillingNavigation(["INSTRUCTOR"], branding.modules, "/agenda");
    expect(screen.queryByRole("link", { name: "Facturació" })).toBeNull();
  });

  it("E8-W01: without BILLING the entry is gone; with it, «Facturació» stays lit on the remittances page", async () => {
    await renderBillingNavigation(
      ["ADMIN"],
      branding.modules.filter((module) => module !== "BILLING"),
      "/tauler",
    );
    expect(screen.queryByRole("link", { name: "Facturació" })).toBeNull();
    cleanup();
    await renderBillingNavigation(["ADMIN"], branding.modules, "/facturacio/remeses");
    expect(screen.getByRole("link", { name: "Facturació" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // PAY-02: the failed Stripe events belong to «Facturació» too.
    cleanup();
    await renderBillingNavigation(["ADMIN"], branding.modules, "/facturacio/esdeveniments-stripe");
    expect(screen.getByRole("link", { name: "Facturació" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("E3-W07 step 9 menu counters (S14 R-14-08)", () => {
  function countCounterRequests(): () => number {
    let count = 0;
    server.events.on("request:start", ({ request }) => {
      if (new URL(request.url).pathname.endsWith("/dashboard/counters")) count += 1;
    });
    return () => count;
  }

  afterEach(() => {
    server.events.removeAllListeners();
  });

  it("reads the counters once for an ADMIN, again on focus, and not on every navigation", async () => {
    const counters = countCounterRequests();
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    window.history.pushState(null, "", "/tauler");
    await renderApplication(client);
    await waitFor(() => {
      expect(screen.getByRole("link", { name: /Preinscripcions\s*3/u })).toBeVisible();
    });
    expect(
      screen
        .getByRole("link", { name: /Preinscripcions\s*3/u })
        .querySelector(".ah-sidebar__count"),
    ).not.toBeNull();
    expect(counters()).toBe(1);

    window.history.pushState(null, "", "/abonats");
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.history.pushState(null, "", "/tauler");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await screen.findByRole("heading", { level: 1 });
    expect(counters()).toBe(1);

    fireEvent.focus(window);
    await waitFor(() => {
      expect(counters()).toBe(2);
    });
  });

  it("never asks an INSTRUCTOR for the counters (ADMIN only, no 403)", async () => {
    mockScenario("instructor");
    const counters = countCounterRequests();
    const client = authClient();
    await client.login("pere.vidal@example.test", "secret-password");
    window.history.pushState(null, "", "/calendari");
    await renderApplication(client);
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Calendari de classes" })).toBeVisible();
    });
    fireEvent.focus(window);
    expect(counters()).toBe(0);
  });
});

describe("T-01-18 clubs-admin access", () => {
  it("offers magic-link and password entry with the shared auth components", async () => {
    window.history.pushState(null, "", "/entrar");
    await renderApplication(authClient());

    expect(screen.getByRole("heading", { name: "Accés al backoffice" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Envia'm l'enllaç" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Tinc contrasenya" })).toBeVisible();
    fireEvent.change(screen.getByLabelText("Correu electrònic"), {
      target: { value: "aina.serra@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Envia'm l'enllaç" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Si el correu és al club, hi rebràs l'enllaç",
    );
    fireEvent.click(screen.getByRole("button", { name: "Tinc contrasenya" }));
    expect(screen.getByLabelText("Contrasenya")).toBeVisible();
  });
});

describe("T-01-20 clubs-admin handoff", () => {
  it("exchanges the one-time handoff code on the landing route", async () => {
    window.history.pushState(null, "", "/entrar?handoff=mock-handoff-code");
    const client = authClient();
    const exchange = vi
      .spyOn(client, "exchangeHandoff")
      .mockImplementation(() => new Promise<never>(() => undefined));
    await renderApplication(client);

    expect(screen.getByRole("status")).toHaveTextContent("Obrint el backoffice…");
    await waitFor(() => {
      expect(exchange).toHaveBeenCalledWith("mock-handoff-code");
    });
  });
});

/** `window.location.assign` (a full page load, which jsdom cannot do) recorded; the rest real. */
function stubFullLoads() {
  const real = window.location;
  const assign = vi.fn();
  vi.stubGlobal("location", {
    assign,
    get hash() {
      return real.hash;
    },
    get host() {
      return real.host;
    },
    get href() {
      return real.href;
    },
    get origin() {
      return real.origin;
    },
    get pathname() {
      return real.pathname;
    },
    get search() {
      return real.search;
    },
  });
  return assign;
}

describe("E11-W06 W4 (AGENTS rule 3, S01 R-01-06): the back office's user menu", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.pushState(null, "", "/");
  });

  async function openShell() {
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    window.history.pushState(null, "", "/tauler");
    const assign = stubFullLoads();
    await renderApplication(client);
    return { client, assign, toggle: await screen.findByRole("button", { name: "Menú d’usuari" }) };
  }

  it("Josep feedback: a remembered administrator can select instructor without logging out", async () => {
    const { client, assign, toggle } = await openShell();
    const update = vi.spyOn(client, "updateProfile").mockResolvedValue();
    const handoff = vi
      .spyOn(client, "createHandoff")
      .mockResolvedValue({ url: "https://app.example.test/entrar?handoff=test", code: "test" });
    const logout = vi.spyOn(client, "logout");
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("menuitem", { name: "Canviar de perfil" }));
    const choices = within(screen.getByRole("group", { name: "Canviar de perfil" }));
    expect(choices.queryByRole("button", { name: /alumn/u })).toBeNull();
    fireEvent.click(choices.getByRole("button", { name: "Com a instructora" }));
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("https://app.example.test/entrar?handoff=test");
    });
    expect(update).toHaveBeenCalledWith("INSTRUCTOR", true);
    expect(handoff).toHaveBeenCalledWith("clubs-app");
    expect(logout).not.toHaveBeenCalled();
  });

  it("Josep feedback: a failed profile handoff stays in the menu and can be retried", async () => {
    const { client, assign, toggle } = await openShell();
    vi.spyOn(client, "updateProfile").mockResolvedValue();
    vi.spyOn(client, "createHandoff").mockRejectedValue(new Error("offline"));
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("menuitem", { name: "Canviar de perfil" }));
    fireEvent.click(screen.getByRole("button", { name: "Com a instructora" }));
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(screen.getByRole("button", { name: "Com a instructora" })).toBeEnabled();
    expect(assign).not.toHaveBeenCalled();
  });

  it("R-01-06 user menu → «Tanca la sessió» revokes (POST /oauth2/revoke) and lands on /entrar", async () => {
    const revokes: string[] = [];
    server.use(
      http.post("*/oauth2/revoke", ({ request }) => {
        revokes.push(request.headers.get("Authorization") ?? "");
        return new HttpResponse(null, { status: 200 });
      }),
    );
    const { assign, toggle } = await openShell();
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    const menu = screen.getByRole("menu", { name: "Menú d’usuari" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Aina Serra")).toBeVisible();
    expect(screen.getByText("aina.serra@example.test")).toBeVisible();
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Tanca la sessió" }));

    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/entrar");
    });
    expect(revokes).toEqual([expect.stringMatching(/^Bearer /u)]);
    expect(localStorage.getItem(RETURN_PATH_STORAGE_KEY)).toBeNull();
  });

  it("the menu's a11y: role=menu, focus moves in and stays, Escape closes and focus returns to the button; the language selector lives in it", async () => {
    const { toggle } = await openShell();
    // One language selector, in the menu (no second one in the header).
    expect(screen.queryByRole("combobox", { name: "Idioma" })).toBeNull();

    fireEvent.click(toggle);
    const language = screen.getByRole("combobox", { name: "Idioma" });
    const logout = screen.getByRole("menuitem", { name: "Tanca la sessió" });
    expect(language).toHaveFocus();
    // Focus is trapped: Tab from the last control wraps to the first, Shift+Tab the other way.
    logout.focus();
    fireEvent.keyDown(logout, { key: "Tab" });
    expect(language).toHaveFocus();
    fireEvent.keyDown(language, { key: "Tab", shiftKey: true });
    expect(logout).toHaveFocus();

    fireEvent.keyDown(logout, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
});

describe("E11-W06 W5 and W6 (CONVENCIONS_I18N §1, AGENTS rule 6): the account's language", () => {
  afterEach(() => {
    localStorage.clear();
    window.history.pushState(null, "", "/");
  });

  /** The back office opened on another computer: the cookie restores the session. */
  function adminWithLocale(locale: string) {
    const admin = currentMockScenario().me;
    server.use(
      http.get("*/api/v1/me", () =>
        HttpResponse.json({ ...admin, account: { ...admin.account, locale } }),
      ),
    );
    window.history.pushState(null, "", "/tauler");
    return authClient();
  }

  it("INC-96: support language is temporary and the disabled selector leaves focus on the available action", async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "ca");
    const admin = currentMockScenario().me;
    server.use(
      http.get("*/api/v1/me", () =>
        HttpResponse.json({
          ...admin,
          account: { ...admin.account, locale: "es" },
          support: { actorName: "Fictional support", expiresAt: "2099-01-01T00:00:00Z" },
        }),
      ),
    );
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    const updateLocale = vi.spyOn(client, "updateLocale");
    window.history.pushState(null, "", "/tauler");
    await renderApplication(client);
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("es");
    });
    const toggle = document.querySelector(".admin-user-menu > button");
    if (!(toggle instanceof HTMLButtonElement)) throw new Error("Missing user menu");
    fireEvent.click(toggle);
    const selector = screen.getByRole("combobox", { name: "Idioma" });
    expect(selector).toBeDisabled();
    expect(selector).toHaveValue("es");
    expect(screen.getByRole("menuitem")).toHaveFocus();
    fireEvent.change(selector, { target: { value: "ca" } });
    expect(updateLocale).not.toHaveBeenCalled();
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("ca");
    expect(document.documentElement.lang).toBe("es");
    cleanup();
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("ca");
    });
  });

  it("CONVENCIONS_I18N §1: me.account.locale = es, stored ca → renders in es", async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "ca");
    await renderApplication(adminWithLocale("es"));

    expect(await screen.findByRole("heading", { name: "Configuración" })).toBeVisible();
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("es");
  });

  it("CONVENCIONS_I18N §1: a locale the club does not enable is ignored", async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "ca");
    await renderApplication(adminWithLocale("en"));

    expect(await screen.findByRole("heading", { name: "Configuració" })).toBeVisible();
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("ca");
  });

  it("E11-W06 W6: changeLanguage('es') sets document.documentElement.lang", async () => {
    document.documentElement.lang = "";
    const i18n = await createI18n({
      branding,
      browserLanguages: ["ca"],
      initialNamespaces: ["shell"],
      storage: undefined,
    });
    expect(document.documentElement.lang).toBe("ca");
    await i18n.changeLanguage("es");
    expect(document.documentElement.lang).toBe("es");
  });
});

describe("E11-W06 W1 (S11 R-11-11): N-01's D2 link survives the back office's sign-in", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    window.history.pushState(null, "", "/");
  });

  const stubPageLoads = stubFullLoads;

  async function visitSignedOut(path: string): Promise<string> {
    server.use(
      http.post("*/oauth2/token", async ({ request }) => {
        const grant = new URLSearchParams(await request.clone().text()).get("grant_type");
        return grant === "refresh_token"
          ? HttpResponse.json(
              { code: "REFRESH_EXPIRED", details: {}, message: "No session", traceId: "t" },
              { status: 400 },
            )
          : undefined;
      }),
    );
    window.history.pushState(null, "", path);
    const assign = stubPageLoads();
    await renderApplication(authClient());
    await waitFor(() => {
      expect(assign).toHaveBeenCalled();
    });
    cleanup();
    vi.unstubAllGlobals();
    return String(assign.mock.calls[0]?.[0]);
  }

  it("anonymous on /preinscripcions/s1 → password login → /preinscripcions/s1", async () => {
    const access = await visitSignedOut("/preinscripcions/s1");
    expect(access).toBe("/entrar?next=%2Fpreinscripcions%2Fs1");

    window.history.pushState(null, "", access);
    const assign = stubPageLoads();
    await renderApplication(authClient());
    fireEvent.change(screen.getByLabelText("Correu electrònic"), {
      target: { value: "aina.serra@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tinc contrasenya" }));
    fireEvent.change(screen.getByLabelText("Contrasenya"), {
      target: { value: "secret-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "ENTRA" }));
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/preinscripcions/s1");
    });
    expect(localStorage.getItem(RETURN_PATH_STORAGE_KEY)).toBeNull();
  });

  it("the magic link's 03b handoff to the back office opens the kept path, once", async () => {
    expect(await visitSignedOut("/preinscripcions/s1")).toBe(
      "/entrar?next=%2Fpreinscripcions%2Fs1",
    );

    window.history.pushState(null, "", "/entrar?handoff=mock-handoff-code");
    const assign = stubPageLoads();
    await renderApplication(authClient());
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/preinscripcions/s1");
    });
    expect(localStorage.getItem(RETURN_PATH_STORAGE_KEY)).toBeNull();
  });
});

describe("E11-W08 step 2 (S01 R-01-02, S17 §2 «Entrada», ruling E157): the console signs in on the product host", () => {
  const REFUSAL = "Aquest accés és només per a l'equip de plataforma.";

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    window.history.pushState(null, "", "/");
  });

  /** The token requests the page sent, as `grant_type → client_id`. */
  function recordTokenRequests() {
    const grants: { clientId: null | string; grant: null | string }[] = [];
    server.events.on("request:start", ({ request }) => {
      if (new URL(request.url).pathname !== "/oauth2/token") return;
      void request
        .clone()
        .text()
        .then((body) => {
          const form = new URLSearchParams(body);
          grants.push({ clientId: form.get("client_id"), grant: form.get("grant_type") });
        });
    });
    return grants;
  }

  function signInWithPassword(email: string) {
    fireEvent.change(screen.getByLabelText("Correu electrònic"), { target: { value: email } });
    fireEvent.click(screen.getByRole("button", { name: "Tinc contrasenya" }));
    fireEvent.change(screen.getByLabelText("Contrasenya"), {
      target: { value: "secret-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "ENTRA" }));
  }

  it("an AGILITYHUB_ADMIN signs in with client_id clubs-admin and lands on /consola/clubs", async () => {
    mockScenario("platform");
    const grants = recordTokenRequests();
    window.history.pushState(null, "", "/entrar");
    const assign = stubFullLoads();
    await renderApplication(authClient(), currentMockScenario().branding);
    signInWithPassword("pol.ferrer@example.test");
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/consola/clubs");
    });
    expect(grants).toContainEqual({ clientId: "clubs-admin", grant: "password" });
    server.events.removeAllListeners();
  });

  it("403 PLATFORM_ONLY: an account without the platform role is told the console is the AgilityHub team's", async () => {
    mockScenario("platformRefused");
    window.history.pushState(null, "", "/entrar");
    const assign = stubFullLoads();
    await renderApplication(authClient(), currentMockScenario().branding);
    signInWithPassword("aina.serra@example.test");
    expect(await screen.findByRole("alert")).toHaveTextContent(REFUSAL);
    expect(assign).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "ENTRA" })).toBeEnabled();
  });

  it("the magic link /activacio?t= on the product host opens the console, and the token leaves the address", async () => {
    mockScenario("platform");
    const grants = recordTokenRequests();
    window.history.pushState(null, "", "/activacio?t=mock-magic-token");
    const assign = stubFullLoads();
    await renderApplication(authClient(), currentMockScenario().branding);
    fireEvent.click(await screen.findByRole("button", { name: "ENTRA" }));
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/consola/clubs");
    });
    expect(grants).toContainEqual({
      clientId: "clubs-admin",
      grant: "urn:agilityhub:grant:magic-link",
    });
    expect(window.location.search).toBe("");
    server.events.removeAllListeners();
  });

  it("AUTH-06 (decision of 13 Nov 2026): the magic link leaves the address at once and is redeemed only when «Entra» is pressed", async () => {
    mockScenario("platform");
    const grants = recordTokenRequests();
    window.history.pushState(null, "", "/activacio?t=mock-magic-token");
    const assign = stubFullLoads();
    await renderApplication(authClient(), currentMockScenario().branding);

    const enter = await screen.findByRole("button", { name: "ENTRA" });
    expect(
      screen.getByText("Prem el botó per iniciar la sessió en aquest dispositiu."),
    ).toBeVisible();
    expect(window.location.search).toBe("");
    // The page has loaded and settled: nothing has been redeemed.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(grants).not.toContainEqual({
      clientId: "clubs-admin",
      grant: "urn:agilityhub:grant:magic-link",
    });
    expect(assign).not.toHaveBeenCalled();

    fireEvent.click(enter);
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/consola/clubs");
    });
    expect(
      grants.filter((grant) => grant.grant === "urn:agilityhub:grant:magic-link"),
    ).toHaveLength(1);
    server.events.removeAllListeners();
  });

  it("the magic link of an account without the platform role says so (403 PLATFORM_ONLY)", async () => {
    mockScenario("platformRefused");
    window.history.pushState(null, "", "/activacio?t=mock-magic-token");
    const assign = stubFullLoads();
    await renderApplication(authClient(), currentMockScenario().branding);
    fireEvent.click(await screen.findByRole("button", { name: "ENTRA" }));
    expect(await screen.findByText(REFUSAL)).toBeVisible();
    expect(assign).not.toHaveBeenCalled();
  });

  it("an invalid or used magic link says so and leads back to /entrar", async () => {
    mockScenario("platform");
    window.history.pushState(null, "", "/activacio?t=invalid");
    await renderApplication(authClient(), currentMockScenario().branding);
    fireEvent.click(await screen.findByRole("button", { name: "ENTRA" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Aquest enllaç ja no és vàlid" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Envia-me'n un de nou" })).toHaveAttribute(
      "href",
      "/entrar",
    );
  });
});

describe("E4-W18 step 2 (review #3): the back office's handoff is the caller's own session", () => {
  const RETRY_MESSAGE =
    "El servei no està disponible ara mateix. Pot estar en manteniment. Torna-ho a provar d’aquí a uns minuts.";
  const REFUSED_MESSAGE = "Aquest accés al backoffice no és vàlid o ha caducat.";
  const HANDOFF_GRANT = "urn:agilityhub:grant:handoff";

  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
    window.history.pushState(null, "", "/");
  });

  /** `window.location.assign` (a full page load, which jsdom cannot do) recorded; the rest real. */
  function stubPageLoads() {
    const real = window.location;
    const assign = vi.fn();
    vi.stubGlobal("location", {
      assign,
      get hash() {
        return real.hash;
      },
      get host() {
        return real.host;
      },
      get href() {
        return real.href;
      },
      get origin() {
        return real.origin;
      },
      get pathname() {
        return real.pathname;
      },
      get search() {
        return real.search;
      },
    });
    return assign;
  }

  /** Waits until the page offers its retry, waking the client's backoff with `online`. */
  async function retryButton() {
    return waitFor(
      () => {
        const button = screen.queryByRole("button", { name: "Torna-ho a provar" });
        if (button === null) {
          window.dispatchEvent(new Event("online"));
          throw new Error("still retrying");
        }
        return button;
      },
      { timeout: 3000 },
    );
  }

  /** Nothing the tab keeps in its session storage carries the handoff's tokens. */
  function sessionStorageValues(): string[] {
    return Array.from({ length: sessionStorage.length }, (_, index) => {
      const key = sessionStorage.key(index) ?? "";
      return `${key}=${sessionStorage.getItem(key) ?? ""}`;
    });
  }

  function unavailable() {
    return HttpResponse.json(
      { code: "INTERNAL_ERROR", details: {}, message: "Unavailable", traceId: "t" },
      { status: 503 },
    );
  }

  it("a transient /me failure shows a retry, never «no és vàlid o ha caducat»: the code leaves the address, no token lands in session storage, and the retry opens /tauler", async () => {
    let down = true;
    server.use(http.get("*/api/v1/me", () => (down ? unavailable() : undefined)));
    window.history.pushState(null, "", "/entrar?handoff=mock-handoff-code");
    const assign = stubPageLoads();
    const client = authClient();
    await renderApplication(client);

    expect(screen.getByRole("status")).toHaveTextContent("Obrint el backoffice…");
    expect(window.location.search).toBe("");
    const retry = await retryButton();
    expect(screen.getByRole("alert")).toHaveTextContent(RETRY_MESSAGE);
    expect(screen.queryByText(REFUSED_MESSAGE)).toBeNull();
    expect(assign).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(IMPERSONATION_STORAGE_KEY)).toBeNull();
    expect(sessionStorageValues().filter((entry) => entry.includes("mock-access-token"))).toEqual(
      [],
    );
    expect(client.hasPendingHandoff()).toBe(true);

    down = false;
    fireEvent.click(retry);
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/tauler");
    });
    expect(client.getMe()?.impersonation).toBeUndefined();
    expect(client.getMe()?.account.email).toBe("aina.serra@example.test");
    expect(client.isImpersonated()).toBe(false);
    expect(sessionStorage.getItem(IMPERSONATION_STORAGE_KEY)).toBeNull();
  });

  it.each([
    { answer: unavailable, name: "a 5xx" },
    { answer: () => HttpResponse.error(), name: "no answer (offline)" },
  ])(
    "$name from /oauth2/token shows a retry that sends the same code again and opens /tauler",
    async ({ answer }) => {
      const grants: string[] = [];
      let down = true;
      server.use(
        http.post("*/oauth2/token", async ({ request }) => {
          const grant = new URLSearchParams(await request.clone().text()).get("grant_type") ?? "";
          grants.push(grant);
          // This tab has no back-office session of its own (no refresh cookie on this host): the
          // usual restore that follows a failed handoff (A1) finds nothing, so the retry stays.
          if (grant === "refresh_token") {
            return HttpResponse.json(
              { code: "REFRESH_EXPIRED", details: {}, message: "No session", traceId: "t" },
              { status: 400 },
            );
          }
          return grant === HANDOFF_GRANT && down ? answer() : undefined;
        }),
      );
      window.history.pushState(null, "", "/entrar?handoff=mock-handoff-code");
      const assign = stubPageLoads();
      await renderApplication(authClient());

      expect(await screen.findByRole("alert")).toHaveTextContent(RETRY_MESSAGE);
      expect(screen.queryByText(REFUSED_MESSAGE)).toBeNull();
      expect(window.location.search).toBe("");
      expect(sessionStorage.getItem(IMPERSONATION_STORAGE_KEY)).toBeNull();

      down = false;
      fireEvent.click(screen.getByRole("button", { name: "Torna-ho a provar" }));
      await waitFor(() => {
        expect(assign).toHaveBeenCalledWith("/tauler");
      });
      expect(grants.filter((grant) => grant === HANDOFF_GRANT)).toHaveLength(2);
    },
  );

  it("round 2 #2 (review #2): three transient /me failures, then the background recovery signs in before the retry card listens — the tab enters /tauler without a click and the card goes", async () => {
    let failures = 3;
    server.use(
      http.get("*/api/v1/me", () => {
        if (failures === 0) return undefined;
        failures -= 1;
        return unavailable();
      }),
    );
    window.history.pushState(null, "", "/entrar?handoff=mock-handoff-code");
    const assign = stubPageLoads();
    const client = authClient();
    const recovered = new Promise<void>((resolve) => {
      client.addEventListener("signedIn", () => {
        resolve();
      });
    });
    // The page hears of the failed code only after the session's own recovery has signed in, so
    // its `signedIn` listener is attached after the event.
    const exchange = client.exchangeHandoff.bind(client);
    vi.spyOn(client, "exchangeHandoff").mockImplementation(async (code) => {
      try {
        return await exchange(code);
      } catch (error) {
        await recovered;
        throw error;
      }
    });
    await renderApplication(client);

    await waitFor(
      () => {
        window.dispatchEvent(new Event("online"));
        expect(assign).toHaveBeenCalledWith("/tauler");
      },
      { timeout: 3000 },
    );
    expect(client.getMe()?.account.email).toBe("aina.serra@example.test");
    expect(screen.queryByRole("button", { name: "Torna-ho a provar" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Obrint el backoffice…");
  });

  it("a refused code (400 HANDOFF_INVALID) still says «no és vàlid o ha caducat», with no retry", async () => {
    window.history.pushState(null, "", "/entrar?handoff=invalid");
    const assign = stubPageLoads();
    await renderApplication(authClient());

    expect(await screen.findByText(REFUSED_MESSAGE)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Torna-ho a provar" })).toBeNull();
    expect(window.location.search).toBe("");
    expect(assign).not.toHaveBeenCalled();
  });

  it("FE-03 (decision of 13 Nov 2026): a code the api refuses because this device holds another account's session (409 HANDOFF_SESSION_CONFLICT) keeps that session, says why and «CONTINUAR» opens it", async () => {
    server.use(
      http.post("*/oauth2/token", async ({ request }) => {
        const grant = new URLSearchParams(await request.clone().text()).get("grant_type");
        return grant === HANDOFF_GRANT
          ? HttpResponse.json(
              {
                code: "HANDOFF_SESSION_CONFLICT",
                details: {},
                message: "Another account holds this host's session",
                traceId: "t",
              },
              { status: 409 },
            )
          : undefined;
      }),
    );
    window.history.pushState(null, "", "/entrar?handoff=mock-other-account-code");
    const assign = stubPageLoads();
    const client = authClient();
    await renderApplication(client);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Aquest enllaç obre un altre compte i en aquest dispositiu ja tens una sessió iniciada, que mantenim. Si vols entrar amb un altre compte, tanca primer la sessió.",
    );
    expect(screen.queryByText(REFUSED_MESSAGE)).toBeNull();
    expect(screen.queryByRole("button", { name: "Torna-ho a provar" })).toBeNull();
    expect(window.location.search).toBe("");
    expect(assign).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "CONTINUAR" }));
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/tauler");
    });
    expect(client.getMe()?.account.email).toBe("aina.serra@example.test");
    expect(client.isImpersonated()).toBe(false);
  });
});

describe("T-01-26 clubs-admin onboarding", () => {
  it("shows profile completion as a non-dismissible backoffice modal", async () => {
    mockScenario("onboardingAdmin");
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    window.history.pushState(null, "", "/tauler");
    await renderApplication(client);

    const dialog = await screen.findByRole("dialog", { name: "Completa el teu perfil" });
    expect(dialog).toBeVisible();
    expect(screen.getByRole("heading", { name: "Configuració" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Tanca" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ho faré més tard" })).toBeVisible();
  });

  it("removes the postpone action when the policy limit is exhausted", async () => {
    mockScenario("policyReconsent");
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    await client.postponeOnboarding();
    await client.postponeOnboarding();
    await client.postponeOnboarding();
    window.history.pushState(null, "", "/tauler");
    await renderApplication(client);

    expect(
      await screen.findByRole("dialog", {
        name: "Hem actualitzat la política de privacitat",
      }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Més tard" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tanca" })).not.toBeInTheDocument();
  });
});

describe("E10-W01 step 1 · D19 access (S17 §2 row «Entrada», AGILITYHUB_ADMIN only)", () => {
  async function renderPlatform(path: string) {
    mockScenario("platform");
    const client = authClient();
    await client.login("pol.ferrer@example.test", "secret-password");
    window.history.pushState(null, "", path);
    await renderApplication(client, currentMockScenario().branding);
  }

  it("a club ADMIN without the platform role gets the console's refusal and no «Consola» entry", async () => {
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    window.history.pushState(null, "", "/consola/clubs");
    await renderApplication(client);
    expect(
      await screen.findByText("Aquest accés és només per a l'equip de plataforma."),
    ).toBeVisible();
    expect(screen.queryByRole("link", { name: "Consola" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Plataforma" })).toBeNull();
  });

  it("a platform account without a club opens D19 from «Plataforma › Consola», lit on every console page", async () => {
    await renderPlatform("/consola/clubs/nou");
    const entry = await screen.findByRole("link", { name: "Consola" });
    expect(entry).toHaveAttribute("href", "/consola/clubs");
    expect(entry).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("heading", { name: "Plataforma" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { level: 1, name: "Nou club" })).toBeVisible();
    // No club role: no club entries and no club exports.
    expect(screen.queryByRole("link", { name: "Tauler" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Exportacions" })).toBeNull();
  });

  it.each(["/tauler", "/no-existeix", "/abonats"])(
    "R-01-07 (E11-W02 round 2, INC-41): an INSTRUCTOR without ADMIN who opens %s lands on D12, its week, never on an empty page; the address says /agenda",
    async (path) => {
      mockScenario("instructor");
      const client = authClient();
      await client.login("marc@example.test", "secret-password");
      window.history.pushState(null, "", path);
      const entries = window.history.length;
      await renderApplication(client);
      expect(
        await screen.findByRole(
          "heading",
          { level: 1, name: "Agenda de la setmana" },
          { timeout: 5_000 },
        ),
      ).toBeVisible();
      await waitFor(() => {
        expect(window.location.pathname).toBe("/agenda");
      });
      // Replaced, not pushed: [Enrere] never returns to a page the account cannot open.
      expect(window.history.length).toBe(entries);
    },
  );

  it("AUTHZ-02: an INSTRUCTOR without ADMIN who opens a member's record lands on D12 and never reads /members", async () => {
    const memberReads: string[] = [];
    server.events.on("request:start", ({ request }) => {
      const { pathname } = new URL(request.url);
      if (pathname.startsWith("/api/v1/members")) memberReads.push(pathname);
    });
    try {
      mockScenario("instructor");
      const client = authClient();
      await client.login("marc@example.test", "secret-password");
      // An old link to an ex-member's record: the api answers 404 to an instructor (R-03-31).
      window.history.pushState(null, "", "/abonats/member-laura");
      await renderApplication(client);
      expect(
        await screen.findByRole(
          "heading",
          { level: 1, name: "Agenda de la setmana" },
          { timeout: 5_000 },
        ),
      ).toBeVisible();
      await waitFor(() => {
        expect(window.location.pathname).toBe("/agenda");
      });
      expect(screen.queryByRole("link", { name: "Abonats" })).toBeNull();
      expect(memberReads).toEqual([]);
    } finally {
      server.events.removeAllListeners();
    }
  });

  it("an unknown path lands a platform-only account on the console list, never on D1", async () => {
    await renderPlatform("/");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Consola de clubs" }),
    ).toBeVisible();
    expect(screen.queryByText("Aquest accés és només per a l'equip de plataforma.")).toBeNull();
  });

  it("E10-W01 round 2 #6: an unknown path is replaced by /consola/clubs for a platform-only account", async () => {
    await renderPlatform("/no-existeix");
    const entries = window.history.length;
    expect(
      await screen.findByRole("heading", { level: 1, name: "Consola de clubs" }),
    ).toBeVisible();
    await waitFor(() => {
      expect(window.location.pathname).toBe("/consola/clubs");
    });
    // Replaced, not pushed: [Enrere] never returns to the unknown path.
    expect(window.history.length).toBe(entries);
    expect(await screen.findByRole("link", { name: "Consola" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("an impersonation never carries the actor's platform role into the console (R-01-16)", async () => {
    mockScenario("impersonated");
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    window.history.pushState(null, "", "/consola/clubs");
    await renderApplication(client);
    await waitFor(() => {
      expect(screen.queryByRole("heading", { level: 1, name: "Consola de clubs" })).toBeNull();
    });
    expect(screen.queryByRole("link", { name: "Consola" })).toBeNull();
  });
});

it.each(["/login", "/entrar"])(
  "Internal access %s: the club back office opens its own password form without email actions",
  async (path) => {
    vi.stubEnv("VITE_EMAIL_LOGIN_ENABLED", "false");
    window.history.pushState(null, "", path);
    await renderApplication(authClient());
    expect(screen.getByLabelText("Contrasenya")).toBeVisible();
    expect(screen.getByRole("button", { name: "ENTRA" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Tinc contrasenya" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Envia'm l'enllaç" })).toBeNull();
    expect(document.querySelector(".access-brand img")).toHaveAttribute("alt", branding.club.name);
    expect(document.body.textContent).not.toMatch(/AgilityHub/u);
    expect(window.location.pathname).toBe(path);
  },
);

describe("T-05 feedback 3: desktop sidebar", () => {
  it("remembers collapse across page changes and can expand again", async () => {
    localStorage.removeItem("admin-sidebar-collapsed");
    const client = authClient();
    await client.login("aina.serra@example.test", "secret-password");
    window.history.pushState(null, "", "/tauler");
    await renderApplication(client);
    fireEvent.click(await screen.findByRole("button", { name: "Plega el menú" }));
    expect(screen.getByRole("button", { name: "Desplega el menú" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(localStorage.getItem("admin-sidebar-collapsed")).toBe("true");
    const navigation = screen.getByRole("navigation", { name: "Navegació d’administració" });
    const links = within(navigation).getAllByRole("link");
    const icons = links.map((link) => link.querySelector("use")?.getAttribute("href"));
    expect(new Set(icons).size).toBe(links.length);
    expect(within(navigation).getByRole("link", { name: "Abonats" })).toHaveAttribute(
      "title",
      "Abonats",
    );
    window.history.pushState(null, "", "/abonats");
    fireEvent(window, new PopStateEvent("popstate"));
    expect(screen.getByRole("button", { name: "Desplega el menú" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    fireEvent.click(screen.getByRole("button", { name: "Desplega el menú" }));
    expect(localStorage.getItem("admin-sidebar-collapsed")).toBe("false");
    localStorage.removeItem("admin-sidebar-collapsed");
  });
});

describe("AUTH-01 (S01 R-01-18, decision of 13 Nov 2026): the back office asks «Confirma que ets tu»", () => {
  afterEach(() => {
    window.history.pushState(null, "", "/");
  });

  it("answers the api's request for a recent sign-in with the password dialog, which signs the admin in again", async () => {
    window.history.pushState(null, "", "/tauler");
    const client = authClient();
    await renderApplication(client);
    await waitFor(() => {
      expect(client.getMe()).not.toBeNull();
    });
    let confirmed: Promise<boolean> | undefined;
    act(() => {
      confirmed = client.requestRecentLogin();
    });
    const dialog = await screen.findByRole("dialog", { name: "Confirma que ets tu" });
    fireEvent.change(within(dialog).getByLabelText("Contrasenya"), {
      target: { value: "secret-password" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Continua" }));
    await expect(confirmed).resolves.toBe(true);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Confirma que ets tu" })).toBeNull();
    });
  });
});
