import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { preference, generate } from "../src/lib/upgrades";

const job = JSON.parse(
  readFileSync(join(process.env.RUNNER_TEMP!, "dashboard.json"), "utf8"),
);
const config = preference.parse(job.config);
writeFileSync(
  "src/app/preferences.json",
  JSON.stringify(config, null, 2) + "\n",
);
writeFileSync("src/app/dashboard-rules.ts", generate(config));
