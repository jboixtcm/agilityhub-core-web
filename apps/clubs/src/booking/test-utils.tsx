import { createApiClient } from "@agilityhub/api-client";
import {
  mockScenario,
  resetActivityState,
  resetBookingMockState,
  resetCourseMockState,
  type MockScenario,
} from "@agilityhub/api-client/mocks";
import brandingCanicFixture from "@agilityhub/api-client/mocks/branding-canic";
import { server } from "@agilityhub/api-client/mocks/server";
import { AuthClient, MemoryRefreshTokenStore, SessionProvider } from "@agilityhub/auth";
import { createClubsI18n } from "@agilityhub/i18n/clubs";
import { type Branding, BrandingProvider } from "@agilityhub/ui";
import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";

import { App } from "../App";

/**
 * The club-local instant the S08 mock world is drawn at (`BOOKING_MOCK_NOW`, Sunday 2-08 at 20:30,
 * after the club's week opened at 20:00: E5-W05 step 7).
 */
export const BOOKING_NOW = new Date("2026-08-02T20:30:00+02:00");

export const canic: Branding = {
  ...brandingCanicFixture,
  locales: ["ca", "es", "en"],
  theme: { ...brandingCanicFixture.theme, mode: "dark" },
};

export const availableClassSelector =
  '.class-row:not([data-bookable-state="RESERVED"]):not([data-bookable-state="PAYMENT_PENDING"]):not([data-bookable-state="WAITLISTED"])';

export const without = (module: string) => canic.modules.filter((item) => item !== module);

const pendingRequests = new Set<Promise<Response>>();

async function settleBookingRequests(): Promise<void> {
  const nextTick = () =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  // Unmount schedules the hold release on the next tick. Keep its handlers and fixture alive
  // until the captured transport settles, including releases delayed before reaching MSW.
  await nextTick();
  while (pendingRequests.size > 0) {
    await Promise.allSettled([...pendingRequests]);
    await nextTick();
  }
}

/** Test hooks of the booking suites: MSW, the pinned clock and a fresh booking world per case. */
export function setupBookingWorld(): void {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: "error" });
  });
  beforeEach(() => {
    vi.useFakeTimers({ now: BOOKING_NOW, shouldAdvanceTime: true, toFake: ["Date"] });
    // S16 (E9-W04): the course world's dates are relative to its day, drawn at this clock.
    resetCourseMockState();
    resetBookingMockState();
    resetActivityState();
    mockScenario("member");
    window.history.replaceState(null, "", "/");
  });
  afterEach(async () => {
    cleanup();
    await settleBookingRequests();
    server.resetHandlers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetBookingMockState();
    resetActivityState();
    mockScenario("member");
  });
  afterAll(() => {
    server.close();
  });
}

export function apiClient(locale = "ca") {
  const fetch = globalThis.fetch;
  return createApiClient({
    baseUrl: `${window.location.origin}/api/v1`,
    fetch: (input, init) => {
      const request = fetch(input, init);
      pendingRequests.add(request);
      const settled = () => {
        pendingRequests.delete(request);
      };
      void request.then(settled, settled);
      return request;
    },
    getLocale: () => locale,
  });
}

async function signedIn(): Promise<AuthClient> {
  const client = new AuthClient({
    apiBaseUrl: `${window.location.origin}/api/v1`,
    clientId: "clubs-app",
    identityBaseUrl: window.location.origin,
    mockMode: true,
    mockRefreshTokenStore: new MemoryRefreshTokenStore(),
  });
  await client.login("laura@example.test", "secret-password");
  return client;
}

interface RenderOptions {
  branding?: Branding;
  locale?: "ca" | "en" | "es";
  scenario?: MockScenario;
}

async function providers(
  node: (auth: AuthClient) => ReactNode,
  { branding = canic, locale = "ca", scenario }: RenderOptions,
) {
  if (scenario !== undefined) mockScenario(scenario);
  const i18n = await createClubsI18n({
    branding,
    browserLanguages: [locale],
    initialNamespaces: [
      "activities",
      "auth",
      "booking",
      "common",
      "enums",
      "errors",
      "home",
      "shell",
    ],
    storage: undefined,
  });
  const auth = await signedIn();
  return render(
    <I18nextProvider i18n={i18n}>
      <BrandingProvider branding={branding}>
        <SessionProvider client={auth}>{node(auth)}</SessionProvider>
      </BrandingProvider>
    </I18nextProvider>,
  );
}

/** A booking page alone, with the i18n, branding and session it reads. */
export async function renderPage(node: ReactNode, options: RenderOptions = {}) {
  return providers(() => node, options);
}

/**
 * The whole app at `path`: the flow moves between 04, 06/29, 07 and 03 through the history
 * entry (`navigateInApp`), as in the browser.
 */
export async function renderApp(path: string, options: RenderOptions = {}) {
  window.history.replaceState(null, "", path);
  const locale = options.locale ?? "ca";
  // E7-W02: the anonymous pages (the unsubscribe link) use the public client, created here after
  // MSW listens (a client keeps the `fetch` it was created with).
  return providers(
    (auth) => (
      <App apiClient={apiClient(locale)} authClient={auth} publicApiClient={apiClient(locale)} />
    ),
    options,
  );
}
