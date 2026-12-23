import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { db } from "@/db";
import { recipes } from "@/db/schema";
import { and, desc, eq, ilike, or, sql, inArray, arrayOverlaps } from "drizzle-orm";
import {
  RecipeIngredient,
  RecipeSection,
  RecipesResponse,
} from "@/types/recipe";
import { toRecipeResponse } from "@/lib/recipe-response-mapper";
import { normalizeUtensils } from "@/lib/recipe-utils";
import { RecipeValidator } from "@/lib/recipe-validator";
import { recipeAccessCondition } from "@/lib/partnership-service";
import { cleanUpRecipeImages } from "@/lib/image-service";
import {
  parseBody,
  RecipePostBodySchema,
  RecipeBulkDeleteBodySchema,
  RecipeBulkPatchBodySchema,
} from "@/lib/request-schemas";

export async function GET(request: NextRequest) {
  const authResult = await requireAuth();

  if (authResult instanceof Response) {
    return authResult;
  }

  const { user } = authResult;

  try {
    const { searchParams } = new URL(request.url);

    const query = searchParams.get("query") || undefined;
    const category = searchParams.get("category") || undefined;
    const season = searchParams.get("season") || undefined;
    const cuisineParam = searchParams.get("cuisine");
    const dietTypesParam = searchParams.get("diet_types");
    const cookingMethodsParam = searchParams.get("cooking_methods");
    const dishTypesParam = searchParams.get("dish_types");
    const proteinsParam = searchParams.get("proteins");
    const occasionsParam = searchParams.get("occasions");
    const characteristicsParam = searchParams.get("characteristics");

    const cuisine = cuisineParam || undefined;
    const dietTypes = dietTypesParam
      ? dietTypesParam.split(",").map((t) => t.trim())
      : undefined;
    const cookingMethods = cookingMethodsParam
      ? cookingMethodsParam.split(",").map((t) => t.trim())
      : undefined;
    const dishTypes = dishTypesParam
      ? dishTypesParam.split(",").map((t) => t.trim())
      : undefined;
    const proteins = proteinsParam
      ? proteinsParam.split(",").map((t) => t.trim())
      : undefined;
    const occasions = occasionsParam
      ? occasionsParam.split(",").map((t) => t.trim())
      : undefined;
    const characteristics = characteristicsParam
      ? characteristicsParam.split(",").map((t) => t.trim())
      : undefined;
    // The recipe page filters and counts client-side, so return everything
    // unless the caller explicitly asks for fewer recipes.
    const requestedLimit = Number(searchParams.get("limit"));
    const limit =
      Number.isInteger(requestedLimit) && requestedLimit > 0
        ? requestedLimit
        : undefined;

    // Build WHERE conditions
    const accessCondition = await recipeAccessCondition(user.id);
    const conditions = [accessCondition];

    if (category) {
      conditions.push(sql`${recipes.category} = ${category}`);
    }

    if (season) {
      conditions.push(sql`${recipes.season} = ${season}`);
    }

    if (cuisine) {
      conditions.push(sql`${recipes.cuisine} = ${cuisine}`);
    }

    if (dietTypes && dietTypes.length > 0) {
      conditions.push(arrayOverlaps(recipes.dietTypes, dietTypes as (typeof recipes.dietTypes._.data)));
    }

    if (cookingMethods && cookingMethods.length > 0) {
      conditions.push(arrayOverlaps(recipes.cookingMethods, cookingMethods as (typeof recipes.cookingMethods._.data)));
    }

    if (dishTypes && dishTypes.length > 0) {
      conditions.push(arrayOverlaps(recipes.dishTypes, dishTypes as (typeof recipes.dishTypes._.data)));
    }

    if (proteins && proteins.length > 0) {
      conditions.push(arrayOverlaps(recipes.proteins, proteins as (typeof recipes.proteins._.data)));
    }

    if (occasions && occasions.length > 0) {
      conditions.push(arrayOverlaps(recipes.occasions, occasions as (typeof recipes.occasions._.data)));
    }

    if (characteristics && characteristics.length > 0) {
      conditions.push(arrayOverlaps(recipes.characteristics, characteristics as (typeof recipes.characteristics._.data)));
    }

    if (query) {
      const likePattern = `%${query}%`;
      const searchConditions = [
        ilike(recipes.title, likePattern),
        ilike(recipes.description, likePattern),
        ilike(recipes.reference, likePattern),
        ilike(recipes.pairingWine, likePattern),
        ilike(recipes.notes, likePattern),
        // Search ingredients JSONB array for matching names
        sql`${recipes.ingredients}::text ILIKE ${likePattern}`,
        // Search utensils text array
        sql`array_to_string(${recipes.utensils}, ',') ILIKE ${likePattern}`,
      ];

      const numericQuery = Number(query);
      if (Number.isFinite(numericQuery)) {
        searchConditions.push(eq(recipes.prepTime, numericQuery));
        searchConditions.push(eq(recipes.cookTime, numericQuery));
        searchConditions.push(eq(recipes.totalTime, numericQuery));
      }

      conditions.push(or(...searchConditions)!);
    }

    const recipesQuery = db
      .select()
      .from(recipes)
      .where(and(...conditions))
      .orderBy(desc(recipes.createdAt));
    const result = await (limit ? recipesQuery.limit(limit) : recipesQuery);

    const response: RecipesResponse = {
      recipes: result.map(toRecipeResponse),
      total: result.length,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("Unexpected error in recipes API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const authResult = await requireAuth();

  if (authResult instanceof Response) {
    return authResult;
  }

  const { user } = authResult;

  try {
    const rawBody = await request.json();
    const parsed = parseBody(RecipePostBodySchema, rawBody);
    if (!parsed.success) return parsed.error;

    const {
      title,
      ingredients,
      servings,
      description,
      category,
      cuisine,
      diet_types,
      cooking_methods,
      dish_types,
      proteins,
      occasions,
      characteristics,
      season,
      nutrition,
      sections,
      reference,
      pairing_wine,
      notes,
      utensils,
    } = parsed.data;

    const hasSections = Array.isArray(sections) && sections.length > 0;
    const bodyRecord = rawBody as Record<string, unknown>;
    const validationErrors: string[] = [];

    const normalizedReference = RecipeValidator.normalizeReference(reference, validationErrors);
    const normalizedPairingWine = RecipeValidator.normalizePairingWine(pairing_wine, validationErrors);
    const normalizedNotes = RecipeValidator.normalizeNotes(notes, validationErrors);
    const normalizedUtensils = normalizeUtensils(utensils, validationErrors) ?? [];

    const {
      prepTime: normalizedPrepTime,
      cookTime: normalizedCookTime,
      totalTime: normalizedTotalTime,
    } = RecipeValidator.normalizeTimes(bodyRecord, validationErrors);

    if ((!ingredients || ingredients.length === 0) && !hasSections) {
      return NextResponse.json(
        {
          error:
            "At least one ingredient is required unless sections are provided",
        },
        { status: 400 },
      );
    }

    if ((!description || description.trim().length === 0) && !hasSections) {
      return NextResponse.json(
        { error: "Description is required unless sections are provided" },
        { status: 400 },
      );
    }

    const ingredientsArray = Array.isArray(ingredients) ? ingredients : [];

    const ingredientError = RecipeValidator.validateIngredients(ingredientsArray as RecipeIngredient[]);
    if (ingredientError) {
      return NextResponse.json({ error: ingredientError }, { status: 400 });
    }

    // Normalize ingredient amounts and units
    const normalizedIngredients = (ingredientsArray as RecipeIngredient[]).map(RecipeValidator.normalizeIngredient);

    // Validate and normalize sections
    let normalizedSections: RecipeSection[] | undefined;
    if (hasSections) {
      const sectionErrors: string[] = [];
      normalizedSections = RecipeValidator.validateAndNormalizeSections(
        sections as RecipeSection[],
        sectionErrors,
      );

      if (sectionErrors.length > 0) {
        return NextResponse.json(
          { error: sectionErrors.join("; ") },
          { status: 400 },
        );
      }
    }

    if (validationErrors.length > 0) {
      return NextResponse.json(
        { error: validationErrors.join("; ") },
        { status: 400 },
      );
    }

    const descriptionToStore =
      description && description.trim().length > 0
        ? description
        : hasSections
          ? (normalizedSections
              ?.map((section) =>
                section.title
                  ? `${section.title}: ${section.instructions}`
                  : section.instructions,
              )
              .join("\n\n") ?? "")
          : "";

    const [recipe] = await db
      .insert(recipes)
      .values({
        title,
        ingredients: normalizedIngredients,
        sections: normalizedSections ?? [],
        servings: parseInt(String(servings)),
        description: descriptionToStore,
        reference:
          normalizedReference && normalizedReference.length > 0
            ? normalizedReference
            : null,
        prepTime: (normalizedPrepTime as number) ?? null,
        cookTime: (normalizedCookTime as number) ?? null,
        totalTime: (normalizedTotalTime as number) ?? null,
        pairingWine:
          normalizedPairingWine && normalizedPairingWine.length > 0
            ? normalizedPairingWine
            : null,
        notes:
          normalizedNotes && normalizedNotes.trim().length > 0
            ? normalizedNotes.trim()
            : null,
        utensils: normalizedUtensils,
        category,
        cuisine,
        dietTypes: diet_types || [],
        cookingMethods: cooking_methods || [],
        dishTypes: dish_types || [],
        proteins: proteins || [],
        occasions: occasions || [],
        characteristics: characteristics || [],
        season,
        nutrition: nutrition ?? null,
        userId: user.id,
      })
      .returning();

    return NextResponse.json(
      { recipe: toRecipeResponse(recipe), success: true },
      { status: 201 },
    );
  } catch (error) {
    console.error("Unexpected error in recipe creation:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const authResult = await requireAuth();

  if (authResult instanceof Response) {
    return authResult;
  }

  const { user } = authResult;

  try {
    const parsed = parseBody(RecipeBulkDeleteBodySchema, await request.json());
    if (!parsed.success) return parsed.error;

    const { ids } = parsed.data;

    const accessCondition = await recipeAccessCondition(user.id);
    const deletedRecipes = await db
      .delete(recipes)
      .where(and(accessCondition, inArray(recipes.id, ids)))
      .returning({
        id: recipes.id,
        imageUrl: recipes.imageUrl,
        userId: recipes.userId,
      });

    await cleanUpRecipeImages(deletedRecipes);

    return NextResponse.json({
      success: true,
      deletedCount: deletedRecipes.length,
      deletedIds: deletedRecipes.map((r) => r.id),
    });
  } catch (error) {
    console.error("Unexpected error in bulk delete:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const authResult = await requireAuth();

  if (authResult instanceof Response) {
    return authResult;
  }

  const { user } = authResult;

  try {
    const parsed = parseBody(RecipeBulkPatchBodySchema, await request.json());
    if (!parsed.success) return parsed.error;

    const { ids, action, date } = parsed.data;

    if (action === "mark_as_eaten") {
      const dateToUse = date ?? new Date().toISOString();
      const accessCondition = await recipeAccessCondition(user.id);
      const updatedRecipes = await db
        .update(recipes)
        .set({ lastEaten: new Date(dateToUse) })
        .where(and(accessCondition, inArray(recipes.id, ids)))
        .returning({ id: recipes.id });

      return NextResponse.json({
        success: true,
        updatedCount: updatedRecipes.length,
        updatedIds: updatedRecipes.map((r) => r.id),
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Unexpected error in bulk update:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
