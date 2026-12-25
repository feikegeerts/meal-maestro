import { agentJson, handleAgentRequest } from "@/lib/agent-api-auth";
import {
  addAgentShoppingItems,
  agentShoppingAddSchema,
  listAgentShoppingItems,
} from "@/lib/agent-shopping-list-service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return handleAgentRequest(request, async ({ userId }) =>
    agentJson({ items: await listAgentShoppingItems(userId) }));
}

export async function POST(request: Request) {
  return handleAgentRequest(request, async ({ userId }) => {
    const parsed = agentShoppingAddSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return agentJson({ error: "Invalid shopping list items", details: parsed.error.issues }, 400);
    const result = await addAgentShoppingItems(userId, parsed.data.items);
    return agentJson({ success: true, ...result });
  });
}
