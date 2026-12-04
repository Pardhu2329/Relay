import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL ?? "postgres://relay:relay@localhost:5432/relay";

const globalForDb = globalThis as unknown as {
  relaySql?: ReturnType<typeof postgres>;
};

const sql =
  globalForDb.relaySql ??
  postgres(connectionString, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.relaySql = sql;
}

export const db = drizzle(sql, { schema });
export { sql };
