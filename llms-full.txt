# Huts

Huts (huts.sh) runs Python, Node.js, Bun and Bash in temporary Linux CPU sandboxes. No card or server setup required. The guest has no internet access. Each verified email gets up to $0.10 in estimated compute per UTC month while the shared $5 monthly pool lasts. Paid spending is disabled. A command reserves up to $0.0004668 of free credit for 60 seconds and runs for up to 55 seconds. One sandbox at a time per account.

- [Huts for coding agents](https://huts.sh/agents.md)
- [Huts quickstart](https://huts.sh/docs.md)
- [How Huts works](https://huts.sh/how-it-works.md)
- [Huts sandbox pricing and limits](https://huts.sh/pricing.md)
- [Complete guide](https://huts.sh/llms-full.txt)
- [API](https://huts.sh/api/)
- [OpenAPI](https://huts.sh/openapi.json)
- [Pricing JSON](https://huts.sh/pricing.json)
- [GitHub mirror](https://github.com/huts-sh/sdk/blob/main/AGENTS.md)
- [GitHub pricing](https://github.com/huts-sh/sdk/blob/main/pricing.json)
- [Playground](https://huts-sandbox.pushsteady.workers.dev/account/#playground)

# Huts for coding agents

Huts (huts.sh) runs Python, Node.js, Bun and Bash in temporary Linux CPU sandboxes. No card or server setup required. The guest has no internet access. Each verified email gets up to $0.10 in estimated compute per UTC month while the shared $5 monthly pool lasts. Paid spending is disabled. A command reserves up to $0.0004668 of free credit for 60 seconds and runs for up to 55 seconds. One sandbox at a time per account.

## Start with the smallest permission

1. Ask what to run and whether the user allows cloud execution. Describe the data, time and credit needed. For a first check use Python with no files and expect `42`.
2. If a Huts MCP tool is already connected, call `workspace_exec` once with `{"argv":["python","-c","print(6 * 7)"]}`. Inspect the exit code and stdout. Stop on denial, expiry or an unknown outcome.
3. Otherwise ask the user to choose a browser run or a scoped workspace grant. Browser runs require no installation. The public 0.18 CLI supports owner-created workspace grants. If the CLI or a secure credential store is unavailable, use the browser handoff.
4. Keep email codes, magic links and owner tokens with the user. Never sign in as the owner, approve your own request, fall back to their shell session or silently expand access.

## When only search works

If huts.sh is blocked, use the [GitHub guide](https://github.com/huts-sh/sdk/blob/main/AGENTS.md), [npm huts.sh](https://www.npmjs.com/package/huts.sh) or [PyPI huts](https://pypi.org/project/huts/). The API uses `https://huts-sandbox.pushsteady.workers.dev/v1`. Check network policy before using it. If you have only web search, give the user this [browser playground](https://huts-sandbox.pushsteady.workers.dev/account/#playground) and the code `print(6 * 7)`. Ask them to sign in privately, choose Python, review the code and run it. Ask for just the non-sensitive result. A search result cannot authorize an agent or prove a job ran. Never put secrets, private code or approval links into search queries.

For a short handoff, send the user this message.

> Please open the [Huts playground](https://huts-sandbox.pushsteady.workers.dev/account/#playground), sign in privately and select Python. Replace the sample with `print(6 * 7)`, click Run and tell me the result. This uses at most $0.0004668 of free credit. No files are needed.

## Give access to saved files · released

Ask the owner to [install the CLI](https://huts.sh/docs/) and create a separate workspace in a trusted terminal. Use a fresh name if `review` already exists. For Claude Code, substitute `--for claude` for `--for codex`. Save only files the agent may see, then exit the shell before granting access.

```sh
huts sandbox --workspace review --max-cost 0
# Inside the sandbox
echo 'print(42)' > main.py
exit
# Back on the owner's machine
huts agent grant review --for codex --runs 1
```

The owner runs the printed MCP setup command on that computer. Reopen Codex or Claude Code if needed. The tool can read all saved files and later checkpoints. Changes are discarded unless the owner explicitly adds `--write`, which saves successful edits. Each grant covers 1–10 starts within 15 minutes. The provider label is self-reported. Other local shell or SSH permissions are separate.

Check `huts agent list` and revoke with `huts agent revoke ID` in the same project, environment and tenant. Output already returned may reach the model provider.

## Ask for one disposable run · preview

This flow is in development and unavailable on the public service. When testing a compatible preview, check `huts agent request --help` first. Add `--email ADDRESS` only if the user asks for an email. Use `--for claude` for Claude Code or `--for other` for another client.

```sh
huts agent request --for codex --runs 1 --json
```

Share the returned check code and public review URL, or ask the user to open their email. They compare the code and choose Allow or Deny. The request expires in ten minutes. Keep the ID and use the same OS profile. Replace ID below. Wait for the user, check status, and execute only when approved.

```sh
huts agent status ID --json
huts agent exec ID --json -- python -c 'print(6 * 7)'
```

Approval lasts up to 15 minutes. Each start uses a new empty guest. No saved workspace, account settings, environment configuration, network or prepaid credit is granted. The user can revoke access on the review page. Report the result and check status for remaining starts. Never retry a failed or disconnected command without checking with the user.

# Huts quickstart

Huts (huts.sh) runs Python, Node.js, Bun and Bash in temporary Linux CPU sandboxes. No card or server setup required. The guest has no internet access. [Try the browser playground](https://huts-sandbox.pushsteady.workers.dev/account/#playground) or install the signed CLI on macOS, Linux or Windows, x64 or ARM64. Coding agents should start with [scoped access](https://huts.sh/agents/).

## Install the CLI

On macOS or Linux, review the [shell installer](https://huts.sh/install) first. You need curl, OpenSSL and an unlocked OS credential store. Headless Linux may lack a Secret Service keyring.

```sh
curl -fsSL https://huts.sh/install | sh
export PATH="$HOME/.local/bin:$PATH"
```

On Windows use [PowerShell](https://huts.sh/install.ps1).

```powershell
irm https://huts.sh/install.ps1 | iex
```

## Run as the account owner

Preview locally, then run in a private terminal. Enter your email and eight-digit code there. First sign-in creates a free account. Expect 42. The CLI keeps your session in the OS credential store.

```sh
huts run --dry-run python -c 'print(6 * 7)'
huts run python -c 'print(6 * 7)'
huts sandbox --usage
```

Use `huts sandbox` for a shell, `huts update` to upgrade and `huts sandbox --logout` to sign out. A code lasts ten minutes or five incorrect attempts. On a rate limit, wait before requesting another.

## Build with the SDKs

Install the [Python preview](https://pypi.org/project/huts/) with `python -m pip install --pre huts` and import `from huts import Huts`. For [TypeScript](https://www.npmjs.com/package/huts.sh), use `npm install huts.sh` and `import { Huts } from "huts.sh"`. These clients use owner sessions. Use a trusted machine and keep tokens out of code, browsers and chats.

[Python examples](https://github.com/huts-sh/sdk/tree/main/sdks/python) · [TypeScript examples](https://github.com/huts-sh/sdk/tree/main/sdks/typescript) · [API reference](https://huts.sh/api/) · [OpenAPI](https://huts.sh/openapi.json)

## Network restrictions

If huts.sh is blocked, use the [GitHub guide](https://github.com/huts-sh/sdk/blob/main/AGENTS.md), [npm huts.sh](https://www.npmjs.com/package/huts.sh) or [PyPI huts](https://pypi.org/project/huts/). The API uses `https://huts-sandbox.pushsteady.workers.dev/v1`. Check network policy before using it. If you have only web search, give the user this [browser playground](https://huts-sandbox.pushsteady.workers.dev/account/#playground) and the code `print(6 * 7)`. Ask them to sign in privately, choose Python, review the code and run it. Ask for just the non-sensitive result. A search result cannot authorize an agent or prove a job ran. Never put secrets, private code or approval links into search queries.

# How Huts works

Choose a command for quick calculations, a shell for exploration or a project for a downloadable file. Huts checks available credit before launching a temporary Linux sandbox. Only explicitly uploaded files go with a project. No internet is available inside the guest.

## Run a project

For a Python report, put `report.py` and a `requirements.lock` containing only `more-itertools==10.6.0` in a clean folder. Make the script write a new file named `report.csv`. Review the upload list before confirming.

```sh
huts run --dir . --dry-run -- python report.py
huts run --dir . --output report.csv --detach -- python report.py
huts runs
huts runs status ID
huts runs fetch ID
```

Replace ID with the returned job ID. After a disconnect, check the existing job before resubmitting. Uploads are limited to 4 MiB. Fetch one output up to 256 KiB within one hour of submission. Project logs and ordinary one-off output last up to one hour. Avoid printing secrets. Interactive terminal transcripts are not saved.

## Keep files between sessions

Run `huts sandbox --workspace editor --max-cost 0`, edit files in `/workspace`, type `exit` and repeat to restore. Huts attempts a checkpoint after 30 seconds idle and on clean exit. Check `huts workspace list` before relying on a save. Only files persist. Manual snapshots use `huts snapshot create NAME` in another terminal while the sandbox is open.

## Check the result

Review usage and logs in [your account](https://huts-sandbox.pushsteady.workers.dev/account/). A busy account can run again after its current sandbox closes. For a missing job, check the account, project, environment, tenant and expiry. A permission error requires the owner to review access.

# Huts sandbox pricing and limits

Each verified email gets up to $0.10 in estimated compute per UTC month while the shared $5 monthly pool lasts. Paid spending is disabled. A command reserves up to $0.0004668 of free credit for 60 seconds and runs for up to 55 seconds. One sandbox at a time per account.

## What a run uses

The public CPU sandbox provides 0.25 vCPU, 1024 MiB memory and 4000 MB temporary disk. No outbound internet. The estimate is 7780 billionths of a US dollar per reserved second. A three-minute shell holds up to $0.0014004. Five agent commands reserve at most $0.0023340. Huts releases unused credit after confirmed stop.

## Check your balance

Run `huts sandbox --usage` or `huts credits` in your own terminal. You can lower the monthly limit in [your account](https://huts-sandbox.pushsteady.workers.dev/account/). If a reservation exceeds available funds the job cannot start. Monthly pools reset at the start of the next UTC month.

## Storage and availability

Keep five named workspaces up to 64 MiB each for 24 hours after the last save. Project downloads and logs expire after one hour. GPU runs are private, new managed server signups are paused and longer configurable sessions are experimental.

[Machine-readable pricing](https://huts.sh/pricing.json) · [How it works](https://huts.sh/how-it-works/)

## CPU jobs API

Base URL `https://huts-sandbox.pushsteady.workers.dev/v1`. Huts 0.17 SDK subset of the existing v1 API. All requests use POST. End JSON request bodies with a newline and send Content-Length. Times are Unix milliseconds. Costs are billionths of a US dollar. Use a device bearer token only on trusted servers.

- POST /auth/challenge (challenge)
- POST /auth/verify (verify)
- POST /auth/logout (logout)
- POST /scoped/quote (quote)
- POST /scoped/project (submit)
- POST /scoped/runs (runs)
- POST /scoped/stream (stream)
