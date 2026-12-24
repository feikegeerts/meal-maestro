import { act, render, screen } from "@testing-library/react";
import { ThemeProvider } from "next-themes";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemedToaster } from "@/components/themed-toaster";

const STORAGE_KEY = "meal-maestro-theme";

function mockDeviceTheme(device: "light" | "dark") {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes(device),
    media: query,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

async function toastTheme() {
  render(
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey={STORAGE_KEY}>
      <ThemedToaster />
    </ThemeProvider>,
  );
  act(() => {
    toast("Opgeslagen");
  });
  const message = await screen.findByText("Opgeslagen");
  return message.closest("[data-sonner-toaster]")?.getAttribute("data-sonner-theme");
}

describe("ThemedToaster", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    toast.dismiss();
    vi.unstubAllGlobals();
  });

  it("uses the theme chosen in the app over the device setting", async () => {
    mockDeviceTheme("light");
    localStorage.setItem(STORAGE_KEY, "dark");

    expect(await toastTheme()).toBe("dark");
  });

  it("follows the device when no theme was chosen", async () => {
    mockDeviceTheme("dark");

    expect(await toastTheme()).toBe("dark");
  });
});
