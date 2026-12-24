import {
  formatDaysAgo,
  getRecipeCoverKind,
  getRecipeMinutes,
} from "@/lib/recipe-display";
import { DishType, ProteinType, RecipeCategory } from "@/types/recipe";

describe("getRecipeMinutes", () => {
  it("prefers the total and falls back to the preparation time", () => {
    expect(getRecipeMinutes({ prep_time: 15, total_time: 20 })).toBe(20);
    expect(getRecipeMinutes({ prep_time: 15, total_time: null })).toBe(15);
    expect(getRecipeMinutes({ prep_time: null, total_time: null })).toBeNull();
    expect(getRecipeMinutes({ prep_time: 0, total_time: 0 })).toBeNull();
  });
});

describe("formatDaysAgo", () => {
  const now = new Date(2026, 11, 24, 9, 0);
  const daysBefore = (days: number, hour = 12) =>
    new Date(2026, 11, 24 - days, hour).toISOString();

  it("counts calendar days, not periods of 24 hours", () => {
    expect(formatDaysAgo(daysBefore(0, 1), "nl", now)).toBe("vandaag");
    expect(formatDaysAgo(daysBefore(1, 23), "nl", now)).toBe("gisteren");
  });

  it("uses larger units for longer periods", () => {
    expect(formatDaysAgo(daysBefore(6), "nl", now)).toBe("6 dgn geleden");
    expect(formatDaysAgo(daysBefore(21), "nl", now)).toBe("3 weken geleden");
    expect(formatDaysAgo(daysBefore(90), "nl", now)).toBe("3 maanden geleden");
    expect(formatDaysAgo(daysBefore(364), "en", now)).toBe("12 mo. ago");
    expect(formatDaysAgo(daysBefore(400), "nl", now)).toBe("vorig jaar");
  });

  it("returns nothing for missing or invalid dates and never the future", () => {
    expect(formatDaysAgo(null, "nl", now)).toBeNull();
    expect(formatDaysAgo("not a date", "nl", now)).toBeNull();
    expect(formatDaysAgo(daysBefore(-3), "nl", now)).toBe("vandaag");
  });
});

describe("getRecipeCoverKind", () => {
  const main = { category: RecipeCategory.MAIN_COURSE };

  it("goes from course to dish to protein", () => {
    expect(
      getRecipeCoverKind({
        category: RecipeCategory.DESSERT,
        dish_types: [DishType.PASTA],
      })
    ).toBe("sweet");
    expect(
      getRecipeCoverKind({
        ...main,
        dish_types: [DishType.SAUCE_DRESSING, DishType.SOUP],
        proteins: [ProteinType.FISH],
      })
    ).toBe("soup");
    expect(
      getRecipeCoverKind({ ...main, proteins: [ProteinType.POULTRY] })
    ).toBe("poultry");
  });

  it("falls back for recipes without tags", () => {
    expect(getRecipeCoverKind(main)).toBe("default");
  });
});
