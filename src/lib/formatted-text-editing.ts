import {
  LINK_SOURCE,
  canEndContent,
  canStartContent,
  findFormatMarks,
  isSafeLink,
  isWordCharacter,
  type EmphasisType,
  type FormatMark,
} from "@/lib/formatted-text";

export type FormatType = EmphasisType | "link";

interface Range {
  start: number;
  end: number;
}

/** One replacement in the text, and what should be selected after it. */
export interface TextEdit extends Range {
  replacement: string;
  selection: Range;
}

interface Change {
  at: number;
  remove: number;
  insert: string;
}

const MARKERS: Record<EmphasisType, string> = { bold: "**", italic: "*" };
const LINK_PLACEHOLDER = "https://";

/** Combines the changes into one replacement, so that one undo reverts it. */
function createEdit(
  text: string,
  changes: Change[],
  selection: Range
): TextEdit | null {
  if (changes.length === 0) return null;
  const sorted = [...changes].sort((a, b) => a.at - b.at);
  const start = sorted[0].at;
  let end = start;
  let replacement = "";
  for (const change of sorted) {
    replacement += text.slice(end, change.at) + change.insert;
    end = Math.max(end, change.at + change.remove);
  }

  // A selection starts after a marker at its start and ends before one at its end
  const move = (position: number, isStart: boolean) =>
    sorted.reduce((moved, { at, remove, insert }) => {
      if (at > position || (at === position && !isStart)) return moved;
      return moved + insert.length - Math.min(remove, position - at);
    }, position);

  return {
    start,
    end,
    replacement,
    selection: { start: move(selection.start, true), end: move(selection.end, false) },
  };
}

const removeMarkers = (mark: FormatMark): Change[] => [
  {
    at: mark.openStart,
    remove: mark.contentStart - mark.openStart,
    insert: "",
  },
  { at: mark.contentEnd, remove: mark.closeEnd - mark.contentEnd, insert: "" },
];

const addMarkers = (range: Range, marker: string): Change[] => [
  { at: range.start, remove: 0, insert: marker },
  { at: range.end, remove: 0, insert: marker },
];

/** The parts of the selection on each line, without step numbers and spaces. */
function getSelectedLines(
  text: string,
  selection: Range
): Array<Range & { lineStart: number; line: string }> {
  let lineStart = 0;
  return text.split("\n").flatMap((line) => {
    const offset = lineStart;
    lineStart += line.length + 1;

    const textStart = /^\s*(?:\d+\.\s+)?/.exec(line)![0].length;
    let start = Math.max(selection.start - offset, textStart);
    let end = Math.min(selection.end - offset, line.length);
    while (start < end && /\s/.test(line[start])) start++;
    while (end > start && /\s/.test(line[end - 1])) end--;
    return start < end ? [{ start, end, lineStart: offset, line }] : [];
  });
}

/** Expands the range so that it never covers only half of other formatting. */
function expandRange(
  line: string,
  range: Range,
  marks: FormatMark[],
  wholeWords: boolean
): Range {
  let { start, end } = range;
  let previous: Range;
  do {
    previous = { start, end };
    for (const mark of marks) {
      // Asterisks right next to each other would be read as one marker
      const isAdjacent =
        mark.type !== "link" &&
        wholeWords &&
        (end === mark.openStart || start === mark.closeEnd);
      const isApart = end <= mark.openStart || start >= mark.closeEnd;
      const isInside = start >= mark.contentStart && end <= mark.contentEnd;
      if ((isApart && !isAdjacent) || isInside) continue;
      start = Math.min(start, mark.openStart);
      end = Math.max(end, mark.closeEnd);
    }
    while (wholeWords && isWordCharacter(line[start - 1])) start--;
    while (wholeWords && isWordCharacter(line[end])) end++;
  } while (start !== previous.start || end !== previous.end);
  return { start, end };
}

