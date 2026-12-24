import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RecipeTableToolbar } from "@/components/recipes/recipe-table-toolbar";
import {
  CharacteristicType,
  DishType,
  RecipeCategory,
  type Recipe,
} from "@/types/recipe";

const recipe = (id: string, overrides: Partial<Recipe> = {}): Recipe => ({
  id,
  title: id,
  ingredients: [],
  servings: 2,
  description: "",
  category: RecipeCategory.MAIN_COURSE,
  user_id: "user-1",
  ...overrides,
});

const recipes = [
  recipe("quick-pasta", {
    dish_types: [DishType.PASTA],
    characteristics: [CharacteristicType.QUICK],
  }),
  recipe("slow-pasta", { dish_types: [DishType.PASTA] }),
  recipe("soup", { dish_types: [DishType.SOUP] }),
];

function renderToolbar(
  overrides: Partial<React.ComponentProps<typeof RecipeTableToolbar>> = {}
) {
  const props: React.ComponentProps<typeof RecipeTableToolbar> = {
    recipes,
    searchInput: "",
    onSearchChange: vi.fn(),
    filters: [],
    onFiltersChange: vi.fn(),
    onClear: vi.fn(),
    resultCount: 3,
    totalCount: 3,
    viewMode: "grid",
    onViewModeChange: vi.fn(),
    sorting: [{ id: "created_at", desc: true }],
    onSortingChange: vi.fn(),
    onStartSelecting: vi.fn(),
    ...overrides,
  };
  render(<RecipeTableToolbar {...props} />);
  return props;
}

describe("RecipeTableToolbar", () => {
  it("shows the total, and the share that is left once narrowed", () => {
    renderToolbar();
    expect(screen.getByRole("status")).toHaveTextContent(
      'recipeCount {"count":3}'
    );
    expect(screen.queryByRole("button", { name: "clearAll" })).toBeNull();
  });

  it.each([
    { searchInput: "pasta" },
    { filters: [{ id: "dish_types", value: ["pasta"] }] },
  ])("offers to clear %j", (narrowing) => {
    const props = renderToolbar({ ...narrowing, resultCount: 2 });
    expect(screen.getByRole("status")).toHaveTextContent(
      'resultCount {"count":2,"total":3}'
    );

    fireEvent.click(screen.getByRole("button", { name: "clearAll" }));
    expect(props.onClear).toHaveBeenCalledTimes(1);
  });

  it("only offers quick filters that occur in the collection", () => {
    renderToolbar();
    const chips = screen.getByRole("group", { name: "quickFilters" });
    expect(chips).toHaveTextContent("quick1");
    expect(chips).toHaveTextContent("pasta2");
    expect(chips).toHaveTextContent("soup1");
    expect(chips).not.toHaveTextContent("salad");
  });

  it("toggles a quick filter", () => {
    const props = renderToolbar();
    fireEvent.click(screen.getByRole("button", { name: /^pasta/ }));
    expect(props.onFiltersChange).toHaveBeenCalledWith([
      { id: "dish_types", value: ["pasta"] },
    ]);
  });

  it("disables options without results but lets an active one be removed", () => {
    renderToolbar({
      filters: [
        { id: "characteristics", value: ["quick"] },
        { id: "category", value: ["dessert"] },
      ],
    });
    expect(screen.getByRole("button", { name: /^soup/ })).toBeDisabled();
    const quick = screen.getByRole("button", { name: /^quick/ });
    expect(quick).toBeEnabled();
    expect(quick).toHaveAttribute("aria-pressed", "true");
  });

  it("sorts by what was not eaten for a while", () => {
    Object.defineProperty(CSS, "supports", {
      configurable: true,
      value: () => false,
    });
    const props = renderToolbar();
    fireEvent.click(screen.getByRole("combobox", { name: "sortBy" }));
    fireEvent.click(screen.getByRole("option", { name: "sortLongAgo" }));
    expect(props.onSortingChange).toHaveBeenCalledWith([
      { id: "last_eaten", desc: false },
    ]);
  });

  it("filters on every characteristic from the panel", async () => {
    const user = userEvent.setup();
    const props = renderToolbar({
      filters: [{ id: "dish_types", value: ["pasta"] }],
      resultCount: 2,
    });
    await user.click(
      screen.getByRole("button", { name: 'filtersActive {"count":1}' })
    );
    const panel = screen.getByRole("dialog");
    // Every recipe has the same category, so that group cannot narrow anything
    expect(panel).not.toHaveTextContent("category");
    expect(panel).toHaveTextContent("showResults");

    await user.click(screen.getByRole("button", { name: /^quick/ }));
    expect(props.onFiltersChange).toHaveBeenCalledWith([
      { id: "dish_types", value: ["pasta"] },
      { id: "characteristics", value: ["quick"] },
    ]);
  });
});
