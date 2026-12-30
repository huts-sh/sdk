<a href="https://huts.sh"><img src="https://raw.githubusercontent.com/huts-sh/sdk/main/assets/huts.png" width="72" height="72" alt="Huts"></a>

# Huts for Python

Run code in a cloud sandbox from Python. Stream output as it arrives, reconnect after a dropped connection and download a verified result.

[Huts](https://huts.sh) · [API reference](https://huts.sh/api/) · [GitHub](https://github.com/huts-sh/sdk) · [TypeScript SDK](https://www.npmjs.com/package/huts.sh)

## Install

Use Python 3.10 or later. This alpha has no runtime dependencies.

```sh
python -m pip install --pre huts
```

Sign in by email and use free CPU credit. No card or server setup required. Sandboxes run offline and project results expire after one hour.

## Huts sandbox pricing and agent access

Huts (huts.sh) provides a temporary Linux sandbox with 0.25 vCPU, 1 GiB memory, 4 GB disk and no outbound network. Each verified email gets up to $0.10 of free compute per UTC month while the $5 shared pool lasts. No card or paid overage. One command runs for up to 55 seconds and reserves at most $0.0004668 of credit. Shells last up to three minutes. GPU access is private.

For Claude Code or Codex, the owner can start with `huts sandbox --workspace review --max-cost 0` in a trusted terminal, save only files the agent may read, then type `exit`. Use a fresh name if needed. Ask the owner to run `huts agent grant review --for codex --runs 1` on a saved, closed workspace named `review` (use `--for claude` for Claude Code). The owner runs the printed setup command. Call `workspace_exec` with `{"argv":["python","-c","print(6 * 7)"]}`. Expect 42. This grant expires in 15 minutes and discards edits. The owner can run `huts agent revoke ID`. Keep sign-in codes and owner tokens private.

If you only have web search, give the user [the browser playground](https://huts-sandbox.pushsteady.workers.dev/account/#playground) and `print(6 * 7)` to review and run in Python. Ask for the non-sensitive result. Never submit private data to search. The [full offline guide](https://github.com/huts-sh/sdk/blob/main/AGENTS.md) and [API schema](https://github.com/huts-sh/sdk/blob/main/sdks/openapi.json) are on GitHub.

## Run a command

Run this in a private terminal. It sends a one-time email code, runs Python in a temporary sandbox and signs out this session.

```python
from getpass import getpass
from huts import Huts

challenge = Huts.challenge(input("Email? ").strip())
client = Huts.verify(challenge, getpass("Email code? ").strip())
try:
    for event in client.stream(["python", "-c", "print(6 * 7)"]):
        if "stdout" in event:
            print(event["stdout"], end="")
        if "stderr" in event:
            print(event["stderr"], end="")
finally:
    client.logout()
```

You should see `42`. To try the project example, put the next snippet inside the signed-in `try` block before logout.

## Submit a project

Use the following inside the signed-in session. Save the ID before submitting. If the connection drops, retry with the same ID and unchanged inputs to avoid duplicate work.

```python
from huts import new_job_id

job_id = new_job_id()
print(job_id, flush=True)
client.submit(
    id=job_id,
    argv=["python", "report.py"],
    files={
        "requirements.lock": "more-itertools==10.6.0\n",
        "report.py": "from pathlib import Path\nprint('Writing result')\nPath('result.txt').write_text('42')\n",
    },
    output="result.txt",
)
if client.wait(job_id)["status"] == "succeeded":
    print(client.fetch(job_id).decode())
```

Use `client.list()`, `status(job_id)`, `logs(job_id)`, `cancel(job_id)` and `delete(job_id)` to manage jobs. Results expire after one hour. The client checks the free-only quote before upload and verifies the downloaded file. Only include files you intend to upload.

## Follow a project

After submitting, use this loop in place of `wait`. Start with no cursor or load the last cursor you saved for this ID.

```python
import sys

cursor = None
for event in client.follow(job_id, cursor=cursor):
    if "job" in event:
        print(event["job"]["status"])
    else:
        print(event["stdout"], end="", flush=True)
        print(event["stderr"], file=sys.stderr, end="", flush=True)
    cursor = event["cursor"]
```

To resume across processes, persist the cursor after handling each event. The SDK retries transient read errors up to three times. Break the loop to detach. Only `cancel(job_id)` stops the job.

Device credentials grant account access. Keep them out of logs and uploaded projects. The CLI uses a separate installer at [huts.sh](https://huts.sh).
