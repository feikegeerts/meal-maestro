import { fireEvent, render, screen } from "@testing-library/react";
import type { Recipe, RecipeInput } from "@/types/recipe";
import { FormLayoutRenderer } from "../form-layout-renderer";

const toastSuccess = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { success: toastSuccess } }));
vi.mock("@/components/chat/chat-interface", () => ({
  ChatInterface: ({
    onRecipeGenerated,
  }: {
    onRecipeGenerated: (data: unknown) => void;
  }) => (
    <button onClick={() => onRecipeGenerated({ title: "Soup" })}>answer</button>
  ),
}));

function renderLayout({ narrow }: { narrow: boolean }) {
  vi.stubGlobal("matchMedia", () => ({ matches: narrow }));
  vi.stubGlobal("scrollTo", vi.fn());
  const onAIRecipeUpdate = vi.fn();
  render(
    <FormLayoutRenderer
      includeChat
      recipe={{} as Recipe}
      memoizedFormState={{} as RecipeInput}
      onAIRecipeUpdate={onAIRecipeUpdate}
      mainSections={<input aria-label="title" />}
      extraSections={null}
      actionBar={null}
    />
  );
  return onAIRecipeUpdate;
}
const tab = (name: string) => screen.getByRole("button", { name });

describe("FormLayoutRenderer", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it("keeps what was typed when switching between assistant and form", () => {
    renderLayout({ narrow: true });
    fireEvent.click(tab("tabForm"));
    fireEvent.change(screen.getByLabelText("title"), {
      target: { value: "Stew" },
    });
    fireEvent.click(tab("tabAssistant"));
    fireEvent.click(tab("tabForm"));
    expect(screen.getByLabelText("title")).toHaveValue("Stew");
  });

  it("opens the form on a phone once the assistant filled it in", () => {
    const onAIRecipeUpdate = renderLayout({ narrow: true });
    expect(tab("tabAssistant")).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByText("answer"));

    expect(onAIRecipeUpdate).toHaveBeenCalledWith({ title: "Soup" });
    expect(tab("tabForm")).toHaveAttribute("aria-pressed", "true");
    expect(toastSuccess).toHaveBeenCalledWith("filledByAssistant");
  });

  it("does not interrupt on a desktop, where both are visible", () => {
    renderLayout({ narrow: false });
    fireEvent.click(screen.getByText("answer"));
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});
