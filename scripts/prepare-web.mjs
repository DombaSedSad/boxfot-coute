import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const webRoot = resolve(projectRoot, "www");
const webFiles = [
  "index.html",
  "styles.css",
  "app.js",
  "community.js",
  "supabase-config.js",
  "manifest.webmanifest",
  "service-worker.js",
];

await rm(webRoot, { recursive: true, force: true });
await mkdir(webRoot, { recursive: true });

for (const file of webFiles) {
  await cp(resolve(projectRoot, file), resolve(webRoot, file));
}

await cp(resolve(projectRoot, "assets"), resolve(webRoot, "assets"), {
  recursive: true,
});
