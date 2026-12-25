import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ColumnDef } from "@tanstack/react-table";
import { RecipeDataTable } from "@/components/recipes/recipe-data-table";
import type { RecipeTableFeatures } from "@/components/recipes/recipe-table-config";
import {
  getRecipeTableFilterStorageKey,
  saveRecipeTableFilters,
} from "@/lib/recipe-table-state";
import { RecipeCategory, type Recipe } from "@/types/recipe";

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { id: "user-1" } }),
}));

const routerPush = vi.hoisted(() => vi.fn());
vi.mock("@/app/i18n/routing", () => ({
  useRouter: () => ({ push: routerPush, prefetch: vi.fn() }),
  Link: ({
    href,
    className,
    children,
  }: React.ComponentProps<"a"> & { prefetch?: boolean }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

const deleteRecipes = vi.hoisted(() => vi.fn());
vi.mock("@/lib/hooks/use-recipes-query", () => ({
  useDeleteRecipesMutation: () => ({ mutateAsync: deleteRecipes }),
  useMarkRecipesAsEatenMutation: () => ({ mutateAsync: vi.fn() }),
  useUpdateRecipeMutation: () => ({ mutateAsync: vi.fn() }),
  useDeleteRecipeMutation: () => ({ mutateAsync: vi.fn() }),
}));

const columns: ColumnDef<RecipeTableFeatures, Recipe, unknown>[] = [
  {
    accessorKey: "title",
    header: "Title",
  },
  {
    accessorKey: "category",
    header: "Category",
  },
];

const sortableColumns: ColumnDef<RecipeTableFeatures, Recipe, unknown>[] = [
  {
    accessorKey: "title",
    header: ({ column }) => (
      <button
        type="button"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
      >
        Sort title
      </button>
    ),
  },
];

const recipes: Recipe[] = [
  {
    id: "recipe-1",
    title: "Spaghetti Carbonara",
    ingredients: [],
    servings: 2,
    description: "Pasta",
    category: RecipeCategory.MAIN_COURSE,
    user_id: "user-1",
  },
  {
    id: "recipe-2",
    title: "Tomato Soup",
    ingredients: [],
    servings: 2,
    description: "Soup",
    category: RecipeCategory.MAIN_COURSE,
    user_id: "user-1",
  },
];

const categoryRecipes = [
  recipes[0],
  { ...recipes[1], category: RecipeCategory.DESSERT },
];

const manyRecipes = Array.from({ length: 35 }, (_, index) => ({
  ...recipes[index % recipes.length],
  id: `recipe-${index + 1}`,
  title: `Recipe ${String(35 - index).padStart(2, "0")}`,
}));

function setScreen({ wide }: { wide: boolean }) {
  vi.stubGlobal("matchMedia", () => ({
    matches: wide,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

function renderTable(
  data: Recipe[] = recipes,
  tableColumns: ColumnDef<RecipeTableFeatures, Recipe, unknown>[] = columns,
  viewMode = "table",
) {
  localStorage.setItem("recipeViewMode", viewMode);
  return render(<RecipeDataTable columns={tableColumns} data={data} />);
}

describe("RecipeDataTable filter state", () => {
  beforeEach(() => {
    Object.defineProperty(CSS, "supports", {
      configurable: true,
      value: () => false,
    });
    localStorage.clear();
    sessionStorage.clear();
    setScreen({ wide: true });
    vi.clearAllMocks();
  });

  afterEach(() => vi.unstubAllGlobals());

  it("restores a session filter after the table is remounted", async () => {
    saveRecipeTableFilters("user-1", {
      searchInput: "spaghetti",
      columnFilters: [],
    });

    const firstRender = renderTable();

    expect(screen.getByDisplayValue("spaghetti")).toBeInTheDocument();
    expect(screen.getByText("Spaghetti Carbonara")).toBeInTheDocument();
    expect(screen.queryByText("Tomato Soup")).not.toBeInTheDocument();

    firstRender.unmount();
    renderTable();

    expect(screen.getByDisplayValue("spaghetti")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("resultCount");
  });

  it("clears the filter in the UI and session storage", async () => {
    saveRecipeTableFilters("user-1", {
      searchInput: "spaghetti",
      columnFilters: [],
    });

    renderTable();
    fireEvent.click(screen.getByRole("button", { name: "clearAll" }));

    await waitFor(() => {
      expect(screen.getByDisplayValue("")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("recipeCount");
      expect(
        sessionStorage.getItem(getRecipeTableFilterStorageKey("user-1")),
      ).toBeNull();
    });
  });

  it("does not restore the legacy localStorage filter", () => {
    localStorage.setItem(
      "recipeTableState",
      JSON.stringify({ searchInput: "spaghetti", columnFilters: [] }),
    );

    renderTable();

    expect(screen.getByDisplayValue("")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("recipeCount");
  });

  it("shows and sorts the whole collection without pages", () => {
    renderTable(manyRecipes, sortableColumns);

    const titles = () =>
      screen.getAllByText(/^Recipe \d\d$/).map((cell) => cell.textContent);
    expect(titles()).toHaveLength(35);

    fireEvent.click(screen.getByRole("button", { name: "Sort title" }));
    expect(titles()[0]).toBe("Recipe 01");
    expect(titles()[34]).toBe("Recipe 35");
  });

  it("uses natural sorting for titles with numeric parts", () => {
    const numericTitleRecipes = [
      { ...recipes[0], title: "Recipe 10" },
      { ...recipes[1], title: "Recipe 2" },
    ];

    renderTable(numericTitleRecipes, sortableColumns);
    fireEvent.click(screen.getByRole("button", { name: "Sort title" }));

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("Recipe 2");
    expect(rows[1]).toHaveTextContent("Recipe 10");
  });

  it("filters rows with a quick filter and remembers it", () => {
    const view = renderTable(categoryRecipes);

    fireEvent.click(screen.getByRole("button", { name: /^dessert/ }));
    expect(screen.getByText("Tomato Soup")).toBeInTheDocument();
    expect(screen.queryByText("Spaghetti Carbonara")).not.toBeInTheDocument();

    view.unmount();
    renderTable(categoryRecipes);
    expect(screen.queryByText("Spaghetti Carbonara")).not.toBeInTheDocument();
  });

  it("offers a way out when nothing matches", () => {
    renderTable();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "sushi" },
    });
    expect(screen.getByText("noRecipesFound")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "clearAll" })[1]);
    expect(screen.getByText("Tomato Soup")).toBeInTheDocument();
  });

  it("hides and restores a column from View Options", async () => {
    const user = userEvent.setup();
    renderTable();

    await user.click(screen.getByRole("button", { name: "moreOptions" }));
    await user.click(
      screen.getByRole("menuitemcheckbox", { name: "category" }),
    );
    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("columnheader", { name: "Category" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "moreOptions" }));
    await user.click(
      screen.getByRole("menuitemcheckbox", { name: "category" }),
    );
    await user.keyboard("{Escape}");

    expect(
      screen.getByRole("columnheader", { name: "Category" }),
    ).toBeInTheDocument();
  });

  it("links every tile to its recipe until selecting starts", async () => {
    const user = userEvent.setup();
    renderTable(recipes, columns, "grid");

    expect(
      screen.getByRole("link", { name: /Spaghetti Carbonara/ }),
    ).toHaveAttribute("href", "/recipes/recipe-1");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "moreOptions" }));
    await user.click(screen.getByRole("menuitem", { name: "select" }));

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("checkbox", { name: "Spaghetti Carbonara" }),
    );
    expect(screen.getByText('selectedCount {"count":1}')).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "listView" }));
    expect(
      screen.getByRole("row", { name: /Spaghetti Carbonara/ }),
    ).toHaveAttribute("data-state", "selected");

    fireEvent.click(screen.getByRole("button", { name: "stopSelecting" }));
    expect(
      screen.queryByRole("region", { name: "selection" }),
    ).not.toBeInTheDocument();
  });

  it("deletes the selected recipe, also after the list changed order", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    deleteRecipes.mockResolvedValue({ deletedCount: 1, deletedIds: [] });
    const user = userEvent.setup();
    const view = renderTable(recipes, columns, "grid");

    await user.click(screen.getByRole("button", { name: "moreOptions" }));
    await user.click(screen.getByRole("menuitem", { name: "select" }));
    await user.click(screen.getByRole("checkbox", { name: "Tomato Soup" }));

    // A refresh brings in a recipe that someone else added
    const added = { ...recipes[0], id: "recipe-3", title: "Added" };
    view.rerender(
      <RecipeDataTable columns={columns} data={[added, ...recipes]} />,
    );
    await user.click(screen.getByRole("button", { name: "deleteSelected" }));

    expect(deleteRecipes).toHaveBeenCalledWith(["recipe-2"]);
  });

  it("shows a list instead of the table on a narrow screen", () => {
    setScreen({ wide: false });
    renderTable();

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Tomato Soup/ })).toHaveAttribute(
      "href",
      "/recipes/recipe-2",
    );
    expect(
      screen.getByRole("button", { name: 'actionsFor {"title":"Tomato Soup"}' }),
    ).toBeInTheDocument();
  });
});
