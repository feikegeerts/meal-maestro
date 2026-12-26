import { agentJson, agentToday, handleAgentRequest } from "@/lib/agent-api-auth";
import {
  AGENT_EDIT_MAX_BYTES,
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

    const text = await request.text();
    if (Buffer.byteLength(text) > AGENT_EDIT_MAX_BYTES) {
      return agentJson({ error: "Request body is too large" }, 413);
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return agentJson({ error: "A JSON object is required" }, 400);
    }
    const parsed = agentRecipeEditSchema.safeParse(body);
    if (!parsed.success) {
      const error = parsed.error.issues
        .map(({ path, message }) => (path.length ? `${path.join(".")}: ${message}` : message))
        .join("; ");
      return agentJson({ error }, 400);
    }

    const result = await editAgentRecipe(userId, id.data, parsed.data);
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
