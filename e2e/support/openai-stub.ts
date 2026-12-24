// Local stand-in for the OpenAI Chat Completions API, so E2E tests cost nothing
// and always get the same answer. It rejects the same invalid requests as the
// real API does for the current model.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const replies = JSON.parse(
  readFileSync(new URL("../fixtures/ai-replies.json", import.meta.url), "utf8"),
);

interface ChatRequest {
  model: string;
  messages: Array<{ role: string; content: unknown }>;
  tools?: unknown[];
  reasoning_effort?: string;
  temperature?: number;
}

function findProblem(request: ChatRequest): string | null {
  if (request.reasoning_effort === "none") return null;
  if ((request.temperature ?? 1) !== 1) {
    return `Unsupported value: 'temperature' does not support ${request.temperature} with this model. Only the default (1) value is supported.`;
  }
  if (request.tools?.length) {
    return "Function tools with reasoning_effort are not supported for this model in /v1/chat/completions.";
  }
  return null;
}

function answer(request: ChatRequest) {
  if (request.tools?.length) {
    return {
      role: "assistant",
      content: null,
      tool_calls: [
        {
          id: "call_e2e",
          type: "function",
          function: {
            name: "update_recipe_form",
            arguments: JSON.stringify(replies.recipe),
          },
        },
      ],
    };
  }
  const isNutrition = String(request.messages[0]?.content).includes(
    "nutrition analyst",
  );
  return {
    role: "assistant",
    content: isNutrition ? JSON.stringify(replies.nutrition) : replies.reply,
  };
}

createServer(async (request, response) => {
  const send = (status: number, body: unknown) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
  };
  if (request.url !== "/v1/chat/completions") return send(200, { ok: true });

  let body = "";
  for await (const chunk of request) body += chunk;
  const chatRequest = JSON.parse(body) as ChatRequest;

  const problem = findProblem(chatRequest);
  if (problem) {
    return send(400, {
      error: { message: problem, type: "invalid_request_error" },
    });
  }
  send(200, {
    id: "chatcmpl-e2e",
    object: "chat.completion",
    created: 0,
    model: chatRequest.model,
    choices: [{ index: 0, finish_reason: "stop", message: answer(chatRequest) }],
    usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
  });
}).listen(Number(process.argv[2]), "127.0.0.1");
