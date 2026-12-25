import { agentJson, handleAgentRequest } from "@/lib/agent-api-auth";
import {
  agentShoppingCheckSchema,
  agentShoppingItemIdSchema,
  checkAgentShoppingItem,
} from "@/lib/agent-shopping-list-service";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleAgentRequest(request, async ({ userId }) => {
    const id = agentShoppingItemIdSchema.safeParse((await params).id);
    if (!id.success) return agentJson({ error: "Invalid shopping list item ID" }, 400);
    const parsed = agentShoppingCheckSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return agentJson({ error: "Expected only checked (true or false)" }, 400);
    const item = await checkAgentShoppingItem(userId, id.data, parsed.data.checked);
    if (!item) return agentJson({ error: "Shopping list item not found" }, 404);
    return agentJson({ success: true, item });
  });
}
