"use client";

import { flexRender } from "@tanstack/react-table";
import type { Table as TanStackTable } from "@tanstack/react-table";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Recipe } from "@/types/recipe";
import type { RecipeTableFeatures } from "./recipe-table-config";

interface RecipeTableViewProps {
  table: TanStackTable<RecipeTableFeatures, Recipe>;
  loading?: boolean;
  onPrefetch: (recipeId: string) => void;
  onOpen: (recipeId: string) => void;
}

const ARIA_SORT = { asc: "ascending", desc: "descending" } as const;

export function RecipeTableView({
  table,
  loading = false,
  onPrefetch,
  onOpen,
}: RecipeTableViewProps) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table className="table-fixed">
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className="hover:bg-transparent">
              {headerGroup.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                return (
                  <TableHead
                    key={header.id}
                    style={{ width: header.getSize() }}
                    aria-sort={sorted ? ARIA_SORT[sorted] : undefined}
                    className="h-11 first:pl-4"
                  >
                    {flexRender(
                      header.column.columnDef.header,
                      header.getContext()
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {loading
            ? Array.from({ length: 8 }).map((_, index) => (
                <TableRow key={index}>
                  {table.getVisibleLeafColumns().map((column) => (
                    <TableCell key={column.id} className="h-15 first:pl-4">
                      <Skeleton className="h-4 w-3/4" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            : table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() ? "selected" : undefined}
                  className="group cursor-pointer"
                  onMouseEnter={() => onPrefetch(row.original.id)}
                  onClick={(event) => {
                    // The title is the real link; this makes the rest of the
                    // row a larger target for it. Menus and dialogs render
                    // elsewhere in the DOM but their clicks still bubble here.
                    const target = event.target as HTMLElement;
                    if (
                      !event.currentTarget.contains(target) ||
                      target.closest('a, button, [role="checkbox"]')
                    ) {
                      return;
                    }
                    onOpen(row.original.id);
                  }}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className="first:pl-4">
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
        </TableBody>
      </Table>
    </div>
  );
}
