#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "[cloudflare-preflight] working directory: $ROOT"

node --input-type=module <<'NODE'
import fs from "node:fs";

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const requiredFiles = [
  "wrangler.toml",
  "bun.lock",
  "vite.config.ts",
  "src/routes/index.tsx",
  "src/server.ts",
];

if (pkg.name !== "lyme-disease-dashboard") {
  throw new Error(`Unexpected package.json: name=${pkg.name ?? "(missing)"}`);
}
if (pkg.scripts?.build !== "bash scripts/cloudflare-preflight.sh && vite build") {
  throw new Error(`Unexpected build script: ${pkg.scripts?.build ?? "(missing)"}`);
}
if (!pkg.scripts?.deploy || !pkg.devDependencies?.vite) {
  throw new Error("package.json is not the expected React/TanStack Worker project manifest");
}

for (const file of requiredFiles) {
  if (!fs.existsSync(file)) throw new Error(`Missing required project file: ${file}`);
}

console.log(`[cloudflare-preflight] package: ${pkg.name}`);
console.log(`[cloudflare-preflight] build script: ${pkg.scripts.build}`);
console.log("[cloudflare-preflight] root manifest and required app files are present");
NODE