/** Leaves out selected asterisks and spaces at the edges of formatted text. */
function shrinkToText(line: string, range: Range, marks: FormatMark[]): Range {
  let { start, end } = range;
  let previous: Range;
  do {
    previous = { start, end };
    for (const mark of marks) {
      if (mark.type === "link") continue;
      const { openStart, contentStart, contentEnd, closeEnd } = mark;
      if (start >= openStart && start < contentStart) start = contentStart;
      if (start >= contentEnd && start < closeEnd) start = closeEnd;
      if (end > contentEnd && end <= closeEnd) end = contentEnd;
      if (end > openStart && end <= contentStart) end = openStart;
    }
    while (start < end && /\s/.test(line[start])) start++;
    while (end > start && /\s/.test(line[end - 1])) end--;
  } while (start !== previous.start || end !== previous.end);
  return { start, end };
}

/** Shortens the range until there can be valid markers around it. */
function trimContent(line: string, { start, end }: Range): Range | null {
  while (
    start < end &&
    (!canStartContent(line[start]) || isWordCharacter(line[start - 1]))
  ) {
    start++;
  }
  while (
    end > start &&
    (!canEndContent(line[end - 1]) || isWordCharacter(line[end]))
  ) {
    end--;
  }
  return start < end ? { start, end } : null;
}

/** Whether all visible text in the range has formatting of this type. */
function isFormatted(
  line: string,
  range: Range,
  marks: FormatMark[],
  type: EmphasisType
): boolean {
  for (let i = range.start; i < range.end; i++) {
    const isVisible =
      /\S/.test(line[i]) &&
      !marks.some(
        (mark) =>
          (i >= mark.openStart && i < mark.contentStart) ||
          (i >= mark.contentEnd && i < mark.closeEnd)
      );
    const hasFormat = marks.some(
      (mark) =>
        mark.type === type && i >= mark.contentStart && i < mark.contentEnd
    );
    if (isVisible && !hasFormat) return false;
  }
  return true;
}

/** The text inside a mark that keeps its formatting when the range loses it. */
function getRemainingContent(
  line: string,
  range: Range,
  mark: FormatMark,
  others: FormatMark[]
): Range[] {
  let { start, end } = range;
  for (const other of others) {
    const isNested =
      other.openStart >= mark.contentStart && other.closeEnd <= mark.contentEnd;
    if (isNested && other.openStart < range.end && other.closeEnd > range.start) {
      start = Math.min(start, other.openStart);
      end = Math.max(end, other.closeEnd);
    }
  }
  return [
    trimContent(line, { start: mark.contentStart, end: start }),
    trimContent(line, { start: end, end: mark.contentEnd }),
  ].filter((part) => part !== null);
}

/** Inserts an empty pair of markers, or removes what surrounds the cursor. */
function toggleEmphasisAtCursor(
  text: string,
  cursor: number,
  type: EmphasisType
): TextEdit | null {
  const lineStart = text.lastIndexOf("\n", cursor - 1) + 1;
  const line = text.slice(lineStart).split("\n", 1)[0];
  const marks = findFormatMarks(line);
  let position = cursor - lineStart;

  // Inside a marker, continue from the nearby edge of the formatted text
  for (const mark of marks) {
    if (position > mark.openStart && position < mark.contentStart) {
      position = mark.contentStart;
    }
    if (position > mark.contentEnd && position < mark.closeEnd) {
      position = mark.contentEnd;
    }
  }
  const at = lineStart + position;
  const selection = { start: at, end: at };
  const moveToText = (change: Change) => ({
    ...change,
    at: change.at + lineStart,
  });

  const surrounding = marks
    .filter(
      (mark) =>
        mark.type === type &&
        position >= mark.contentStart &&
        position <= mark.contentEnd
    )
    .sort((a, b) => b.openStart - a.openStart)[0];
  if (surrounding) {
    return createEdit(
      text,
      removeMarkers(surrounding).map(moveToText),
      selection
    );
  }

  const marker = MARKERS[type];
  const before = /\**$/.exec(line.slice(0, position))![0].length;
  const after = /^\**/.exec(line.slice(position))![0].length;
  const isEmptyPair = before === after && before <= 3;
  if (isEmptyPair && (type === "bold" ? before >= 2 : before % 2 === 1)) {
    return {
      start: at - marker.length,
      end: at + marker.length,
      replacement: "",
      selection: { start: at - marker.length, end: at - marker.length },
    };
  }

  const middle = at + marker.length;
  return {
    start: at,
    end: at,
    replacement: marker + marker,
    selection: { start: middle, end: middle },
  };
}

