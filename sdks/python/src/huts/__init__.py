"""Huts v1 CPU jobs. No credential persistence or filesystem discovery."""

from __future__ import annotations

import base64
import hashlib
import http.client
import json
import re
import secrets
import ssl
import tarfile
import time
from collections.abc import Iterator, Mapping
from typing import Any

_HOST = "huts-sandbox.pushsteady.workers.dev"
_POLICY = {"source": "free_first", "max_nano_usd": 0}
Data = dict[str, Any]


class HutsError(Exception):
    def __init__(self, code: str, status: int = 0):
        self.code, self.status = code, status
        super().__init__(code)


def new_job_id() -> str:
    """Save this ID before submitting. Reuse it for retries."""
    return secrets.token_hex(16)


def _archive(files: Mapping[str, str | bytes]) -> bytes:
    tar = bytearray()
    for path, content in sorted(files.items()):
        if len(path) > 100 or not all(
            re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.-]*", p) for p in path.split("/")
        ):
            raise ValueError("Invalid input path")
        data = content.encode() if isinstance(content, str) else content
        if not isinstance(data, bytes):
            raise TypeError("Expected bytes or text")
        padding = -len(data) % 512
        if len(tar) + 512 + len(data) + padding + 1024 > 4194304:
            raise ValueError("Project exceeds 4 MiB")
        entry = tarfile.TarInfo(path)
        entry.size = len(data)
        tar.extend(entry.tobuf(tarfile.USTAR_FORMAT))
        tar.extend(data)
        tar.extend(bytes(padding))
    return bytes(tar) + bytes(1024)


def _connection() -> http.client.HTTPConnection:
    return http.client.HTTPSConnection(_HOST, timeout=75)


def _messages(path: str, data: Data, headers: dict[str, str], tar: bytes = b"") -> Iterator[Data]:
    meta = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode() + b"\n"
    if len(meta) > 16385:
        raise HutsError("metadata_too_large")
    con = _connection()
    content_type = "application/octet-stream" if tar else "application/json"
    try:
        con.request("POST", "/v1/" + path, meta + tar, {**headers, "Content-Type": content_type})
        with con.getresponse() as response:
            if not 200 <= response.status < 300:
                try:
                    code = json.load(response)["error"]
                except (ValueError, KeyError, TypeError):
                    code = "http_error"
                raise HutsError(code, response.status)
            if path == "scoped/stream":
                for line in response:
                    event = json.loads(line)
                    if "error" in event:
                        raise HutsError(event["error"])
                    yield event
                    if "exit_code" in event:
                        return
                raise HutsError("incomplete_stream")
            yield json.load(response)
    finally:
        con.close()


def _post(path: str, data: Data, headers: dict[str, str], tar: bytes = b"") -> Data:
    (result,) = _messages(path, data, headers, tar)
    return result


