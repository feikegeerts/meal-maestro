vi.mock("../recipe-scraper", () => ({
  RecipeScraper: { scrapeRecipe: vi.fn() },
}));

import type { Mock } from "vitest";
import { extractRecipeFromUrl, updateRecipeForm } from "../recipe-functions";
import { RecipeScraper } from "../recipe-scraper";
import { parseDurationToMinutes } from "../scraper/parsing";

describe("parseDurationToMinutes", () => {
  it.each([
    ["PT30M", 30],
    ["PT1H30M", 90],
    ["PT90M", 90],
    ["P0DT0H45M", 45],
    ["P1DT2H", 1560],
    ["PT1.5H", 90],
    ["PT90S", 2],
    [" pt15m ", 15],
  ])("parses %s", (duration, minutes) => {
    expect(parseDurationToMinutes(duration)).toBe(minutes);
  });

  it.each([undefined, "", "PT0M", "P", "30 minutes", "PTM"])(
    "returns undefined for %s",
    (duration) => {
      expect(parseDurationToMinutes(duration)).toBeUndefined();
    },
  );
});

describe("recipe times in form updates", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it.each([
    [{ prep_time: 15, total_time: 45 }, { prep_time: 15, total_time: 45 }],
    [{ prep_time: 30, total_time: 20 }, { prep_time: 30, total_time: 30 }],
    [{ prep_time: 0, total_time: 12.4 }, { prep_time: undefined, total_time: 12 }],
    [{ prep_time: "15", total_time: -5 }, { prep_time: undefined, total_time: undefined }],
  ])("updateRecipeForm normalizes %o", async (input, expected) => {
    const { formUpdate } = await updateRecipeForm({ title: "Soup", ...input });
    expect(formUpdate).toMatchObject(expected);
  });

  it.each([
    [{ prepTime: "PT10M", totalTime: "PT40M" }, { prep_time: 10, total_time: 40 }],
    [{ prepTime: "PT10M", cookTime: "PT25M" }, { prep_time: 10, total_time: 35 }],
    [{ cookTime: "PT25M" }, { prep_time: undefined, total_time: 25 }],
    [{}, { prep_time: undefined, total_time: undefined }],
  ])("extractRecipeFromUrl maps %o", async (times, expected) => {
    (RecipeScraper.scrapeRecipe as Mock).mockResolvedValue({
      success: true,
      source: "json-ld",
      data: { title: "Soup", ingredients: ["1 onion"], ...times },
    });

    const { formUpdate } = await extractRecipeFromUrl({ url: "https://example.com/soup" });
    expect(formUpdate).toMatchObject(expected);
  });
});
