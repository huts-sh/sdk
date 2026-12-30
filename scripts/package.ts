import { $ } from "bun"
import { mkdirSync, existsSync } from "node:fs"
import assert from "node:assert/strict"
import {checkUrls,checkSdk} from "./public-urls.ts"
checkSdk()
for (const file of ["README.md","AGENTS.md","llms.txt","llms-full.txt","pricing.json"]) checkUrls(file)
const pkg = await Bun.file("sdks/typescript/package.json").json()
const spec = await Bun.file("sdks/openapi.json").json()

assert.equal(pkg.name, "huts.sh")
assert.equal(pkg.repository.url, "git+https://github.com/huts-sh/sdk.git")
const pyproject = Bun.TOML.parse(await Bun.file("sdks/python/pyproject.toml").text()) as {project:{name:string,urls:{Source:string}}}
assert.equal(pyproject.project.name, "huts")
assert.equal(pkg.repository.url, "git+" + pyproject.project.urls.Source + ".git")
assert.ok(spec.paths["/scoped/runs"].post)
if (existsSync("packages")) throw Error("Build in a clean checkout without a packages directory")
for (const dir of ["packages/npm", "packages/pypi", "target/consumer"]) mkdirSync(dir, {recursive:true})
await $`bun --bun tsc -p sdks/typescript/tsconfig.json`
await $`bun scripts/stage-sdk.ts`
await $`cd target/sdk/typescript && bun pm pack --ignore-scripts --destination ../../../packages/npm`
await $`python -m build --outdir packages/pypi sdks/python`
await $`python -m twine check --strict packages/pypi/*`
await $`python -m pip install --no-deps --no-index --target target/consumer packages/pypi/*.whl`
await $`cd target/consumer && python -c "from huts import Huts, new_job_id; assert len(new_job_id()) == 32 and hasattr(Huts, 'follow')"`
await Bun.write("target/consumer/package.json", JSON.stringify({private:true,type:"module"}))
await Bun.write("target/consumer/check.ts", `import { Huts, newJobId } from "huts.sh"
if (newJobId().length !== 32 || typeof Huts.prototype.follow !== "function") throw Error("Invalid SDK")
`)
await $`cd target/consumer && npm install --offline --ignore-scripts --no-audit --no-fund ../../packages/npm/*.tgz && node --experimental-strip-types check.ts`
await $`npm publish ./packages/npm/*.tgz --ignore-scripts --tag latest --access public --dry-run`
