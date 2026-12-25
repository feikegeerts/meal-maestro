import { fireEvent, render } from "@testing-library/react";
import type { Recipe } from "@/types/recipe";
import { RecipeCover } from "../recipe-cover";

const photo = "https://pub-test.r2.dev/user-1/recipe-1/1.webp";
const recipe = {
  id: "recipe-1",
  title: "Linzensoep",
  image_url: photo,
  tags: [],
} as unknown as Recipe;

describe("RecipeCover", () => {
  // Safari drops full-size photos from memory and reloads them on every visit
  it("loads a small version instead of the original photo", () => {
    const { container } = render(<RecipeCover recipe={recipe} sizes="56px" />);
    const image = container.querySelector("img")!;

    expect(image).toHaveAttribute("sizes", "56px");
    const candidates = image.getAttribute("srcset")!.split(", ");
    expect(candidates.length).toBeGreaterThan(1);
    for (const candidate of candidates) {
      expect(candidate).toMatch(/^\/_next\/image\?/);
      expect(candidate).toContain(encodeURIComponent(photo));
    }
  });

  it("shows the illustration when the photo cannot be loaded", () => {
    const { container } = render(<RecipeCover recipe={recipe} sizes="56px" />);

    fireEvent.error(container.querySelector("img")!);

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).toBeInTheDocument();
  });
});