class Huts:
    def __init__(self, token: str, *, project: str = "default", environment: str = "dev",
                 tenant: str | None = None):
        if not re.fullmatch(r"cpu_[0-9a-f]{64}", token):
            raise HutsError("invalid_token")
        if not all(re.fullmatch(r"[a-z](?:[a-z0-9-]{0,30}[a-z0-9])?", v)
                   for v in (project, environment)):
            raise HutsError("invalid_scope")
        self._auth = {"Authorization": "Bearer " + token}
        self._target = {"project": project, "environment": environment, "tenant": tenant}
        self._headers = {**self._auth, "X-Huts-Project": project, "X-Huts-Environment": environment}
        if tenant is not None:
            if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}", tenant):
                raise HutsError("invalid_scope")
            self._headers["X-Huts-Tenant"] = tenant

    @staticmethod
    def challenge(email: str) -> str:
        return _post("auth/challenge", {"email": email}, {})["id"]

    @classmethod
    def verify(cls, challenge_id: str, code: str, **target) -> Huts:
        result = _post("auth/verify", {"id": challenge_id, "code": code}, {})
        return cls(result["token"], **target)

    def logout(self) -> None:
        _post("auth/logout", {}, self._auth)

    def quote(self) -> Data:
        q = _post("scoped/quote", {**_POLICY, "seconds": 60}, self._headers)
        expected = {**_POLICY, "seconds": 60, "rate_nano_usd_per_second": 7780,
                    "hold_nano_usd": 466800, "trial_hold_nano_usd": 466800,
                    "prepaid_hold_nano_usd": 0}
        if (not q.get("id") or q.get("image") is not None or
                q.get("expires_at", 0) <= time.time() * 1000 or
                any(q.get(k) != v for k, v in expected.items()) or
                any(q.get("scope", {}).get(k) != v for k, v in self._target.items())):
            raise HutsError("invalid_quote")
        return q

    def _runs(self, action: str, job_id: str) -> Data:
        if not re.fullmatch(r"[a-f0-9]{32}", job_id):
            raise HutsError("invalid_job_id")
        return _post("scoped/runs", {"action": action, "id": job_id}, self._headers)

    def list(self) -> list[Data]:
        return _post("scoped/runs", {"action": "list"}, self._headers)["runs"]

    def status(self, job_id: str) -> Data:
        return self._runs("status", job_id)

    def logs(self, job_id: str) -> Data:
        return self._runs("logs", job_id)

    def follow(self, job_id: str, *, cursor: str | None = None) -> Iterator[Data]:
        """Resume strictly after a saved cursor. Detaching never cancels the job."""
        if not re.fullmatch(r"[a-f0-9]{32}", job_id):
            raise HutsError("invalid_job_id")
        failures = 0
        while True:
            data: Data = {"action": "follow", "id": job_id}
            if cursor is not None:
                data["cursor"] = cursor
            try:
                page = _post("scoped/runs", data, self._headers)
            except ssl.SSLCertVerificationError:
                raise
            except (HutsError, OSError, http.client.HTTPException, json.JSONDecodeError) as exc:
                if isinstance(exc, HutsError) and exc.status not in (408, 429, 500, 502, 503, 504):
                    raise
                if failures >= 3:
                    raise
                time.sleep(0.25 * 2**failures)
                failures += 1
                continue
            failures = 0
            if (not isinstance(page, dict) or not isinstance(page.get("events"), list)
                    or not isinstance(page.get("done"), bool)):
                raise HutsError("invalid_output")
            for event in page["events"]:
                if (not isinstance(event, dict) or not isinstance(event.get("cursor"), str)
                        or not event["cursor"] or event["cursor"] == cursor):
                    raise HutsError("invalid_output")
                if "job" in event:
                    if (not page["done"] or not isinstance(event["job"], dict)
                            or event["job"].get("id") != job_id):
                        raise HutsError("invalid_output")
                elif not all(isinstance(event.get(k), str) for k in ("stdout", "stderr")):
                    raise HutsError("invalid_output")
                cursor = event["cursor"]
                yield event
            if page["done"]:
                return
            time.sleep(0.4)

    def cancel(self, job_id: str) -> Data:
        return self._runs("cancel", job_id)

    def delete(self, job_id: str) -> None:
        self._runs("delete", job_id)

    def submit(self, *, id: str, argv: list[str], output: str,
               files: Mapping[str, str | bytes]) -> Data:
        tar = _archive(files)
        try:
            self.status(id)
            billing = {**_POLICY, "replay_only": True}
        except HutsError as e:
            if (e.status, e.code) != (404, "run_missing"):
                raise
            billing = {**_POLICY, "quote_id": self.quote()["id"]}
        meta = {"id": id, "argv": argv, "output": output, "billing": billing}
        job = _post("scoped/project", meta, self._headers, tar)
        if job.get("id") != id:
            raise HutsError("wrong_job")
        return job

    def wait(self, job_id: str, timeout: float = 90) -> Data:
        deadline = time.monotonic() + timeout
        while True:
            job = self.status(job_id)
            if job["status"] not in ("running", "cancelling"):
                return job
            if time.monotonic() >= deadline:
                raise HutsError("wait_timeout")
            time.sleep(0.5)

    def fetch(self, job_id: str) -> bytes:
        result = self._runs("fetch", job_id)
        data = base64.b64decode(result["encoded"], validate=True)
        a = result["artifact"]
        if a["bytes"] != len(data) or hashlib.sha256(data).hexdigest() != a["sha256"]:
            raise HutsError("invalid_artifact")
        return data

    def stream(self, argv: list[str]) -> Iterator[Data]:
        billing = {**_POLICY, "quote_id": self.quote()["id"]}
        yield from _messages("scoped/stream", {"argv": argv, "billing": billing}, self._headers)
