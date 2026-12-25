"use client";

import type { ReactNode } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

interface CollapsibleSectionProps {
  title: string;
  /** Tells what is inside, or what has been filled in, while closed. */
  summary: ReactNode;
  children: ReactNode;
}

/** A form card for optional fields that starts closed. */
export function CollapsibleSection({
  title,
  summary,
  children,
}: CollapsibleSectionProps) {
  return (
    <Accordion
      type="single"
      collapsible
      className="rounded-xl border bg-card text-card-foreground shadow-sm"
    >
      <AccordionItem value="content">
        <AccordionTrigger className="cursor-pointer items-center px-4 py-4 hover:no-underline sm:px-6">
          <span className="min-w-0">
            <span className="block text-base font-semibold sm:text-lg">
              {title}
            </span>
            <span className="mt-0.5 block text-sm font-normal text-muted-foreground">
              {summary}
            </span>
          </span>
        </AccordionTrigger>
        <AccordionContent className="space-y-4 px-4 pb-5 pt-1 sm:px-6 sm:pb-6">
          {children}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
