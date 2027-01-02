import { Fragment, type ReactNode } from "react";
import type { FormattedSpan } from "@/lib/formatted-text";

function renderSpan({ text, bold, italic }: FormattedSpan): ReactNode {
  const content = italic ? <em>{text}</em> : text;
  return bold ? <strong>{content}</strong> : content;
}

interface FormattedTextProps {
  spans: FormattedSpan[];
  /** Turn off inside a button, where a link is not allowed. */
  withLinks?: boolean;
}

export function FormattedText({ spans, withLinks = true }: FormattedTextProps) {
  return spans.map((span, index) => {
    const { link } = span;
    if (!link) return <Fragment key={index}>{renderSpan(span)}</Fragment>;

    // A link with differently formatted words is still one link
    if (spans[index - 1]?.link === link) return null;
    const label = spans
      .filter((other) => other.link === link)
      .map((other, part) => (
        <Fragment key={part}>{renderSpan(other)}</Fragment>
      ));

    return withLinks ? (
      <a
        key={index}
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-4 [overflow-wrap:anywhere]"
      >
        {label}
      </a>
    ) : (
      <span key={index} className="[overflow-wrap:anywhere]">
        {label}
      </span>
    );
  });
}
