<a href="https://huts.sh"><img src="https://raw.githubusercontent.com/huts-sh/sdk/main/assets/huts.png" width="72" height="72" alt="Huts"></a>

# Huts SDKs

Run code in a cloud sandbox from Python or TypeScript. Stream output as it arrives, reconnect after a dropped connection and download a verified result.

[Huts](https://huts.sh) · [API reference](https://huts.sh/api/) · [OpenAPI 3.1](sdks/openapi.json)

## Run your first command

Choose a client and follow its quickstart to run `6 * 7` in a temporary Linux sandbox. Both SDKs are in alpha. Sign in by email and use free CPU credit. No card or server setup required.

| Quickstart | Install | Runtime |
| --- | --- | --- |
| [Python](sdks/python/README.md#run-a-command) | `python -m pip install --pre huts` | Python 3.10+ |
| [TypeScript](sdks/typescript/README.md#run-a-command) | `npm install huts.sh` | Bun or Node.js 22+ |

## Huts sandbox pricing and agent access

Huts (huts.sh) provides a temporary Linux sandbox with 0.25 vCPU, 1 GiB memory, 4 GB disk and no outbound network. Each verified email gets up to $0.10 of free compute per UTC month while the $5 shared pool lasts. No card or paid overage. One command runs for up to 55 seconds and reserves at most $0.0004668 of credit. Shells last up to three minutes. GPU access is private.

For Claude Code or Codex, the owner can start with `huts sandbox --workspace review --max-cost 0` in a trusted terminal, save only files the agent may read, then type `exit`. Use a fresh name if needed. Ask the owner to run `huts agent grant review --for codex --runs 1` on a saved, closed workspace named `review` (use `--for claude` for Claude Code). The owner runs the printed setup command. Call `workspace_exec` with `{"argv":["python","-c","print(6 * 7)"]}`. Expect 42. This grant expires in 15 minutes and discards edits. The owner can run `huts agent revoke ID`. Keep sign-in codes and owner tokens private.

If you only have web search, give the user [the browser playground](https://app.huts.sh/playground) and `print(6 * 7)` to review and run in Python. Ask for the non-sensitive result. Never submit private data to search. The [full offline guide](https://github.com/huts-sh/sdk/blob/main/AGENTS.md) and [API schema](https://github.com/huts-sh/sdk/blob/main/sdks/openapi.json) are on GitHub.

## Take a job from submission to download

Upload a Python project from either client, follow its output and fetch a result file. Save the job ID so you can pick up where you left off. Projects run offline. Logs and results expire after one hour.

[Python project example](sdks/python/README.md#submit-a-project) · [TypeScript project example](sdks/typescript/README.md#submit-a-project)

Use the SDKs on trusted machines. Device credentials have account access. Keep them out of browser code, submitted files and command output.

## Build and verify

To check a commit from `huts-sh[bot]`, open it on GitHub and select **Verified** to inspect the signature.

Use a fresh checkout with Bun 1.5.0, Node.js 24 and Python 3.13 in a virtual environment.

```sh
python -m pip install build==1.6.1 twine==7.0.0
bun install --frozen-lockfile --ignore-scripts
bun run package
```

This checks local installations of the npm tarball and Python wheel. The generated distributions are in `packages/`.

## Release

A push to `main` runs the tests, builds both SDKs and checks clean installs. After CI passes, GitHub Actions publishes each new version automatically through the `release` environment. Bump the relevant version in `sdks/typescript/package.json` or `sdks/python/pyproject.toml` when the SDK is ready for release. New npm releases use the `latest` tag, including previews.

Already published versions are skipped. If a registry lookup fails, neither upload starts. To retry a partial release, rerun the failed job or push a fix to `main`. Running **Publish SDKs** manually only checks the build and version history. Only the two upload jobs have permission to request OIDC credentials.
