/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { validateImageFile } from "@/lib/file-utils";
import { IMAGE_COMPRESSION_CONFIG } from "@/lib/image-compression-config";

interface RecipePhotoFieldProps {
  photo: File | null;
  onPhotoChange: (photo: File | null) => void;
  disabled?: boolean;
}

/** Picks a photo for a recipe that does not exist yet; saving uploads it. */
export function RecipePhotoField({
  photo,
  onPhotoChange,
  disabled = false,
}: RecipePhotoFieldProps) {
  const t = useTranslations("recipes.imageUpload");
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
      setPreviewUrl(null);
    };
  }, [photo]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const { isValid } = validateImageFile(file);
    if (!isValid) {
      toast.error(
        t(
          file.size > IMAGE_COMPRESSION_CONFIG.MAX_FILE_SIZE_BYTES
            ? "fileTooLarge"
            : "invalidFileType"
        )
      );
      return;
    }
    onPhotoChange(file);
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_COMPRESSION_CONFIG.SUPPORTED_FORMATS.join(",")}
        onChange={handleFileChange}
        aria-label={t("addPhoto")}
        className="hidden"
      />
      <button
        type="button"
        data-slot="photo-field"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        aria-label={previewUrl ? t("changePhoto") : undefined}
        className="flex w-full cursor-pointer items-center justify-center gap-2.5 overflow-hidden rounded-lg border border-dashed bg-muted/40 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 disabled:cursor-default disabled:opacity-50"
      >
        {previewUrl ? (
          <img
            src={previewUrl}
            alt=""
            className="h-44 w-full object-cover sm:h-56"
          />
        ) : (
          <span className="flex h-16 items-center gap-2.5">
            <ImagePlus className="size-5" aria-hidden="true" />
            {t("addPhoto")}
          </span>
        )}
      </button>
      {previewUrl && (
        <Button
          type="button"
          size="icon"
          className="absolute right-2 top-2 size-10 bg-black/60 text-white hover:bg-black/75"
          disabled={disabled}
          onClick={() => onPhotoChange(null)}
          aria-label={t("remove")}
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
