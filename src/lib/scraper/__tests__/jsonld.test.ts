import { extractFromJsonLd } from "../strategies/jsonld";

function extract(recipe: Record<string, unknown>) {
  const json = JSON.stringify({ "@type": "Recipe", name: "Test", ...recipe });
  return extractFromJsonLd(
    `<script type="application/ld+json">${json}</script>`
  ).data;
}

describe("servings from recipeYield", () => {
  it.each([
    [6, 6],
    ["6", 6],
    ["8 servings", 8],
    ["Voor 4 personen", 4],
    ["4-6 personen", 4],
    [["4"], 4],
    [["4", "4 personen"], 4],
    [["24 koekjes", "6 personen"], 6],
    [["1200 gram", "8"], 8],
    [{ "@type": "QuantitativeValue", value: 5 }, 5],
  ])("reads %j as %i", (recipeYield, servings) => {
    expect(extract({ recipeYield })?.servings).toBe(servings);
  });

  it.each([[undefined], ["een bakplaat"], [[]], [0], ["1200 gram"]])(
    "reports nothing for %j",
    (recipeYield) => {
      expect(extract({ recipeYield })?.servings).toBeUndefined();
    }
  );
});

describe("steps from recipeInstructions", () => {
  it("keeps the steps inside sections, with the section name as heading", () => {
    const recipeInstructions = [
      {
        "@type": "HowToSection",
        name: "Saus",
        itemListElement: [
          { "@type": "HowToStep", text: "Fruit de ui." },
          { "@type": "HowToStep", text: "Voeg tomaat toe." },
        ],
      },
      { "@type": "HowToSection", itemListElement: ["Kook de pasta."] },
      { "@type": "HowToStep", text: "Serveer." },
    ];
    expect(extract({ recipeInstructions })?.description).toBe(
      "Saus:\n\nFruit de ui.\n\nVoeg tomaat toe.\n\nKook de pasta.\n\nServeer."
    );
  });

  it("reads steps split into directions once, without the step name", () => {
    const recipeInstructions = [
      {
        "@type": "HowToStep",
        name: "Stap 1",
        itemListElement: [{ "@type": "HowToDirection", text: "Verwarm de oven." }],
      },
    ];
    expect(extract({ recipeInstructions })?.description).toBe("Verwarm de oven.");
  });

  it("accepts a single object, plain text and steps with only a name", () => {
    expect(
      extract({
        recipeInstructions: {
          "@type": "ItemList",
          itemListElement: [{ "@type": "HowToStep", name: "Bak alles." }],
        },
      })?.description
    ).toBe("Bak alles.");
    expect(extract({ recipeInstructions: "Meng en bak." })?.description).toBe(
      "Meng en bak."
    );
    expect(extract({ recipeInstructions: [] })?.description).toBeUndefined();
  });
});

describe("image", () => {
  it.each([
    ["https://x.nl/a.jpg"],
    [["https://x.nl/a.jpg", "https://x.nl/b.jpg"]],
    [{ "@type": "ImageObject", url: "https://x.nl/a.jpg" }],
    [[{ "@type": "ImageObject", url: "https://x.nl/a.jpg" }]],
  ])("reads %j", (image) => {
    expect(extract({ image })?.image).toBe("https://x.nl/a.jpg");
  });
});
