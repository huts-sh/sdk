// Stage the public SDK separately from the private repository package.
import { chmodSync, copyFileSync } from "node:fs";
const root = "target/sdk/typescript";
for (const file of ["package.json", "README.md"]) {
  copyFileSync("sdks/typescript/" + file, root + "/" + file);
}
// A release built with a private umask must still work when a different
// user runs the installed package, for example in a container.
for (const file of [
  "package.json",
  "README.md",
  "dist/index.js",
  "dist/index.d.ts",
  "dist/archive.js",
  "dist/archive.d.ts",
]) {
  chmodSync(root + "/" + file, 0o644);
}
