import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
}

/**
 * The Meal Maestro mark: an m whose last leg is a bookmark ribbon.
 * Colours come from the --logo-* tokens, so it follows the active theme.
 * It always sits next to the name or a title, hence decorative.
 * The box has as much room above the letter as the ribbon hangs below it, so
 * `items-center` lines up the middle of the letter with the text.
 */
export function Logo({ className }: LogoProps) {
  return (
    <svg
      viewBox="99 58 314 358"
      aria-hidden="true"
      focusable="false"
      className={cn("w-auto shrink-0", className)}
    >
      <path
        fill="var(--logo-fold)"
        d="M276.3 121.2A96 96 0 0 0 252.9 136.6L287 203.1H291A26 26 0 0 1 310.1 178A119 119 0 0 0 276.3 121.2Z"
      />
      <path
        fill="var(--logo-ribbon)"
        d="M275.3 121.6A96 96 0 0 1 413 208.1L413 410.1Q413 416.1 408.7 411.9L380.6 384.6Q378 382.1 375.4 384.6L347.3 411.9Q343 416.1 343 410.1L343 203.1A26 26 0 0 0 309.2 178.3A118 118 0 0 0 275.3 121.6Z"
      />
      <path
        fill="var(--logo-letter)"
        d="M99 208.1A96 96 0 0 1 291 208.1V350.1A12 12 0 0 1 279 362.1H233A12 12 0 0 1 221 350.1V203.1A26 26 0 0 0 169 203.1V350.1A12 12 0 0 1 157 362.1H111A12 12 0 0 1 99 350.1Z"
      />
    </svg>
  );
}
