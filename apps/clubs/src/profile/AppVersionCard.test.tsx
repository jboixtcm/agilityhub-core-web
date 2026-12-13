import branding from "@agilityhub/api-client/mocks/branding-canic";
import { createI18n } from "@agilityhub/i18n";
import { reloadDocument } from "@agilityhub/ui";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, expect, it, vi } from "vitest";

import { RUNNING_BUILD } from "../build-version";
import { prepareMemberAppReload } from "../pwa/update";

import { AppVersionCard } from "./AppVersionCard";

vi.mock("../build-version", () => ({
  RUNNING_BUILD: { version: "1.0.0", commit: "a".repeat(40) },
}));
vi.mock("@agilityhub/ui", async (original) => ({
  ...(await original<typeof import("@agilityhub/ui")>()),
  reloadDocument: vi.fn(),
}));
vi.mock("../pwa/update", () => ({
  useWorkerUpdated: () => false,
  prepareMemberAppReload: vi.fn(async () => Promise.resolve()),
}));

async function show() {
  const i18n = await createI18n({
    branding,
    browserLanguages: ["ca"],
    storage: undefined,
    initialNamespaces: ["common"],
  });
  render(
    <I18nextProvider i18n={i18n}>
      <AppVersionCard disabled={false} />
    </I18nextProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("FE-07 distinguishes two builds of the same version and only reloads on request", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ ...RUNNING_BUILD, commit: "b".repeat(40) })),
  );
  await show();
  expect(screen.getByText("1.0.0 · aaaaaaaa")).toBeVisible();
  expect(await screen.findByText("1.0.0 · bbbbbbbb")).toBeVisible();
  expect(reloadDocument).not.toHaveBeenCalled();
  const button = screen.getByRole("button", { name: "Actualitza l’aplicació" });
  const form = document.createElement("dialog");
  form.open = true;
  document.body.append(form);
  fireEvent.click(button);
  form.remove();
  expect(prepareMemberAppReload).not.toHaveBeenCalled();
  fireEvent.click(button);
  await waitFor(() => {
    expect(reloadDocument).toHaveBeenCalledOnce();
  });
  expect(prepareMemberAppReload).toHaveBeenCalledOnce();
});

it("FE-07 reports an offline check without assuming a match and can check again", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(Response.json(RUNNING_BUILD)),
  );
  await show();
  expect(await screen.findByText("No s’ha pogut comprovar")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Comprova la versió" }));
  expect(await screen.findByText("L’aplicació està al dia")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Actualitza l’aplicació" })).toBeNull();
});
