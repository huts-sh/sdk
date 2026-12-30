import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

// All first-party destinations require an explicit origin. Do not trust suffix matches.
const huts = new Set(["huts.sh", "app.huts.sh", "api.huts.sh", "get.huts.sh"]);
const references = new Set([
  "github.com",
  "raw.githubusercontent.com",
  "www.npmjs.com",
  "registry.npmjs.org",
  "pypi.org",
]);
const namespaces = new Set([
  "http://www.w3.org/2000/svg",
  "http://www.sitemaps.org/schemas/sitemap/0.9",
  "http://scripts.sil.org/OFL",
]);
export function checkUrls(
  file: string,
  text = readFileSync(file, "utf8"),
  extra: string[] = [],
) {
  const clean = text.replaceAll("\\/", "/").replaceAll("\\.", ".");
  for (const match of clean.matchAll(
    /(?:\b(?:https?|wss?):|(?<=[("'=]))\/\/([^\s/'"`<>?#)\\]+)/gi,
  )) {
    const [url, host] = match;
    if (
      url.startsWith("https://") &&
      (huts.has(host) || references.has(host) || extra.includes(host))
    )
      continue;
    if (url === "wss://api.huts.sh") continue;
    if (
      [...namespaces].some(
        (ns) => clean.startsWith(ns, match.index) && ns.startsWith(url + "/"),
      )
    )
      continue;
    throw Error(
      "Unapproved public URL in " + file + " near character " + match.index,
    );
  }
}
export function checkSdk() {
  const read = (name: string) => readFileSync("sdks/" + name, "utf8");
  assert.deepEqual(JSON.parse(read("openapi.json")).servers, [
    { url: "https://api.huts.sh/v1" },
  ]);
  assert.match(
    read("python/src/huts/__init__.py"),
    /^_HOST = "api\.huts\.sh"$/m,
  );
  assert.match(
    read("typescript/src/index.ts"),
    /^const endpoint = "https:\/\/api\.huts\.sh\/v1";$/m,
  );
  for (const file of [
    "openapi.json",
    "python/README.md",
    "python/pyproject.toml",
    "python/src/huts/__init__.py",
    "typescript/README.md",
    "typescript/package.json",
    "typescript/src/index.ts",
    "typescript/src/archive.ts",
  ])
    checkUrls("sdks/" + file);
}
