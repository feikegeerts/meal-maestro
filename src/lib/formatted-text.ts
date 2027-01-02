import { UrlDetector } from "@/lib/url-detector";
import { processInstructions } from "@/lib/utils";

/**
 * The small part of markdown that recipe instructions support: **bold**,
 * *italic* and [links](https://example.com). Everything else is plain text.
 *
 * The rules are stricter than regular markdown, so that text written before
 * formatting existed ("2 * 3 eggs", "20*30*5 cm", "salt*") stays as it is.
 * Formatting never continues on the next line.
 */
export type EmphasisType = "bold" | "italic";

/** Where the markers of one piece of formatting are in the source text. */
export interface FormatMark {
  type: EmphasisType | "link";
  openStart: number;
  contentStart: number;
  contentEnd: number;
  closeEnd: number;
  href?: string;
}

export interface FormattedSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  /** Spans of the same link share one object. */
  link?: { href: string };
}

export interface FormattedInstructions {
  isStepFormat: boolean;
  steps: FormattedSpan[][];
  descriptiveText?: FormattedSpan[][];
}

/** `[label](address)`; both may contain one level of their own brackets. */
export const LINK_SOURCE =
  /\[((?:[^[\]\n]|\[[^[\]\n]*\])*)\]\(((?:[^\s()]|\([^\s()]*\))*)\)/.source;

export const isWordCharacter = (character: string | undefined): boolean =>
  character !== undefined && /[\p{L}\p{N}\p{M}]/u.test(character);

/** Whether formatted text may begin, or end, with this character. */
export const canStartContent = (character: string | undefined): boolean =>
  character !== undefined && !/[\s.,;:!?)\]}]/.test(character);
export const canEndContent = (character: string | undefined): boolean =>
  character !== undefined && !/[\s([{]/.test(character);

export const isSafeLink = (address: string): boolean =>
  /^https?:\/\//i.test(address) && UrlDetector.isValidUrl(address);

/** How many asterisks of an opening and a closing run belong together. */
function getSharedMarkerLength(opening: number, closing: number): number {
  if (opening === 3 && closing === 3) return 1;
  if (opening === closing || opening === 3) return closing;
  return closing === 3 ? opening : 0;
}

/** Finds all formatting in a single line of text. */
export function findFormatMarks(
  line: string,
  start = 0,
  end = line.length,
  allowLinks = true
): FormatMark[] {
  const marks: FormatMark[] = [];
  const openRuns: Array<{ start: number; length: number }> = [];
  const characterAt = (index: number) =>
    index >= start && index < end ? line[index] : undefined;
  const linkPattern = new RegExp(LINK_SOURCE, "y");

  let index = start;
  while (index < end) {
    if (allowLinks && line[index] === "[") {
      linkPattern.lastIndex = index;
      const match = linkPattern.exec(line);
      if (match && match[1].trim() && isSafeLink(match[2])) {
        const contentStart = index + 1;
        const contentEnd = contentStart + match[1].length;
        const closeEnd = index + match[0].length;
        marks.push(
          {
            type: "link",
            openStart: index,
            contentStart,
            contentEnd,
            closeEnd,
            href: match[2],
          },
          ...findFormatMarks(line, contentStart, contentEnd, false)
        );
        index = closeEnd;
        continue;
      }
    }

    if (line[index] !== "*") {
      index++;
      continue;
    }

    let runStart = index;
    while (characterAt(index) === "*") index++;
    if (index - runStart > 3) continue;

    const before = characterAt(runStart - 1);
    const after = characterAt(index);
    if (canEndContent(before) && !isWordCharacter(after)) {
      // Nearest opening run first; unmatched runs in between stay literal
      for (let i = openRuns.length - 1; i >= 0 && runStart < index; ) {
        const opening = openRuns[i];
        const length = getSharedMarkerLength(opening.length, index - runStart);
        if (length === 0) {
          i--;
          continue;
        }
        const contentStart = opening.start + opening.length;
        marks.push({
          type: length === 2 ? "bold" : "italic",
          openStart: contentStart - length,
          contentStart,
          contentEnd: runStart,
          closeEnd: runStart + length,
        });
        opening.length -= length;
        runStart += length;
        openRuns.length = opening.length > 0 ? i + 1 : i;
        i = openRuns.length - 1;
      }
    }
    if (runStart < index && canStartContent(after) && !isWordCharacter(before)) {
      openRuns.push({ start: runStart, length: index - runStart });
    }
  }

  return marks;
}

/** Turns a single line into pieces of text with their formatting. */
export function parseFormattedText(line: string): FormattedSpan[] {
  const markers = findFormatMarks(line)
    .flatMap((mark) => {
      const link = mark.href === undefined ? undefined : { href: mark.href };
      return [
        { ...mark, link, from: mark.openStart, to: mark.contentStart, step: 1 },
        { ...mark, link, from: mark.contentEnd, to: mark.closeEnd, step: -1 },
      ];
    })
    .sort((a, b) => a.from - b.from);

  const spans: FormattedSpan[] = [];
  const depth = { bold: 0, italic: 0 };
  let link: FormattedSpan["link"];
  let position = 0;
  const addTextUntil = (end: number) => {
    if (end <= position) return;
    spans.push({
      text: line.slice(position, end),
      ...(depth.bold > 0 && { bold: true }),
      ...(depth.italic > 0 && { italic: true }),
      ...(link && { link }),
    });
  };

  for (const marker of markers) {
    addTextUntil(marker.from);
    position = marker.to;
    if (marker.type === "link") link = marker.step > 0 ? marker.link : undefined;
    else depth[marker.type] += marker.step;
  }
  addTextUntil(line.length);
  return spans;
}

export const getPlainText = (spans: FormattedSpan[]): string =>
  spans.map((span) => span.text).join("");

function sliceSpans(
  spans: FormattedSpan[],
  start: number,
  end: number
): FormattedSpan[] {
  let offset = 0;
  return spans.flatMap((span) => {
    const text = span.text.slice(
      Math.max(0, start - offset),
      Math.max(0, end - offset)
    );
    offset += span.text.length;
    return text ? [{ ...span, text }] : [];
  });
}

/**
 * Splits instructions into steps with `processInstructions` and adds the
 * formatting. Lines are parsed one by one. A single paragraph is split on its
 * visible text, so that formatting does not influence where a sentence ends
 * and may cover more than one sentence.
 */
export function processFormattedInstructions(
  instructions: string
): FormattedInstructions {
  const source = instructions.trim();

  if (source.includes("\n")) {
    const { isStepFormat, steps, descriptiveText } =
      processInstructions(source);
    return {
      isStepFormat,
      steps: steps.map(parseFormattedText),
      descriptiveText: descriptiveText?.map(parseFormattedText),
    };
  }

  const spans = parseFormattedText(source);
  const plainText = getPlainText(spans);
  const { isStepFormat, steps } = processInstructions(plainText);
  let position = 0;

  return {
    isStepFormat,
    steps: steps.map((step) => {
      // Splitting can replace the punctuation at the end by a period
      const sentence = step.replace(/\.$/, "");
      const start = plainText.indexOf(sentence, position);
      position = start + sentence.length;
      if (sentence === step) return sliceSpans(spans, start, position);
      if (plainText[position] === ".") {
        return sliceSpans(spans, start, ++position);
      }
      const sentenceSpans = sliceSpans(spans, start, position);
      const { text, ...format } = sentenceSpans[sentenceSpans.length - 1];
      return Object.keys(format).length > 0
        ? [...sentenceSpans, { text: "." }]
        : [...sentenceSpans.slice(0, -1), { text: `${text}.` }];
    }),
  };
}
