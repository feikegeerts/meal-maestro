// @vitest-environment node
const send = vi.hoisted(() => vi.fn());

vi.mock("@aws-sdk/client-s3", () => {
  class Command {
    constructor(public input: object) {}
  }
  return {
    S3Client: class {
      send = send;
    },
    PutObjectCommand: Command,
    DeleteObjectCommand: Command,
    CopyObjectCommand: Command,
    HeadObjectCommand: Command,
  };
});

import { cleanUpRecipeImages } from "../image-service";

const deletedKeys = () => send.mock.calls.map(([command]) => command.input.Key);

describe("cleanUpRecipeImages", () => {
  beforeEach(() => {
    send.mockReset().mockResolvedValue({});
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubEnv("R2_ENDPOINT", "https://r2.test");
    vi.stubEnv("R2_ACCESS_KEY_ID", "key");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret");
    vi.stubEnv("R2_PUBLIC_URL", "https://images.test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("deletes only images stored under the recipe owner", async () => {
    await cleanUpRecipeImages([
      { imageUrl: "https://images.test/user-1/r-1/1.webp", userId: "user-1" },
      { imageUrl: null, userId: "user-1" },
      { imageUrl: "https://images.test/user-2/r-2/1.webp", userId: "user-1" },
      { imageUrl: "https://elsewhere.test/photo.jpg", userId: "user-1" },
      { imageUrl: "https://images.test/user-2/r-3/1.webp", userId: "user-2" },
    ]);

    expect(deletedKeys()).toEqual(["user-1/r-1/1.webp", "user-2/r-3/1.webp"]);
  });

  it("never throws when storage is unavailable or not configured", async () => {
    const image = { imageUrl: "https://images.test/user-1/r-1/1.webp", userId: "user-1" };

    send.mockRejectedValue(new Error("R2 down"));
    await expect(cleanUpRecipeImages([image])).resolves.toBeUndefined();

    vi.stubEnv("R2_ENDPOINT", "");
    await expect(cleanUpRecipeImages([image])).resolves.toBeUndefined();
  });

  it("needs no storage configuration when there are no images", async () => {
    vi.stubEnv("R2_ENDPOINT", "");

    await cleanUpRecipeImages([{ imageUrl: null, userId: "user-1" }]);

    expect(console.warn).not.toHaveBeenCalled();
  });
});
