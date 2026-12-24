"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "@/app/i18n/routing";
import { useAuth } from "@/lib/auth-context";
import { useQueryClient } from "@tanstack/react-query";
import { recipeKeys } from "@/lib/hooks/use-recipes-query";
import { PageLoading } from "@/components/ui/page-loading";
import { PageWrapper } from "@/components/ui/page-wrapper";
import { PageHeader } from "@/components/ui/page-header";
import { Recipe, RecipeInput, RecipeCategory, RecipeSeason } from "@/types/recipe";
import { RecipeEditForm } from "@/components/recipe-edit-form";
import { useUnsavedChangesGuard } from "@/components/recipe-edit/hooks/use-unsaved-changes-guard";
import { RecipePhotoField } from "@/components/recipe-edit/components/recipe-photo-field";
import { recipeService } from "@/lib/recipe-service";
import { uploadRecipeImage } from "@/lib/recipe-image-client";
import { toast } from "sonner";
import { useTranslations, useLocale } from 'next-intl';
import { createConversationStore, SHARED_BUILDER_CONVERSATION_ID } from "@/lib/conversation-store";

const generateIngredientId = () => `ingredient-${Date.now()}-${Math.random()}`;

const createDefaultRecipe = (): Recipe => ({
  id: "",
  title: "",
  ingredients: [
    {
      id: generateIngredientId(),
      name: "",
      amount: null,
      unit: null,
      notes: "",
    },
  ],
  servings: 4,
  description: "",
  category: RecipeCategory.MAIN_COURSE,
  season: RecipeSeason.YEAR_ROUND,
  last_eaten: undefined,
  created_at: undefined,
  updated_at: undefined,
  user_id: "",
  nutrition: null,
});

export default function AddRecipePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const t = useTranslations('recipes');
  const locale = useLocale();
  const conversationStore = useMemo(
    () => createConversationStore({ userId: user?.id ?? null, locale }),
    [user?.id, locale]
  );
  const conversationId = SHARED_BUILDER_CONVERSATION_ID;
  const { setDirty, confirmDiscard } = useUnsavedChangesGuard();
  const [formDirty, setFormDirty] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);

  useEffect(() => {
    setDirty(formDirty || photo !== null);
  }, [formDirty, photo, setDirty]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
      return;
    }
  }, [user, authLoading, router]);

  const initialRecipe = useMemo<Recipe>(() => createDefaultRecipe(), []);

  const handleSave = async (recipeData: Partial<RecipeInput>) => {
    setLoading(true);
    
    try {
      const createData: Omit<RecipeInput, 'id'> = {
        ...recipeData,
        title: recipeData.title!,
        ingredients: recipeData.ingredients!,
        servings: recipeData.servings!,
        description: recipeData.description!,
        category: recipeData.category!,
        diet_types: recipeData.diet_types || [],
        cooking_methods: recipeData.cooking_methods || [],
        dish_types: recipeData.dish_types || [],
        proteins: recipeData.proteins || [],
        occasions: recipeData.occasions || [],
        characteristics: recipeData.characteristics || [],
        sections: recipeData.sections || [],
      };

      const { recipe: newRecipe } = await recipeService.createRecipe(createData);
      if (photo) {
        try {
          await uploadRecipeImage(newRecipe.id, photo);
        } catch (error) {
          // The recipe itself is saved, and its page offers to add a photo
          console.error("Failed to upload photo:", error);
          toast.error(t("imageUpload.uploadFailed"), {
            description: t("imageUpload.uploadFailedAfterSave"),
          });
        }
      }
      queryClient.invalidateQueries({ queryKey: recipeKeys.all });
      setDirty(false);

      // Navigate to the newly created recipe's detail page
      router.push(`/recipes/${newRecipe.id}`);
    } catch (error) {
      console.error("Failed to create recipe:", error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    if (!confirmDiscard()) return;
    router.push("/recipes");
  };

  if (authLoading) {
    return <PageLoading />;
  }

  if (!user) {
    return null;
  }

  return (
    <PageWrapper>
      <PageHeader
        title={t('addNewRecipe')}
        backButtonText={t('backToRecipes')}
        onBackClick={handleCancel}
        className="mb-4 sm:mb-6"
      />

      <RecipeEditForm
        recipe={initialRecipe}
        onSave={handleSave}
        loading={loading}
        includeChat={true}
        onCancel={handleCancel}
        onDirtyChange={setFormDirty}
        conversationId={conversationId}
        conversationStore={conversationStore}
        conversationGreetingContext="recipe-builder"
        showNutrition={false}
        enableChatReset
        photoField={
          <RecipePhotoField
            photo={photo}
            onPhotoChange={setPhoto}
            disabled={loading}
          />
        }
      />
    </PageWrapper>
  );
}
