"use client";

import { useRef, type ComponentProps, type RefObject } from "react";
import { Bold, Italic, Link } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  toggleFormat,
  type FormatType,
  type TextEdit,
} from "@/lib/formatted-text-editing";

const FORMATS = [
  { type: "bold", icon: Bold },
  { type: "italic", icon: Italic },
  { type: "link", icon: Link },
] as const;

function applyEdit(textarea: HTMLTextAreaElement, edit: TextEdit) {
  const { start, end, replacement, selection } = edit;
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(start, end);

  // Deprecated, but the only way to change text that keyboard undo can revert
  const isApplied =
    typeof document.execCommand === "function" &&
    (replacement
      ? document.execCommand("insertText", false, replacement)
      : document.execCommand("delete"));
  if (!isApplied) {
    textarea.setRangeText(replacement, start, end, "end");
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }

  textarea.setSelectionRange(selection.start, selection.end);
}

type FormattedTextareaProps = Omit<ComponentProps<"textarea">, "ref"> & {
  id: string;
  ref?: RefObject<HTMLTextAreaElement | null>;
};

/** A plain text field with buttons that add or remove markdown formatting. */
export function FormattedTextarea({
  ref,
  id,
  disabled,
  ...props
}: FormattedTextareaProps) {
  const t = useTranslations("recipeForm");
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = ref ?? ownRef;

  const handleFormat = (type: FormatType) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const { value, selectionStart, selectionEnd } = textarea;
    const edit = toggleFormat(
      value,
      { start: selectionStart, end: selectionEnd },
      type
    );
    if (edit) applyEdit(textarea, edit);
    else textarea.focus();
  };

  return (
    <div>
      {/* Stays in view while a long text scrolls behind the keyboard */}
      <div
        role="group"
        aria-label={t("formatting.label")}
        className="sticky top-0 z-10 flex gap-1 bg-card pb-1"
      >
        {FORMATS.map(({ type, icon: Icon }) => (
          <Button
            key={type}
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={t(`formatting.${type}`)}
            title={t(`formatting.${type}`)}
            aria-controls={id}
            disabled={disabled}
            // Keeps the focus, and with it the on-screen keyboard, in the field
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => handleFormat(type)}
          >
            <Icon aria-hidden="true" />
          </Button>
        ))}
      </div>
      <Textarea ref={textareaRef} id={id} disabled={disabled} {...props} />
    </div>
  );
}
