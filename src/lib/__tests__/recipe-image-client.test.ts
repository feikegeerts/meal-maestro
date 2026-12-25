import { uploadRecipeImage } from "@/lib/recipe-image-client";

const compressImage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/client-image-compression", () => ({ compressImage }));

const fetchMock = vi.fn();
const respond = (ok: boolean, body: unknown) =>
  fetchMock.mockResolvedValue({ ok, json: async () => body });
const sentFile = () =>
  (fetchMock.mock.calls[0][1].body as FormData).get("image") as File;
const photo = (bytes: number) =>
  new File([new Uint8Array(bytes)], "photo.jpg", { type: "image/jpeg" });

describe("uploadRecipeImage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
    respond(true, { imageUrl: "https://images.example/photo.webp" });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends a small photo as it is and returns the new URL", async () => {
    await expect(uploadRecipeImage("recipe-1", photo(10))).resolves.toBe(
      "https://images.example/photo.webp"
    );
    expect(fetchMock.mock.calls[0][0]).toBe("/api/recipes/recipe-1/image");
    expect(compressImage).not.toHaveBeenCalled();
    expect(sentFile().size).toBe(10);
  });

  it("shrinks a large photo first", async () => {
    compressImage.mockResolvedValue({
      compressedDataUrl: `data:image/webp;base64,${btoa("small")}`,
      format: "webp",
    });
    await uploadRecipeImage("recipe-1", photo(2 * 1024 * 1024));
    expect(sentFile().type).toBe("image/webp");
    expect(sentFile().size).toBe(5);
  });

  it("sends the original when shrinking fails", async () => {
    compressImage.mockRejectedValue(new Error("no canvas"));
    await uploadRecipeImage("recipe-1", photo(2 * 1024 * 1024));
    expect(sentFile().size).toBe(2 * 1024 * 1024);
  });

  it("reports the reason when the server refuses", async () => {
    respond(false, { error: "Recipe not found" });
    await expect(uploadRecipeImage("recipe-1", photo(10))).rejects.toThrow(
      "Recipe not found"
    );
  });
});
