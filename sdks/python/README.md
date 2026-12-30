# Huts for Python

Run CPU jobs on [Huts](https://huts.sh) from Python 3.10 or later. This alpha uses free compute only. It has no runtime dependencies.

```sh
python -m pip install --pre huts
```

See the [API reference](https://huts.sh/api/) for authentication, project limits and retry behavior. The [SDK repository](https://github.com/huts-sh/sdk) includes both clients and the [OpenAPI contract](https://huts.sh/openapi.json).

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
