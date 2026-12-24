import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { RecipeEditForm } from "@/components/recipe-edit-form";
import {
  RecipeCategory,
  RecipeSeason,
  type Recipe,
  type RecipeInput,
} from "@/types/recipe";

const toastError = vi.hoisted(() => vi.fn());
const aiRecipe = vi.hoisted(() => ({ current: {} as unknown }));
vi.mock("sonner", () => ({ toast: { error: toastError } }));

vi.mock("@/components/recipe-edit/components/basic-information-section", () => ({
  BasicInformationSection: ({
    formData,
    onFormDataChange,
  }: {
    formData: RecipeInput;
    onFormDataChange: (updates: Partial<RecipeInput>) => void;
  }) => (
    <input
      data-testid="title-input"
      value={formData.title}
      onChange={(e) => onFormDataChange({ title: (e.target as HTMLInputElement).value })}
    />
  ),
}));

vi.mock("@/components/recipe-edit/components/ingredients-section", () => ({
  IngredientsSection: ({ loading }: { loading?: boolean }) => (
    <div>{loading ? "ingredients-loading" : "IngredientsSection"}</div>
  ),
}));

vi.mock("@/components/recipe-edit/components/instructions-section", () => ({
  InstructionsSection: ({
    onDescriptionChange,
  }: {
    onDescriptionChange: (description: string) => void;
  }) => (
    <button onClick={() => onDescriptionChange("new instructions")}>
      InstructionsSection
    </button>
  ),
}));

vi.mock("@/components/recipe-edit/components/sections-section", () => ({
  SectionsSection: ({ onAddSection }: { onAddSection: () => void }) => (
    <div>
      SectionsSection
      <button onClick={onAddSection}>add-section</button>
    </div>
  ),
}));

vi.mock("@/components/recipe-edit/components/categorized-tag-selector", () => ({
  CategorizedTagSelector: () => <div>Tags</div>,
}));

vi.mock("@/components/recipe-edit/components/nutrition-section", () => ({
  NutritionSection: () => <div>Nutrition</div>,
}));

vi.mock("@/components/recipe-edit/components/form-layout-renderer", () => ({
  FormLayoutRenderer: ({
    mainSections,
    extraSections,
    actionBar,
    onAIRecipeUpdate,
  }: {
    mainSections: ReactNode;
    extraSections: ReactNode;
    actionBar: ReactNode;
    onAIRecipeUpdate: (data: unknown) => void;
  }) => (
    <div>
      <button onClick={() => onAIRecipeUpdate(aiRecipe.current)}>ai</button>
      {mainSections}
      {extraSections}
      {actionBar}
    </div>
  ),
}));

const baseRecipe: Recipe = {
  id: "recipe-1",
  user_id: "user-1",
  title: "Test Recipe",
  ingredients: [{ id: "ing-1", name: "Salt", amount: 1, unit: "tsp" }],
  sections: [],
  servings: 2,
  description: "A test recipe",
  category: RecipeCategory.MAIN_COURSE,
  season: RecipeSeason.YEAR_ROUND,
  cuisine: undefined,
  diet_types: [],
  cooking_methods: [],
  dish_types: [],
  proteins: [],
  occasions: [],
  characteristics: [],
  image_url: null,
  image_metadata: null,
  last_eaten: undefined,
  nutrition: null,
};

describe("RecipeEditForm", () => {
  it("shows validation errors when required fields are empty", async () => {
    const handleSave = vi.fn().mockResolvedValue(undefined);
    render(
      <RecipeEditForm
        recipe={{ ...baseRecipe, title: "" }}
        onSave={handleSave}
      />
    );

    fireEvent.change(screen.getByTestId("title-input"), {
      target: { value: "" },
    });

    fireEvent.click(screen.getByText("saveChanges"));

    expect(handleSave).not.toHaveBeenCalled();
    expect(await screen.findByText(/titleMissing/)).toBeInTheDocument();

    // The message goes away as soon as the field is filled in
    fireEvent.change(screen.getByTestId("title-input"), {
      target: { value: "Soup" },
    });
    expect(screen.queryByText(/titleMissing/)).not.toBeInTheDocument();
  });

  it("does not let an unused ingredient row block saving", async () => {
    const handleSave = vi.fn().mockResolvedValue(undefined);
    const blank = { id: "ing-2", name: " ", amount: null, unit: "g" };
    render(
      <RecipeEditForm
        recipe={{
          ...baseRecipe,
          ingredients: [...baseRecipe.ingredients, blank],
        }}
        onSave={handleSave}
      />
    );

    fireEvent.click(screen.getByText("saveChanges"));

    await waitFor(() => expect(handleSave).toHaveBeenCalledTimes(1));
    expect(handleSave.mock.calls[0][0].ingredients).toEqual(
      baseRecipe.ingredients
    );
  });

  it("edits the sections that the assistant filled in", async () => {
    const handleSave = vi.fn().mockResolvedValue(undefined);
    aiRecipe.current = {
      title: "Lasagne",
      sections: [
        {
          title: "Sauce",
          instructions: "Simmer",
          ingredients: [{ name: "tomato", amount: 4 }],
        },
      ],
    };
    render(<RecipeEditForm recipe={baseRecipe} onSave={handleSave} />);
    expect(screen.getByText("IngredientsSection")).toBeInTheDocument();

    fireEvent.click(screen.getByText("ai"));
    expect(screen.getByText("SectionsSection")).toBeInTheDocument();
    expect(screen.queryByText("IngredientsSection")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("saveChanges"));
    await waitFor(() => expect(handleSave).toHaveBeenCalledTimes(1));
    expect(handleSave.mock.calls[0][0]).toMatchObject({
      title: "Lasagne",
      sections: [{ title: "Sauce" }],
    });
  });

  it("toggles between ingredients and sections modes", () => {
    render(
      <RecipeEditForm recipe={baseRecipe} onSave={vi.fn()} />
    );

    expect(screen.getByText("IngredientsSection")).toBeInTheDocument();
    const toggle = screen.getByRole("checkbox");
    fireEvent.click(toggle);
    expect(screen.queryByText("IngredientsSection")).not.toBeInTheDocument();
    expect(screen.getByText("SectionsSection")).toBeInTheDocument();
  });

  it("reports unsaved changes and notices when they are undone", () => {
    const onDirtyChange = vi.fn();
    render(
      <RecipeEditForm
        recipe={baseRecipe}
        onSave={vi.fn()}
        onDirtyChange={onDirtyChange}
      />
    );
    const title = screen.getByTestId("title-input");
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);

    fireEvent.change(title, { target: { value: "Changed" } });
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);

    fireEvent.change(title, { target: { value: baseRecipe.title } });
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
  });

  it("keeps the input and shows a message when saving fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <RecipeEditForm
        recipe={baseRecipe}
        onSave={vi.fn().mockRejectedValue(new Error("offline"))}
      />
    );

    fireEvent.change(screen.getByTestId("title-input"), {
      target: { value: "Changed" },
    });
    fireEvent.click(screen.getByText("saveChanges"));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("saveFailed"));
    expect(screen.getByTestId("title-input")).toHaveValue("Changed");
  });
});
