import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

loadEnvConfig(process.cwd());

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local first.");
  }

  const client = postgres(connectionString, { max: 1 });
  const db = drizzle(client);
  console.log("[relay] applying migrations…");
  await migrate(db, { migrationsFolder: "drizzle" });
  await client.end();
  console.log("[relay] migrations applied");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("[relay] migration failed:", error);
    process.exit(1);
  });
