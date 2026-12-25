"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react";
import Image from "next/image";
import { IMAGE_COMPRESSION_CONFIG } from "@/lib/image-compression-config";
import { uploadRecipeImage } from "@/lib/recipe-image-client";
import { useTranslations } from "next-intl";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface RecipeImageUploadProps {
  recipeId: string;
  currentImageUrl?: string | null;
  recipeTitle: string;
  onImageUpdated: (imageUrl: string | null) => void;
  className?: string;
}

export function RecipeImageUpload({
  recipeId,
  currentImageUrl,
  recipeTitle,
  onImageUpdated,
  className = ""
}: RecipeImageUploadProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const t = useTranslations("recipes.imageUpload");

  const handleFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Reset file input
    event.target.value = '';

    // Validate file type
    if (!IMAGE_COMPRESSION_CONFIG.SUPPORTED_FORMATS.includes(file.type as typeof IMAGE_COMPRESSION_CONFIG.SUPPORTED_FORMATS[number])) {
      toast.error(t("invalidFileType"), {
        description: IMAGE_COMPRESSION_CONFIG.ERROR_MESSAGES.UNSUPPORTED_FORMAT,
      });
      return;
    }

    // Validate file size
    if (file.size > IMAGE_COMPRESSION_CONFIG.MAX_FILE_SIZE_BYTES) {
      toast.error(t("fileTooLarge"), {
        description: IMAGE_COMPRESSION_CONFIG.ERROR_MESSAGES.FILE_TOO_LARGE,
      });
      return;
    }

    setIsUploading(true);

    try {
      onImageUpdated(await uploadRecipeImage(recipeId, file));

      toast.success(t("imageUploaded"), {
        description: t("imageUploadedDescription"),
      });

    } catch (error) {
      console.error('Image upload error:', error);
      toast.error(t("uploadFailed"), {
        description: error instanceof Error ? error.message : t("uploadFailed"),
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteImage = async () => {
    if (!currentImageUrl) return;

    setIsDeleting(true);

    try {
      const response = await fetch(`/api/recipes/${recipeId}/image`, {
        method: 'DELETE',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete image');
      }

      onImageUpdated(null);
      
      toast.success(t("imageRemoved"), {
        description: t("imageRemovedDescription"),
      });

    } catch (error) {
      console.error('Image deletion error:', error);
      toast.error(t("deleteFailed"), {
        description: error instanceof Error ? error.message : t("deleteFailed"),
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const isLoading = isUploading || isDeleting;

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept={IMAGE_COMPRESSION_CONFIG.SUPPORTED_FORMATS.join(',')}
        onChange={handleFileChange}
        className="hidden"
      />

      {!currentImageUrl ? (
        <button
          type="button"
          data-slot="add-photo"
          onClick={handleFileSelect}
          disabled={isLoading}
          className={cn(
            "flex h-16 w-full cursor-pointer items-center justify-center gap-2.5 border-b border-dashed bg-muted/50 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60 disabled:cursor-default lg:h-full lg:min-h-72 lg:flex-col lg:rounded-xl lg:border print:hidden",
            className
          )}
        >
          {isUploading ? (
            <Loader2 className="size-5 animate-spin lg:size-8" aria-hidden="true" />
          ) : (
            <ImagePlus className="size-5 lg:size-8" aria-hidden="true" />
          )}
          {isUploading ? t("uploading") : t("addPhoto")}
        </button>
      ) : (
        <div
          className={cn(
            "group relative h-64 overflow-hidden sm:h-80 lg:h-[600px] lg:rounded-xl lg:shadow-lg",
            className
          )}
        >
          <Image
            src={currentImageUrl}
            alt={recipeTitle}
            fill
            priority
            className="object-cover"
            sizes="(max-width: 1024px) 100vw, 50vw"
          />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon"
                className="absolute right-3 top-3 size-10 bg-black/60 text-white hover:bg-black/75"
                disabled={isLoading}
                aria-label={t("editPhoto")}
              >
                <Camera aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={handleFileSelect}>
                <Camera aria-hidden="true" />
                {t("changePhoto")}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onSelect={handleDeleteImage}
              >
                <Trash2 aria-hidden="true" />
                {t("remove")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {isLoading && (
            <div
              role="status"
              className="absolute inset-0 grid place-items-center bg-black/60 text-center text-white"
            >
              <div>
                <Loader2
                  className="mx-auto mb-2 size-8 animate-spin"
                  aria-hidden="true"
                />
                <p className="text-sm">
                  {isUploading ? t("processingImage") : t("removingImage")}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
