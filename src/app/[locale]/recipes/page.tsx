"use client";

import { useEffect, useRef } from "react";
import { ChefHat, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/app/i18n/routing";
import { useRecipeColumns } from "@/components/recipes/recipe-columns";
import { RecipeDataTable } from "@/components/recipes/recipe-data-table";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/ui/page-loading";
import { PageWrapper } from "@/components/ui/page-wrapper";
import { useAuth } from "@/lib/auth-context";
import { useRecipesQuery } from "@/lib/hooks/use-recipes-query";

export default function RecipesPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const hasRedirected = useRef(false);
  const t = useTranslations("recipes");
  const { columns } = useRecipeColumns();

  useEffect(() => {
    if (!loading && !user && !hasRedirected.current) {
      hasRedirected.current = true;
      router.replace("/login?redirectTo=/recipes");
    }
  }, [loading, user, router]);

  const {
    data,
    isLoading: recipesLoading,
    isError,
    error,
    refetch,
  } = useRecipesQuery();

  const recipes = data?.recipes ?? [];

  if (loading) {
    return <PageLoading />;
  }

  if (!user) {
    return null;
  }

  const isEmpty = !recipesLoading && recipes.length === 0 && !isError;

  return (
    <PageWrapper>
      <div className="mb-4 flex items-center justify-between gap-3 pt-1 sm:mb-5 sm:pt-3">
        <h1 className="text-2xl sm:text-3xl">{t("title")}</h1>
        <Button asChild className="h-10">
          <Link href="/recipes/add" aria-label={t("addRecipe")}>
            <Plus aria-hidden="true" />
            <span className="sm:hidden">{t("addRecipeShort")}</span>
            <span className="hidden sm:inline">{t("addRecipe")}</span>
          </Link>
        </Button>
      </div>

      {isError && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-destructive/20 bg-destructive/10 p-4"
        >
          <p className="text-destructive">
            {error instanceof Error ? error.message : t("loadError")}
          </p>
          <Button
            variant="link"
            onClick={() => refetch()}
            className="mt-2 h-auto p-0 text-destructive hover:text-destructive/80"
          >
            {t("tryAgain")}
          </Button>
        </div>
      )}

      {isEmpty ? (
        <div className="rounded-xl border border-dashed px-4 py-14 text-center">
          <ChefHat
            className="mx-auto mb-4 size-12 text-primary"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <h2 className="mb-2 text-xl">{t("noRecipes")}</h2>
          <p className="mb-6 text-muted-foreground">
            {t("noRecipesDescription")}
          </p>
          <Button asChild className="h-11">
            <Link href="/recipes/add">
              <Plus aria-hidden="true" />
              {t("addFirstRecipe")}
            </Link>
          </Button>
        </div>
      ) : (
        (recipesLoading || recipes.length > 0) && (
          <RecipeDataTable
            columns={columns}
            data={recipes}
            loading={recipesLoading}
            onRefresh={() => refetch()}
          />
        )
      )}
    </PageWrapper>
  );
}
