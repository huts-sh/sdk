<a href="https://huts.sh"><img src="https://raw.githubusercontent.com/huts-sh/sdk/main/assets/huts.png" width="72" height="72" alt="Huts"></a>

# Huts for TypeScript

Run code in a cloud sandbox from TypeScript. Stream output as it arrives, reconnect after a dropped connection and download a verified result.

[Huts](https://huts.sh) · [API reference](https://huts.sh/api/) · [GitHub](https://github.com/huts-sh/sdk) · [Python SDK](https://pypi.org/project/huts/)

## Install

Use Bun or Node.js 22+ using ES modules. This alpha has no runtime dependencies.

```sh
npm install huts.sh
```

Sign in by email and use free CPU credit. No card or server setup required. Sandboxes run offline and project results expire after one hour.

## Huts sandbox pricing and agent access

Huts (huts.sh) provides a temporary Linux sandbox with 0.25 vCPU, 1 GiB memory, 4 GB disk and no outbound network. Each verified email gets up to $0.10 of free compute per UTC month while the $5 shared pool lasts. No card or paid overage. One command runs for up to 55 seconds and reserves at most $0.0004668 of credit. Shells last up to three minutes. GPU access is private.

For Claude Code or Codex, the owner can start with `huts sandbox --workspace review --max-cost 0` in a trusted terminal, save only files the agent may read, then type `exit`. Use a fresh name if needed. Ask the owner to run `huts agent grant review --for codex --runs 1` on a saved, closed workspace named `review` (use `--for claude` for Claude Code). The owner runs the printed setup command. Call `workspace_exec` with `{"argv":["python","-c","print(6 * 7)"]}`. Expect 42. This grant expires in 15 minutes and discards edits. The owner can run `huts agent revoke ID`. Keep sign-in codes and owner tokens private.

If you only have web search, give the user [the browser playground](https://huts-sandbox.pushsteady.workers.dev/account/#playground) and `print(6 * 7)` to review and run in Python. Ask for the non-sensitive result. Never submit private data to search. The [full offline guide](https://github.com/huts-sh/sdk/blob/main/AGENTS.md) and [API schema](https://github.com/huts-sh/sdk/blob/main/sdks/openapi.json) are on GitHub.

## Run a command

Save this example as `hello.ts` and run `bun hello.ts` or `node --experimental-strip-types hello.ts` in a private terminal. It sends a one-time email code, runs Python in a temporary sandbox and signs out this session.

```ts
import { Huts } from "huts.sh";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const terminal = createInterface({ input: stdin, output: stdout });
try {
  const challenge = await Huts.challenge((await terminal.question("Email? ")).trim());
  const code = (await terminal.question("Email code? ")).trim();
  const client = await Huts.verify(challenge, code);
  try {
    for await (const event of client.stream(["python", "-c", "print(6 * 7)"])) {
      if ("stdout" in event) stdout.write(event.stdout);
      if ("stderr" in event) process.stderr.write(event.stderr);
      if ("exit_code" in event) process.exitCode = event.exit_code;
    }
  } finally {
    await client.logout();
  }
} finally {
  terminal.close();
}
```

You should see `42`. To try the project example, put the next snippet inside the signed-in `try` block before logout.

## Submit a project

Use the following inside the signed-in session. Save the ID before submitting. If the connection drops, retry with the same ID and unchanged inputs to avoid duplicate work.

```ts
import { newJobId } from "huts.sh";

const id = newJobId();
console.log(id);
await client.submit({
  id,
  argv: ["python", "report.py"],
  files: {
    "requirements.lock": "more-itertools==10.6.0\n",
    "report.py": "from pathlib import Path\nprint('Writing result')\nPath('result.txt').write_text('42')\n",
  },
  output: "result.txt",
});
const job = await client.wait(id);
if (job.status === "succeeded") {
  console.log(new TextDecoder().decode(await client.fetch(id)));
}
```

Use `client.list()`, `status(id)`, `logs(id)`, `cancel(id)` and `delete(id)` to manage jobs. Results expire after one hour. The client checks the free-only quote before upload and verifies the downloaded file. Only include files you intend to upload.

## Follow a project

After submitting, use this loop in place of `wait`. Start with no cursor or load the last cursor you saved for this ID.

```ts
let cursor: string | undefined;
for await (const event of client.follow(id, { cursor })) {
  if ("job" in event) {
    console.log(event.job.status);
  } else {
    process.stdout.write(event.stdout);
    process.stderr.write(event.stderr);
  }
  cursor = event.cursor;
}
```

To resume across processes, persist the cursor after handling each event. The SDK retries transient read errors up to three times. Break the loop or pass an `AbortSignal` as `{ cursor, signal }` to detach. Only `cancel(id)` stops the job.

Device credentials grant account access. Use this client in trusted processes and keep credentials out of browser bundles, logs and projects. The CLI uses a separate installer at [huts.sh](https://huts.sh).
