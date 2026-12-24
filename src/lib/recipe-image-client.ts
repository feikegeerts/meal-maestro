import { compressImage } from "@/lib/client-image-compression";
import { IMAGE_COMPRESSION_CONFIG } from "@/lib/image-compression-config";

function dataUrlToFile(dataUrl: string, name: string, type: string): File {
  const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (char) =>
    char.charCodeAt(0)
  );
  return new File([bytes], name, { type });
}

/** Makes phone photos small enough to send; the server compresses further. */
async function shrinkPhoto(file: File): Promise<File> {
  if (file.size <= IMAGE_COMPRESSION_CONFIG.TARGET_SIZE_KB * 1024) return file;
  try {
    const { compressedDataUrl, format } = await compressImage(file);
    return dataUrlToFile(compressedDataUrl, file.name, `image/${format}`);
  } catch {
    return file;
  }
}

/** Stores the photo of an existing recipe and returns its URL. */
export async function uploadRecipeImage(
  recipeId: string,
  file: File
): Promise<string> {
  const formData = new FormData();
  formData.append("image", await shrinkPhoto(file));

  const response = await fetch(`/api/recipes/${recipeId}/image`, {
    method: "POST",
    body: formData,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.imageUrl) {
    throw new Error(data.error || "Failed to upload image");
  }
  return data.imageUrl;
}
