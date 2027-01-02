/**
 * Stateful stand-in for `@/db`, limited to the usage tables.
 *
 * Drizzle builds the same Postgres SQL as in production, and Node's built-in
 * SQLite runs it in memory. WHERE clauses, upserts and increments are therefore
 * really executed. Tables are derived from the Drizzle schema.
 *
 * Known differences from Postgres:
 * - column defaults are not applied: an omitted column becomes NULL (or the
 *   next id for a serial key), so `created_at` stays empty;
 * - column types are not enforced; only numeric scale is imitated, on read.
 *
 * Usage: vi.mock("@/db", () => import("@/test-support/in-memory-usage-db"));
 */
import { DatabaseSync } from "node:sqlite";
import { getTableConfig } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/pg-proxy";
import { monthlyUsageSummary, usageAlertEvents } from "@/db/schema";

const tables = [monthlyUsageSummary, usageAlertEvents].map(getTableConfig);
const sqlite = new DatabaseSync(":memory:");

for (const { name, columns, primaryKeys } of tables) {
  const definitions = columns.map((column) => {
    // SQLite only generates ids for a column declared exactly like this.
    if (column.getSQLType() === "bigserial") {
      return `"${column.name}" INTEGER PRIMARY KEY`;
    }
    return `"${column.name}" ${column.getSQLType()}${column.notNull ? " NOT NULL" : ""}`;
  });
  for (const key of primaryKeys) {
    definitions.push(
      `PRIMARY KEY (${key.columns.map((column) => `"${column.name}"`).join(", ")})`,
    );
  }
  sqlite.exec(`CREATE TABLE "${name}" (${definitions.join(", ")})`);
}

// SQLite adds decimals as floats. Postgres returns total_cost as an exact
// decimal string, so round to the scale of the column when reading.
const numericScales = new Map(
  tables.flatMap(({ columns }) =>
    columns.flatMap((column) => {
      const scale = /^numeric\(\d+, ?(\d+)\)$/.exec(column.getSQLType())?.[1];
      return scale ? [[column.name, Number(scale)] as const] : [];
    }),
  ),
);

export const db = drizzle(async (query, params) => {
  const statement = sqlite.prepare(
    query.replace(/\$(\d+)/g, "?$1").replace(/\bdefault\b/g, "NULL"),
  );
  const columns = statement.columns();
  const rows = statement.all(...params).map((row) =>
    columns.map(({ name }) => {
      const scale = numericScales.get(name);
      const value = row[name];
      return scale !== undefined && value !== null
        ? Number(value).toFixed(scale)
        : value;
    }),
  );
  return { rows };
});

export function resetUsageDb(): void {
  for (const { name } of tables) {
    sqlite.exec(`DELETE FROM "${name}"`);
  }
}
