import {
  getPlainText,
  parseFormattedText,
  processFormattedInstructions,
} from "../formatted-text";
import { processInstructions } from "../utils";

describe("parseFormattedText", () => {
  it("parses bold, italic and links", () => {
    expect(
      parseFormattedText("Add **salt**, *stir* and [read](https://example.com).")
    ).toEqual([
      { text: "Add " },
      { text: "salt", bold: true },
      { text: ", " },
      { text: "stir", italic: true },
      { text: " and " },
      { text: "read", link: { href: "https://example.com" } },
      { text: "." },
    ]);
  });

  it("parses nested formatting", () => {
    expect(parseFormattedText("***both***")).toEqual([
      { text: "both", bold: true, italic: true },
    ]);
    const nested = [
      { text: "a ", bold: true },
      { text: "b", bold: true, italic: true },
    ];
    expect(parseFormattedText("**a *b***")).toEqual(nested);
    expect(parseFormattedText("***b* a**")).toEqual([
      { text: "b", bold: true, italic: true },
      { text: " a", bold: true },
    ]);
  });

  it("combines formatting with links", () => {
    const spans = parseFormattedText("**[a *b*](http://example.com/x_(y)*z*)**");
    expect(spans).toEqual([
      {
        text: "a ",
        bold: true,
        link: { href: "http://example.com/x_(y)*z*" },
      },
      {
        text: "b",
        bold: true,
        italic: true,
        link: { href: "http://example.com/x_(y)*z*" },
      },
    ]);
    expect(spans[0].link).toBe(spans[1].link);
  });

  it.each([
    "2 * 3 eggs",
    "2 * 3 eggs * 4",
    "20*30*5 cm",
    "salt*",
    "salt* and pepper*",
    "salt*, pepper* and *optional",
    "salt (*) and pepper (*)",
    "* salt * pepper",
    "salt** and pepper**",
    "**salt*",
    "*salt**",
    "**salt",
    "salt**",
    "****salt****",
    "****",
    "***",
    "** salt **",
    "[optional]",
    "[optional] (see below)",
    "[optional](see below)",
    "[](https://example.com)",
    "[a](https://example.com",
    "[a] (https://example.com)",
    "https://example.com",
    "# Title",
    "- item",
    "_salt_ and `code` and ~~old~~",
    "![image](/a.png)",
    "<b>salt</b> &amp; <script>alert(1)</script>",
  ])("keeps %j literal", (text) => {
    expect(parseFormattedText(text)).toEqual([{ text }]);
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "java\tscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:x",
    "file:///etc/passwd",
    "mailto:a@example.com",
    "//example.com",
    "/recipes",
    "example.com",
    "https:example.com",
    "https://",
  ])("does not make a link of %j", (address) => {
    const text = `[a](${address})`;
    expect(parseFormattedText(text)).toEqual([{ text }]);
  });

  it("does not put a link inside a link", () => {
    expect(
      parseFormattedText("[[a](https://a.example)](https://b.example)")
    ).toEqual([
      { text: "[a](https://a.example)", link: { href: "https://b.example" } },
    ]);
  });

  it("keeps an unmatched marker next to valid formatting", () => {
    expect(parseFormattedText("salt* and **pepper**")).toEqual([
      { text: "salt* and " },
      { text: "pepper", bold: true },
    ]);
  });
});

describe("processFormattedInstructions", () => {
  it.each([
    "",
    "   ",
    "Mix.",
    "1. Heat 2 * 3 eggs\nA note*\n2. Add salt* [optional]",
    "Chop the onions\n\n  Fry them*  \nServe",
    "Heat the oven! Stir. Bake for 10 min until done (*). Serve at once",
    "heat the oven well. bake until golden brown. serve",
    "1. Only one step. With two sentences.",
  ])("splits plain text %j as before", (text) => {
    const before = processInstructions(text);
    const after = processFormattedInstructions(text);

    expect(after.isStepFormat).toBe(before.isStepFormat);
    expect(after.steps).toEqual(before.steps.map((step) => [{ text: step }]));
    expect(after.descriptiveText).toEqual(
      before.descriptiveText?.map((line) => [{ text: line }])
    );
  });

  it("formats numbered steps and the text around them", () => {
    expect(
      processFormattedInstructions("1. **Heat**\n*A note*\n2. Serve")
    ).toEqual({
      isStepFormat: true,
      steps: [[{ text: "Heat", bold: true }], [{ text: "Serve" }]],
      descriptiveText: [[{ text: "A note", italic: true }]],
    });
  });

  it("does not continue formatting on the next line", () => {
    const { steps } = processFormattedInstructions("Add **salt\nand** stir");
    expect(steps).toEqual([[{ text: "Add **salt" }], [{ text: "and** stir" }]]);
  });

  it("splits a paragraph into the same sentences with formatting", () => {
    const plain = "Heat the oven. Combine the flour! Bake until golden.";
    const { steps } = processFormattedInstructions(
      "Heat the **oven. *Combine* the** flour! [Bake](https://example.com) until golden."
    );

    expect(steps.map(getPlainText)).toEqual(processInstructions(plain).steps);
    expect(steps[0]).toEqual([
      { text: "Heat the " },
      { text: "oven.", bold: true },
    ]);
    expect(steps[1]).toEqual([
      { text: "Combine", bold: true, italic: true },
      { text: " the", bold: true },
      { text: " flour." },
    ]);
  });
});