function toggleEmphasis(
  text: string,
  selection: Range,
  type: EmphasisType
): TextEdit | null {
  const lines = getSelectedLines(text, selection).flatMap((selected) => {
    const { line, lineStart } = selected;
    const marks = findFormatMarks(line);
    const same = marks.filter((mark) => mark.type === type);
    const others = marks.filter((mark) => mark.type !== type);
    const shrunk = shrinkToText(line, selected, marks);
    if (shrunk.start >= shrunk.end) return [];
    const range = trimContent(line, expandRange(line, shrunk, others, true));
    return range ? [{ line, lineStart, marks, same, others, range }] : [];
  });
  if (lines.length === 0) return null;

  const shouldRemove = lines.every(({ line, range, marks }) =>
    isFormatted(line, range, marks, type)
  );
  const marker = MARKERS[type];

  const changes = lines.flatMap(({ line, lineStart, same, others, range }) => {
    const touching = same.filter(
      (mark) => mark.openStart <= range.end && mark.closeEnd >= range.start
    );
    const lineChanges = touching.flatMap(removeMarkers);

    if (shouldRemove) {
      // What was formatted next to the selection keeps its formatting
      for (const mark of touching) {
        for (const part of getRemainingContent(line, range, mark, others)) {
          lineChanges.push(...addMarkers(part, marker));
        }
      }
    } else {
      // Text that was partly formatted becomes one formatted piece
      lineChanges.push(
        ...addMarkers(
          {
            start: Math.min(range.start, ...touching.map((m) => m.openStart)),
            end: Math.max(range.end, ...touching.map((m) => m.closeEnd)),
          },
          marker
        )
      );
    }
    return lineChanges.map((change) => ({
      ...change,
      at: change.at + lineStart,
    }));
  });

  const first = lines[0];
  const last = lines[lines.length - 1];
  return createEdit(text, changes, {
    start: first.lineStart + first.range.start,
    end: last.lineStart + last.range.end,
  });
}

/** Also finds links that are still being typed, and have no valid address. */
function findLinks(text: string, { start, end }: Range): FormatMark[] {
  return [...text.matchAll(new RegExp(LINK_SOURCE, "g"))]
    .map((match) => ({
      type: "link" as const,
      openStart: match.index,
      contentStart: match.index + 1,
      contentEnd: match.index + 1 + match[1].length,
      closeEnd: match.index + match[0].length,
    }))
    .filter((link) => start < link.closeEnd && end > link.openStart);
}

function toggleLink(text: string, selection: Range): TextEdit | null {
  const links = findLinks(text, selection);
  if (links.length > 0) {
    return createEdit(text, links.flatMap(removeMarkers), selection);
  }

  const insertLink = (range: Range, label: string, address: string) => {
    const addressStart = range.start + label.length + 3;
    return {
      ...range,
      replacement: `[${label}](${address})`,
      // Continue with what is missing: the label, or else the address
      selection: label
        ? { start: addressStart, end: addressStart + address.length }
        : { start: range.start + 1, end: range.start + 1 },
    };
  };

  if (selection.start === selection.end) {
    return insertLink(selection, "", LINK_PLACEHOLDER);
  }

  // A link cannot continue on the next line
  const selected = getSelectedLines(text, selection)[0];
  if (!selected) return null;
  const { line, lineStart } = selected;
  const { start, end } = expandRange(
    line,
    selected,
    findFormatMarks(line),
    false
  );
  const label = line.slice(start, end);
  const range = { start: lineStart + start, end: lineStart + end };
  return isSafeLink(label)
    ? insertLink(range, "", label)
    : insertLink(range, label, LINK_PLACEHOLDER);
}

/**
 * What a toolbar button does with the selected text: add the formatting, or
 * remove it when all of the selection has it. Returns null when there is
 * nothing to change.
 */
export function toggleFormat(
  text: string,
  selection: Range,
  type: FormatType
): TextEdit | null {
  if (type === "link") return toggleLink(text, selection);
  return selection.start === selection.end
    ? toggleEmphasisAtCursor(text, selection.start, type)
    : toggleEmphasis(text, selection, type);
}
