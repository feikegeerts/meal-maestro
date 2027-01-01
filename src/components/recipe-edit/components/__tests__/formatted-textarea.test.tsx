import { useState } from "react";
import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InstructionsSection } from "../instructions-section";
import { SectionsSection } from "../sections-section";
import type { RecipeSection } from "@/types/recipe";

function MainInstructions({ initial = "", loading = false }) {
  const [value, setValue] = useState(initial);
  return (
    <InstructionsSection
      description={value}
      onDescriptionChange={setValue}
      loading={loading}
    />
  );
}

function SectionInstructions({ initial = "", loading = false }) {
  const [sections, setSections] = useState<RecipeSection[]>([
    { id: "section-1", title: "Prep", ingredients: [], instructions: initial },
  ]);
  return (
    <SectionsSection
      sections={sections}
      onChange={setSections}
      onAddSection={vi.fn()}
      disabled={loading}
    />
  );
}

const field = (name: string) =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name });
const button = (type: string) =>
  screen.getByRole("button", { name: `formatting.${type}` });

describe.each([
  ["main instructions", MainInstructions, "instructions"],
  ["section instructions", SectionInstructions, "sectionInstructions"],
])("formatting toolbar for %s", (_name, Editor, label) => {
  it("formats the selection and removes the formatting again", async () => {
    const user = userEvent.setup();
    render(<Editor initial="Add salt" />);
    const textarea = field(label);
    textarea.setSelectionRange(4, 8);

    await user.click(button("bold"));
    expect(textarea).toHaveValue("Add **salt**");
    expect(textarea).toHaveFocus();
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([6, 10]);

    await user.click(button("bold"));
    expect(textarea).toHaveValue("Add salt");
  });

  it("continues typing between inserted markers", async () => {
    const user = userEvent.setup();
    render(<Editor />);
    await user.click(field(label));
    await user.click(button("italic"));
    await user.keyboard("stir");
    expect(field(label)).toHaveValue("*stir*");
  });

  it("works with the keyboard", async () => {
    const user = userEvent.setup();
    render(<Editor initial="salt" />);
    field(label).setSelectionRange(0, 4);
    button("link").focus();
    await user.keyboard("{Enter}");
    expect(field(label)).toHaveValue("[salt](https://)");
    expect(field(label)).toHaveFocus();
  });

  it("does not take the focus, which would close the keyboard", () => {
    render(<Editor />);
    for (const type of ["bold", "italic", "link"]) {
      const mouseDown = createEvent.mouseDown(button(type));
      fireEvent(button(type), mouseDown);
      expect(mouseDown.defaultPrevented).toBe(true);
    }
  });

  it("is disabled together with the field", () => {
    render(<Editor loading />);
    expect(field(label)).toBeDisabled();
    for (const type of ["bold", "italic", "link"]) {
      expect(button(type)).toBeDisabled();
    }
  });
});

describe("keyboard undo", () => {
  afterEach(() => {
    Reflect.deleteProperty(document, "execCommand");
  });

  it("changes the text through the browser's own editing command", () => {
    const execCommand = vi.fn(() => true);
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: execCommand,
    });
    render(<MainInstructions initial="salt" />);
    field("instructions").setSelectionRange(0, 4);
    fireEvent.click(button("bold"));
    expect(execCommand).toHaveBeenCalledExactlyOnceWith(
      "insertText",
      false,
      "**salt**"
    );
  });
});
