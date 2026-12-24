const { create } = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock("openai", () => ({
  OpenAI: class {
    chat = { completions: { create } };
  },
}));

import type { OpenAI } from "openai";
import { createChatCompletion } from "../openai-service";

const messages = [{ role: "user" as const, content: "Hoi" }];
const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  { type: "function", function: { name: "update_recipe_form" } },
];

describe("createChatCompletion", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    create.mockReset().mockResolvedValue({
      choices: [{ message: { content: "Hoi!" } }],
      usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // OpenAI answers 400 to a custom temperature while reasoning is on
  it.each([
    ["without tools", undefined, undefined],
    ["with an empty tool list", [], "none" as const],
    ["with tools", tools, undefined],
  ])("turns reasoning off %s", async (_name, toolList, toolChoice) => {
    await createChatCompletion(messages, toolList, toolChoice);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ temperature: 0.9, reasoning_effort: "none" })
    );
  });

  it("leaves out tools and tool_choice when there are no tools", async () => {
    await createChatCompletion(messages, [], "none");

    const request = create.mock.calls[0][0];
    expect(request.tools).toBeUndefined();
    expect(request.tool_choice).toBeUndefined();
  });

  it("lets the model choose when tools are given", async () => {
    await createChatCompletion(messages, tools);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ tools, tool_choice: "auto" })
    );
  });
});
