import { agentJson, handleAgentRequest } from "@/lib/agent-api-auth";
import { getAgentRecipeGuide } from "@/lib/agent-recipe-guide";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return handleAgentRequest(request, async ({ userId }) => agentJson(await getAgentRecipeGuide(userId)));
}
