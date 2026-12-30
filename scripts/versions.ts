import { appendFileSync } from "node:fs"
import assert from "node:assert/strict"

type Registry = "npm" | "pypi"

// Huts uses X.Y.Z with optional alpha, beta or release candidate numbers.
// Reject unknown syntax instead of risking a downgrade of the default install.
function comparable(registry: Registry, version: string): string {
  const match = registry === "npm"
    ? /^(\d+\.\d+\.\d+)(?:-(alpha|beta|rc)\.(\d+))?$/.exec(version)
    : /^(\d+\.\d+\.\d+)(?:(a|b|rc)(\d+))?$/.exec(version)
  if (!match) throw Error("Unexpected " + registry + " version " + version)
  const [, core, stage, number] = match
  const label = stage === "a" ? "alpha" : stage === "b" ? "beta" : stage
  return stage ? core + "-" + label + "." + number : core
}

export function shouldPublish(registry: Registry, version: string, metadata: unknown): boolean {
  const data = metadata as {name?: string, info?: {name?: string}, versions?: object, releases?: object}
  const npm = registry === "npm"
  assert(npm ? data.name === "huts.sh" : data.info?.name === "huts", "Unexpected registry package")
  const history = npm ? data.versions : data.releases
  assert(history && typeof history === "object" && !Array.isArray(history), "Invalid version history")
  const published = Object.keys(history).filter(v => !(npm && v === "0.0.0-stage"))
  assert(published.length > 0, "Empty version history")
  const candidate = comparable(registry, version)
  if (published.includes(version)) return false
  for (const seen of published) {
    if (Bun.semver.order(candidate, comparable(registry, seen)) <= 0) {
      throw Error("Refusing to release " + registry + " " + version + " after " + seen)
    }
  }
  return true
}

async function metadata(url: string) {
  const res = await fetch(url, {redirect:"error", headers:{"Cache-Control":"no-cache"}, signal:AbortSignal.timeout(20000)})
  if (!res.ok) throw Error("Version lookup failed for " + url + " (HTTP " + res.status + ")")
  return res.json()
}

if (import.meta.main) {
  const js = await Bun.file("sdks/typescript/package.json").json()
  const py = Bun.TOML.parse(await Bun.file("sdks/python/pyproject.toml").text()) as {project:{version:string}}
  const [npm, pypi] = await Promise.all([
    metadata("https://registry.npmjs.org/huts.sh"),
    metadata("https://pypi.org/pypi/huts/json")
  ])
  const plan = {
    npm: shouldPublish("npm", js.version, npm),
    pypi: shouldPublish("pypi", py.project.version, pypi)
  }
  console.log("huts.sh", js.version, plan.npm ? "new" : "already published")
  console.log("huts", py.project.version, plan.pypi ? "new" : "already published")
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, "npm=" + plan.npm + "\npypi=" + plan.pypi + "\n")
  }
}
