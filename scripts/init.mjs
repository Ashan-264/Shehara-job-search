import { existsSync, copyFileSync } from "node:fs";
if (!existsSync("src/lib/personal.ts"))
  copyFileSync("templates/personal.ts", "src/lib/personal.ts");
