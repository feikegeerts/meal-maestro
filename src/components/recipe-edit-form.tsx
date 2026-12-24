"use client";

import {
  useState,
  useRef,
  useMemo,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";
import {
  Recipe,
  RecipeInput,
  RecipeIngredient,
  RecipeSeason,
  RecipeNutrition,
  RecipeSection,
} from "@/types/recipe";
import { validateRecipeInput } from "@/lib/recipe-utils";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { ConversationStore } from "@/lib/conversation-store";
import { FormTransformerService } from "./recipe-edit/services/form-transformer";
import { BasicInformationSection } from "./recipe-edit/components/basic-information-section";
import { IngredientsSection } from "./recipe-edit/components/ingredients-section";
import { InstructionsSection } from "./recipe-edit/components/instructions-section";
import { SectionsSection } from "./recipe-edit/components/sections-section";
import { MetadataSection } from "./recipe-edit/components/metadata-section";
import { CategorizedTagSelector } from "./recipe-edit/components/categorized-tag-selector";
import { FormLayoutRenderer } from "./recipe-edit/components/form-layout-renderer";
import { NutritionSection } from "./recipe-edit/components/nutrition-section";
import { SectionsToggle } from "./recipe-edit/components/sections-toggle";
import { FormActionBar } from "./recipe-edit/components/form-action-bar";
import {
  describeFormErrors,
  prepareForSaving,
} from "./recipe-edit/services/form-errors";

interface RecipeEditFormProps {
  recipe: Recipe;
  onSave: (recipeData: Partial<RecipeInput>) => Promise<void>;
  loading?: boolean;
  includeChat?: boolean;
  onCancel?: () => void;
  onDirtyChange?: (isDirty: boolean) => void;
  conversationId?: string;
  conversationStore?: ConversationStore;
  conversationGreetingContext?: string;
  showNutrition?: boolean;
  enableChatReset?: boolean;
  /** Shown above the title, for picking a photo with a new recipe. */
  photoField?: ReactNode;
}

// Nutrition is left out because the API stores it as soon as it is estimated
const serializeForComparison = (formData: RecipeInput): string =>
  JSON.stringify({ ...formData, nutrition: undefined });

export function RecipeEditForm({
  recipe,
  onSave,
  loading = false,
  includeChat = false,
  onCancel,
  onDirtyChange,
  conversationId,
  conversationStore,
  conversationGreetingContext,
  showNutrition = true,
  enableChatReset = false,
  photoField,
}: RecipeEditFormProps) {
  const t = useTranslations("recipeForm");

  const [formData, setFormData] = useState<RecipeInput>({
    title: recipe.title,
    ingredients:
      recipe.ingredients.length > 0
        ? recipe.ingredients.map((ing) => ({ ...ing }))
        : recipe.sections?.flatMap((section) =>
            section.ingredients.map((ing) => ({ ...ing }))
          ) || [
            {
              id: FormTransformerService.generateIngredientId(),
              name: "",
              amount: null,
              unit: null,
              notes: "",
            },
          ],
    sections: recipe.sections || [],
    servings: recipe.servings || 4,
    reference: recipe.reference ?? "",
    prep_time: recipe.prep_time ?? null,
    cook_time: recipe.cook_time ?? null,
    total_time: recipe.total_time ?? null,
    pairing_wine: recipe.pairing_wine ?? "",
    utensils: recipe.utensils ?? [],
    notes: recipe.notes ?? "",
    description: recipe.description,
    category: recipe.category,
    cuisine: recipe.cuisine,
    diet_types: recipe.diet_types || [],
    cooking_methods: recipe.cooking_methods || [],
    dish_types: recipe.dish_types || [],
    proteins: recipe.proteins || [],
    occasions: recipe.occasions || [],
    characteristics: recipe.characteristics || [],
    season: recipe.season || RecipeSeason.YEAR_ROUND,
    nutrition: recipe.nutrition || null,
  });
  const hasSectionsInitially = (recipe.sections?.length ?? 0) > 0;
  const [useSections, setUseSections] = useState<boolean>(hasSectionsInitially);
  const [showErrors, setShowErrors] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const [nutritionStale, setNutritionStale] = useState(false);

  const [initialForm] = useState(() => serializeForComparison(formData));
  const isDirty = useMemo(
    () => serializeForComparison(formData) !== initialForm,
    [formData, initialForm]
  );

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  // Once a save was refused, the messages disappear as the fields are filled
  const errors = useMemo(
    () =>
      showErrors
        ? describeFormErrors(
            validateRecipeInput(prepareForSaving(formData)).errors,
            t
          )
        : [],
    [showErrors, formData, t]
  );

  const handleAIRecipeUpdate = useCallback(
    (aiRecipeData: unknown) => {
      const updatedFormData = FormTransformerService.transformAIRecipeData(
        aiRecipeData,
        formData
      );
      const hasNewSections =
        updatedFormData.sections !== formData.sections &&
        (updatedFormData.sections?.length ?? 0) > 0;

      // Sections are what gets shown later, so they have to be what is edited
      if (hasNewSections) setUseSections(true);
      setFormData(
        hasNewSections ? { ...updatedFormData, description: "" } : updatedFormData
      );
      setShowErrors(false);
    },
    [formData]
  );

  const focusFirstMissingField = () => {
    const fields = formRef.current?.querySelectorAll<
      HTMLInputElement | HTMLTextAreaElement
    >("[data-required]");
    [...(fields ?? [])].find((field) => !field.value.trim())?.focus();
  };

  const handleSave = async () => {
    const recipeToSave = prepareForSaving(formData);
    if (!validateRecipeInput(recipeToSave).valid) {
      setShowErrors(true);
      focusFirstMissingField();
      return;
    }

    setShowErrors(false);
    try {
      await onSave(FormTransformerService.createUpdatePayload(recipeToSave));
    } catch (error) {
      console.error("Save failed:", error);
      toast.error(t("saveFailed"));
    }
  };

  const handleIngredientsChange = useCallback(
    (ingredients: RecipeIngredient[]) => {
      setFormData((prev) => {
        if (prev.nutrition) {
          setNutritionStale(true);
        }
        return { ...prev, ingredients };
      });
    },
    []
  );

  const handleFormDataChange = useCallback((updates: Partial<RecipeInput>) => {
    setFormData((prev) => {
      if (
        prev.nutrition &&
        "servings" in updates &&
        typeof updates.servings === "number" &&
        updates.servings !== prev.servings
      ) {
        setNutritionStale(true);
      }
      return { ...prev, ...updates };
    });
  }, []);

  const handleSectionsChange = useCallback(
    (sections: RecipeSection[]) => {
      setFormData((prev) => {
        const flattenedIngredients = sections.flatMap(
          (section) => section.ingredients
        );
        const fallbackDescription = useSections
          ? ""
          : prev.description && prev.description.trim().length > 0
          ? prev.description
          : sections
              .map((section) => section.instructions)
              .filter(Boolean)
              .join("\n\n");

        if (prev.nutrition) {
          setNutritionStale(true);
        }

        return {
          ...prev,
          sections,
          ingredients: flattenedIngredients.length
            ? flattenedIngredients
            : prev.ingredients,
          description: fallbackDescription,
        };
      });
    },
    [useSections]
  );

  const handleToggleSections = useCallback(
    (checked: boolean) => {
      const enableSections = Boolean(checked);
      setUseSections(enableSections);
      setFormData((prev) => {
        if (prev.nutrition) {
          setNutritionStale(true);
        }
        if (enableSections) {
          const initialSections =
            prev.sections && prev.sections.length > 0
              ? prev.sections
              : [
                  {
                    id: FormTransformerService.generateSectionId(),
                    title: t("defaultSectionTitle"),
                    ingredients:
                      prev.ingredients && prev.ingredients.length > 0
                        ? prev.ingredients
                        : [
                            {
                              id: FormTransformerService.generateIngredientId(),
                              name: "",
                              amount: null,
                              unit: null,
                              notes: "",
                            },
                          ],
                    instructions: prev.description || "",
                  },
                ];

          const flattened = initialSections.flatMap(
            (section) => section.ingredients
          );
          return {
            ...prev,
            sections: initialSections,
            ingredients: flattened,
            description: "",
          };
        }

        const flattenedFromSections = prev.sections?.flatMap(
          (section) => section.ingredients
        );
        const combinedDescription =
          prev.description && prev.description.trim().length > 0
            ? prev.description
            : prev.sections
            ? prev.sections
                .map((section) => section.instructions)
                .filter(Boolean)
                .join("\n\n")
            : "";

        return {
          ...prev,
          sections: [],
          ingredients:
            prev.ingredients.length > 0
              ? prev.ingredients
              : flattenedFromSections || [],
          description: combinedDescription,
        };
      });
    },
    [t]
  );

  const handleAddSection = useCallback(() => {
    setFormData((prev) => {
      if (prev.nutrition) {
        setNutritionStale(true);
      }
      const nextSections: RecipeSection[] = [
        ...(prev.sections || []),
        {
          id: FormTransformerService.generateSectionId(),
          title: t("defaultSectionTitle"),
          ingredients: [
            {
              id: FormTransformerService.generateIngredientId(),
              name: "",
              amount: null,
              unit: null,
              notes: "",
            },
          ],
          instructions: "",
        },
      ];

      return {
        ...prev,
        sections: nextSections,
        ingredients: nextSections.flatMap((section) => section.ingredients),
      };
    });
  }, [t]);

  const handleNutritionFetched = useCallback(
    ({
      nutrition,
    }: {
      nutrition: RecipeNutrition;
    }) => {
      setFormData((prev) => ({
        ...prev,
        nutrition,
      }));
      setNutritionStale(false);
    },
    []
  );

  const mainSections = (
    <>
      <BasicInformationSection
        formData={formData}
        onFormDataChange={handleFormDataChange}
        loading={loading}
        photoField={photoField}
      />
      <SectionsToggle
        checked={useSections}
        onCheckedChange={handleToggleSections}
        disabled={loading}
      />
      {useSections ? (
        <SectionsSection
          sections={formData.sections ?? []}
          onChange={handleSectionsChange}
          onAddSection={handleAddSection}
          disabled={loading}
        />
      ) : (
        <IngredientsSection
          ingredients={formData.ingredients}
          onIngredientsChange={handleIngredientsChange}
          loading={loading}
        />
      )}
    </>
  );

  const extraSections = (
    <>
      {!useSections && (
        <InstructionsSection
          description={formData.description}
          onDescriptionChange={(description) =>
            handleFormDataChange({ description })
          }
          loading={loading}
        />
      )}
      <MetadataSection
        formData={formData}
        onFormDataChange={handleFormDataChange}
        loading={loading}
      />
      <CategorizedTagSelector
        formData={formData}
        onFormDataChange={handleFormDataChange}
        disabled={loading}
      />
      {showNutrition && (
        <NutritionSection
          recipeId={recipe.id}
          ingredients={formData.ingredients}
          servings={formData.servings}
          nutrition={formData.nutrition}
          isStale={nutritionStale}
          onFetchComplete={handleNutritionFetched}
          disabled={loading}
        />
      )}
    </>
  );

  return (
    <div
      ref={formRef}
      className={
        errors.length > 0
          ? "[&_[data-required]:placeholder-shown]:border-destructive"
          : undefined
      }
    >
      <FormLayoutRenderer
        includeChat={includeChat}
        recipe={recipe}
        memoizedFormState={formData}
        onAIRecipeUpdate={handleAIRecipeUpdate}
        mainSections={mainSections}
        extraSections={extraSections}
        actionBar={
          <FormActionBar
            errors={errors}
            saveLabel={recipe.id ? t("saveChanges") : t("createRecipe")}
            loading={loading}
            onSave={handleSave}
            onCancel={onCancel}
          />
        }
        conversationId={conversationId}
        conversationStore={conversationStore}
        conversationGreetingContext={conversationGreetingContext}
        enableChatReset={enableChatReset}
      />
    </div>
  );
}
