import { agentJson, agentToday, handleAgentRequest, parseAgentBody } from "@/lib/agent-api-auth";
import {
  agentRecipeCreateSchema,
  agentRecipeQuerySchema,
  createAgentRecipe,
  listAgentRecipes,
} from "@/lib/agent-recipe-service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return handleAgentRequest(request, async ({ userId, timeZone }) => {
    const parsed = agentRecipeQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return agentJson({ error: "Invalid query parameters", details: parsed.error.issues }, 400);
    const result = await listAgentRecipes(userId, parsed.data);
    return agentJson({ ...result, today: agentToday(timeZone), timezone: timeZone });
  });
}

export async function POST(request: Request) {
  return handleAgentRequest(request, async ({ userId }) => {
    const recipe = await parseAgentBody(request, agentRecipeCreateSchema);
    if (recipe instanceof Response) return recipe;

    const result = await createAgentRecipe(userId, recipe);
    switch (result.status) {
      case "invalid":
        return agentJson({ error: result.error }, 400);
      case "conflict":
        return agentJson({ error: "This recipe ID cannot be used; nothing was saved. Generate a new one" }, 409);
      case "exists":
        return agentJson({ success: true, created: false, recipe: result.recipe });
      case "created":
        return agentJson({ success: true, created: true, recipe: result.recipe }, 201);
    }
  });
}
