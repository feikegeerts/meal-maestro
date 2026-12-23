/**
 * Converts an ISO 8601 duration as used in recipe JSON-LD ("PT1H30M") to whole
 * minutes. Returns undefined when it is missing, zero or not parseable.
 */
export function parseDurationToMinutes(
  duration: string | undefined
): number | undefined {
  const match = duration
    ?.trim()
    .match(
      /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i
    );
  if (!match) return undefined;

  const [days, hours, minutes, seconds] = match
    .slice(1)
    .map((part) => Number(part ?? 0));
  const total = Math.round(days * 1440 + hours * 60 + minutes + seconds / 60);
  return total > 0 ? total : undefined;
}

export function extractTitleFromUrl(url: string): string | null {
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname;
    const segments = pathname.split("/").filter((s) => s.length > 0);
    const lastSegment = segments[segments.length - 1];

    if (!lastSegment || lastSegment.length < 5) {
      return null;
    }

    let title = lastSegment
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (l) => l.toUpperCase())
      .trim();

    title = title.replace(/\.(html?|php|aspx?)$/i, "");

    if (/^[A-Z]-[A-Z]\d+/.test(title) || title.length < 8) {
      return null;
    }

    return title;
  } catch {
    return null;
  }
}
