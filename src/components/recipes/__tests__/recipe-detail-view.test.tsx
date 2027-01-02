import { act, fireEvent, render, screen } from "@testing-library/react";
import { RecipeDetailView } from "@/components/recipes/recipe-detail-view";
import type { IngredientFormatterService } from "@/utils/ingredient-pluralization";
import { RecipeCategory, RecipeSeason, type Recipe } from "@/types/recipe";

vi.mock("@/app/i18n/routing", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/lib/hooks/use-shopping-list", () => ({
  useAddFromRecipeMutation: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/components/ui/page-header", () => ({ PageHeader: () => null }));

const recipe: Recipe = {
  id: "recipe-1",
  title: "Pasta",
  ingredients: [
    { id: "1", name: "linguine", amount: 350, unit: "g" },
    { id: "2", name: "salt", amount: null, unit: null },
  ],
  servings: 4,
  description: "1. Boil the pasta.\n2. Serve.",
  category: RecipeCategory.MAIN_COURSE,
  season: RecipeSeason.YEAR_ROUND,
  prep_time: 15,
  total_time: 20,
  user_id: "user-1",
};

const t = (key: string, values?: Record<string, unknown>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

function renderView(overrides: Partial<Recipe> = {}) {
  const shown = { ...recipe, ...overrides };
  return render(
    <RecipeDetailView
      recipe={shown}
      displayRecipe={shown}
      ingredientFormatter={
        {
          pluralizeIngredientName: (name: string) => name,
          singularizeIngredientName: (name: string) => name,
        } as unknown as IngredientFormatterService
      }
      translateCategory={(value) => value}
      translateSeason={(value) => value}
      translateTag={(_type, value) => value}
      formatDateWithFallback={(date, fallback) => date ?? fallback}
      t={t}
      tUnits={(key) => key}
      onDelete={vi.fn()}
    />
  );
}

const cookSwitch = () => screen.getByRole("switch", { name: /title/ });

describe("RecipeDetailView", () => {
  it("shows the real total time next to the preparation time", () => {
    renderView();
    expect(screen.getByText('prepMinutes {"count":15}')).toBeInTheDocument();
    expect(screen.getByText('totalMinutes {"count":20}')).toBeInTheDocument();
  });

  it("does not repeat equal times or show empty ones", () => {
    const { unmount } = renderView({ total_time: 15 });
    expect(screen.queryByText(/prepMinutes/)).not.toBeInTheDocument();
    expect(screen.getByText('totalMinutes {"count":15}')).toBeInTheDocument();
    unmount();

    renderView({ prep_time: null, total_time: null });
    expect(screen.queryByText(/Minutes/)).not.toBeInTheDocument();
  });

  it("only mentions a season that says something", () => {
    const { unmount } = renderView();
    expect(screen.queryByText("year-round")).not.toBeInTheDocument();
    unmount();
    renderView({ season: RecipeSeason.WINTER });
    expect(screen.getByText("winter")).toBeInTheDocument();
  });

  describe("formatted instructions", () => {
    const formatted =
      "1. **Boil** the *pasta*.\n2. See [the **full** guide](https://example.com/a).\n3. [Bad](javascript:alert(1)) <b>salt*</b>";
    const section = {
      id: "section-1",
      title: "Sauce",
      ingredients: [],
      instructions: formatted,
    };

    it.each<[string, Partial<Recipe>]>([
      ["the main instructions", { description: `${formatted}\n*Enjoy*` }],
      ["sections", { description: "", sections: [section] }],
    ])("shows formatting in %s", (_name, overrides) => {
      const { container } = renderView(overrides);

      expect(screen.getAllByText("Boil")[0].tagName).toBe("STRONG");
      expect(screen.getAllByText("pasta")[0].tagName).toBe("EM");
      const links = screen.getAllByRole("link");
      for (const link of links) {
        expect(link).toHaveTextContent("the full guide");
        expect(link).toHaveAttribute("href", "https://example.com/a");
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
      }
      expect(container.querySelector("b")).toBeNull();
      expect(
        screen.getAllByText("[Bad](javascript:alert(1)) <b>salt*</b>")[0]
      ).toBeInTheDocument();
    });

    it("formats the text next to numbered steps", () => {
      renderView({ description: `${formatted}\n*Enjoy*` });
      expect(screen.getByText("Enjoy").tagName).toBe("EM");
    });

    it("keeps plain steps as a single piece of text", () => {
      renderView({ description: "1. Use 2 * 3 eggs\n2. Add salt* [optional]" });
      const step = screen.getByText("Add salt* [optional]");
      expect(step.tagName).toBe("P");
      expect(step.innerHTML).toBe("Add salt* [optional]");
    });

    it.each<[string, Partial<Recipe>]>([
      ["the main instructions", { description: formatted }],
      ["sections", { description: "", sections: [section] }],
    ])("has no links in the cook mode buttons of %s", (_name, overrides) => {
      renderView(overrides);
      fireEvent.click(cookSwitch());

      const step = screen.getByRole("button", { name: /the full guide/ });
      expect(step.querySelector("a, p, div")).toBeNull();
      expect(step.querySelector("strong")).toHaveTextContent("full");
      fireEvent.click(step);
      expect(step).toHaveAttribute("aria-pressed", "true");
    });
  });

  describe("cook mode", () => {
    const release = vi.fn();
    const request = vi.fn();

    beforeEach(() => {
      vi.clearAllMocks();
      request.mockImplementation(async () =>
        Object.assign(new EventTarget(), { release })
      );
      Object.defineProperty(navigator, "wakeLock", {
        configurable: true,
        value: { request },
      });
    });
    afterEach(() => {
      Reflect.deleteProperty(navigator, "wakeLock");
    });

    it("changes nothing until it is switched on", () => {
      renderView();
      expect(cookSwitch()).toHaveAttribute("aria-checked", "false");
      expect(screen.queryByRole("button", { name: /linguine/ })).toBeNull();
      expect(request).not.toHaveBeenCalled();
    });

    it("keeps the screen on and checks off ingredients and steps", async () => {
      renderView();
      await act(async () => fireEvent.click(cookSwitch()));
      expect(request).toHaveBeenCalledWith("screen");
      expect(cookSwitch()).toHaveTextContent("screenOn");

      const ingredient = screen.getByRole("button", { name: /linguine/ });
      fireEvent.click(ingredient);
      expect(ingredient).toHaveAttribute("aria-pressed", "true");
      const step = screen.getByRole("button", { name: /Boil the pasta/ });
      fireEvent.click(step);
      expect(step).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(step);
      expect(step).toHaveAttribute("aria-pressed", "false");

      await act(async () => fireEvent.click(cookSwitch()));
      expect(release).toHaveBeenCalled();
      expect(screen.queryByRole("button", { name: /linguine/ })).toBeNull();
    });

    it("does not promise a lit screen when the browser refuses", async () => {
      request.mockRejectedValue(new Error("low battery"));
      renderView();
      await act(async () => fireEvent.click(cookSwitch()));
      expect(cookSwitch()).toHaveTextContent("hint");
      expect(cookSwitch()).not.toHaveTextContent("screenOn");
    });
  });
});
