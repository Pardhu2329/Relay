import { loadEnvConfig } from "@next/env";
import { DEMO_EMAIL, DEMO_PASSWORD, seedDemoAccount } from "../lib/demo-data";

loadEnvConfig(process.cwd());

async function main() {
  const baseUrl = process.env.APP_URL ?? "http://localhost:3000";
  console.log(`[relay] seeding demo workspace for ${baseUrl}…`);
  await seedDemoAccount(baseUrl);
  console.log("[relay] demo workspace ready");
  console.log(`[relay] email:    ${DEMO_EMAIL}`);
  console.log(`[relay] password: ${DEMO_PASSWORD}`);
  console.log("[relay] The “View live demo” button also creates a fresh guest workspace.");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("[relay] seed failed:", error);
    process.exit(1);
  });
