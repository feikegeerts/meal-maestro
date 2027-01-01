import { toggleFormat, type FormatType } from "../formatted-text-editing";

/** Text with the selection between `<` and `>`, or the cursor at `|`. */
function press(marked: string, type: FormatType): string {
  const text = marked.replace(/[<>|]/g, "");
  const cursor = marked.indexOf("|");
  const selection =
    cursor >= 0
      ? { start: cursor, end: cursor }
      : { start: marked.indexOf("<"), end: marked.indexOf(">") - 1 };
  const edit = toggleFormat(text, selection, type);
  if (!edit) return marked;

  const result =
    text.slice(0, edit.start) + edit.replacement + text.slice(edit.end);
  const { start, end } = edit.selection;
  return start === end
    ? `${result.slice(0, start)}|${result.slice(start)}`
    : `${result.slice(0, start)}<${result.slice(start, end)}>${result.slice(end)}`;
}

describe("toggleFormat", () => {
  it.each<[FormatType, string, string]>([
    ["bold", "Add <salt> now", "Add **<salt>** now"],
    ["italic", "Add <salt> now", "Add *<salt>* now"],
    ["italic", "Add **<salt>** now", "Add ***<salt>*** now"],
    ["bold", "Add *<salt>* now", "Add ***<salt>*** now"],
  ])("adds %s and removes it again: %s", (type, before, after) => {
    expect(press(before, type)).toBe(after);
    expect(press(after, type)).toBe(before);
  });

  it("leaves spaces outside the markers and completes words", () => {
    expect(press("Add< salt >now", "bold")).toBe("Add **<salt>** now");
    expect(press("Add sa<lt and pep>per", "bold")).toBe(
      "Add **<salt and pepper>**"
    );
    expect(press("Add <  > now", "bold")).toBe("Add <  > now");
  });

  it("removes formatting when the markers are selected too", () => {
    expect(press("Add <**salt**> now", "bold")).toBe("Add <salt> now");
  });

  it("removes formatting from a part", () => {
    expect(press("**salt <and> pepper**", "bold")).toBe(
      "**salt** <and> **pepper**"
    );
  });

  it("extends existing formatting", () => {
    expect(press("<**salt** and pepper>", "bold")).toBe(
      "**<salt and pepper>**"
    );
  });

  it("formats lines separately and skips step numbers", () => {
    const before = "<1. Mix\n\n2. Bake it>";
    const after = "1. **<Mix**\n\n2. **Bake it>**";
    expect(press(before, "bold")).toBe(after);
    expect(press(after, "bold")).toBe("1. <Mix\n\n2. Bake it>");
  });

  it.each<[FormatType, string, string]>([
    ["bold", "Add | now", "Add **|** now"],
    ["italic", "Add | now", "Add *|* now"],
    ["italic", "Add **|** now", "Add ***|*** now"],
    ["link", "Add | now", "Add [|](https://) now"],
  ])("inserts empty %s markers and removes them: %s", (type, before, after) => {
    expect(press(before, type)).toBe(after);
    expect(press(after, type)).toBe(before);
  });

  it("removes the formatting around the cursor", () => {
    expect(press("1. Mix\n2. Add **sa|lt**", "bold")).toBe(
      "1. Mix\n2. Add sa|lt"
    );
    expect(press("See [this| page](https://example.com)", "link")).toBe(
      "See this| page"
    );
  });

  it("makes a link and selects the address that is missing", () => {
    const linked = "See [this page](<https://>) now";
    expect(press("See <this page> now", "link")).toBe(linked);
    expect(press(linked, "link")).toBe("See this page| now");
  });

  it("uses a selected address and asks for the label", () => {
    expect(press("See <https://example.com/a>", "link")).toBe(
      "See [|](https://example.com/a)"
    );
  });

  it("keeps a link within one line", () => {
    expect(press("1. <Mix\n2. Bake>", "link")).toBe(
      "1. [Mix](<https://>)\n2. Bake"
    );
  });

  it("does not put markers inside an address", () => {
    expect(press("See [a](https://<example>.com)", "bold")).toBe(
      "See **<[a](https://example.com)>**"
    );
  });
});
