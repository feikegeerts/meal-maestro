import { agentJson, agentToday, handleAgentRequest, parseAgentBody } from "@/lib/agent-api-auth";
import {
  agentRecipeEditSchema,
  agentRecipeIdSchema,
  editAgentRecipe,
  getAgentRecipe,
} from "@/lib/agent-recipe-service";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleAgentRequest(request, async ({ userId, timeZone }) => {
    const parsed = agentRecipeIdSchema.safeParse((await params).id);
    if (!parsed.success) return agentJson({ error: "Invalid recipe ID" }, 400);
    const recipe = await getAgentRecipe(userId, parsed.data);
    if (!recipe) return agentJson({ error: "Recipe not found" }, 404);
    return agentJson({ recipe, today: agentToday(timeZone), timezone: timeZone });
  });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleAgentRequest(request, async ({ userId }) => {
    const id = agentRecipeIdSchema.safeParse((await params).id);
    if (!id.success) return agentJson({ error: "Invalid recipe ID" }, 400);

    const edit = await parseAgentBody(request, agentRecipeEditSchema);
    if (edit instanceof Response) return edit;

    const result = await editAgentRecipe(userId, id.data, edit);
    switch (result.status) {
      case "invalid":
        return agentJson({ error: result.error }, 400);
      case "not_found":
        return agentJson({ error: "Recipe not found" }, 404);
      case "conflict":
        return agentJson({
          error: "The recipe changed since it was read; nothing was saved. Read it again before editing",
        }, 409);
      case "updated":
        return agentJson({ success: true, recipe: result.recipe });
    }
  });
}
