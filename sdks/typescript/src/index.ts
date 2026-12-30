import { archive } from "./archive.js";

const endpoint = "https://huts-sandbox.pushsteady.workers.dev/v1";
const policy = { source: "free_first", max_nano_usd: 0 } as const;
export type Target = {
  project?: string;
  environment?: string;
  tenant?: string;
};
export type Project = {
  id: string;
  files: Record<string, Uint8Array | string>;
  argv: string[];
  output: string;
};
export type Receipt = {
  estimated_nano_usd: number;
  prepaid_nano_usd: number;
  elapsed_ms: number;
};
export type Job = {
  id: string;
  status:
    | "running"
    | "cancelling"
    | "succeeded"
    | "failed"
    | "cancelled"
    | "interrupted";
  started_at: number;
  expires_at: number;
  exit_code?: number;
  receipt?: Receipt;
  artifact?: { name: string; bytes: number; sha256: string };
};
export type Quote = {
  id: string;
  seconds: number;
  expires_at: number;
  source: string;
  rate_nano_usd_per_second: number;
  hold_nano_usd: number;
  max_nano_usd: number;
  trial_hold_nano_usd: number;
  prepaid_hold_nano_usd: number;
  scope: Target;
  image?: unknown;
};
export type Event =
  | { stdout: string }
  | { stderr: string }
  | { exit_code: number; receipt: Receipt };
export type ProjectEvent =
  | { cursor: string; stdout: string; stderr: string }
  | { cursor: string; job: Job };

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    function abort() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", abort, { once: true });
  });
}

export class HutsError extends Error {
  constructor(
    public readonly code: string,
    public readonly status = 0,
  ) {
    super(code);
    this.name = "HutsError";
  }
}
export const newJobId = () => crypto.randomUUID().replaceAll("-", "");
const encoder = new TextEncoder();
function checkId(id: string) {
  if (!/^[0-9a-f]{32}$/.test(id)) throw new HutsError("invalid_job_id");
}

async function request(
  path: string,
  data: object,
  headers: Record<string, string>,
  tar?: Uint8Array,
  signal?: AbortSignal,
) {
  const meta = encoder.encode(JSON.stringify(data) + "\n");
  if (meta.length > 16385) throw new HutsError("metadata_too_large");
  const body = new Uint8Array(meta.length + (tar?.length || 0));
  body.set(meta);
  if (tar) body.set(tar, meta.length);
  const response = await fetch(endpoint + path, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": tar ? "application/octet-stream" : "application/json",
    },
    redirect: "error",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(75000)])
      : AbortSignal.timeout(75000),
    body,
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new HutsError(err?.error ?? "http_error", response.status);
  }
  return response;
}
async function auth(path: string, data: object) {
  return (await request("/auth/" + path, data, {})).json();
}

export class Huts {
  readonly #token: string;
  readonly #target: Target;
  constructor(token: string, target: Target = {}) {
    if (!/^cpu_[a-f0-9]{64}$/.test(token)) throw new HutsError("invalid_token");
    this.#token = token;
    this.#target = {
      project: target.project ?? "default",
      environment: target.environment ?? "dev",
      tenant: target.tenant,
    };
    for (const value of [this.#target.project!, this.#target.environment!])
      if (!/^[a-z](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(value))
        throw new HutsError("invalid_scope");
    if (
      target.tenant !== undefined &&
      !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(target.tenant)
    )
      throw new HutsError("invalid_scope");
  }
  static async challenge(email: string): Promise<string> {
    return (await auth("challenge", { email })).id;
  }
  static async verify(id: string, code: string, target?: Target) {
    return new Huts((await auth("verify", { id, code })).token, target);
  }
  async logout() {
    await request(
      "/auth/logout",
      {},
      { Authorization: "Bearer " + this.#token },
    );
  }
  #send(path: string, data: object, tar?: Uint8Array, signal?: AbortSignal) {
    const t = this.#target;
    return request(
      "/scoped/" + path,
      data,
      {
        Authorization: "Bearer " + this.#token,
        "X-Huts-Project": t.project!,
        "X-Huts-Environment": t.environment!,
        ...(t.tenant ? { "X-Huts-Tenant": t.tenant } : {}),
      },
      tar,
      signal,
    );
  }
  async quote(): Promise<Quote> {
    const t = this.#target;
    const q: Quote = await (
      await this.#send("quote", { ...policy, seconds: 60 })
    ).json();
    if (
      !q.id ||
      q.source !== policy.source ||
      q.seconds !== 60 ||
      q.rate_nano_usd_per_second !== 7780 ||
      q.hold_nano_usd !== 466800 ||
      q.trial_hold_nano_usd !== q.hold_nano_usd ||
      q.prepaid_hold_nano_usd !== 0 ||
      q.max_nano_usd !== 0 ||
      q.image != null ||
      !(q.expires_at > Date.now()) ||
      q.scope?.project !== t.project ||
      q.scope.environment !== t.environment ||
      (q.scope.tenant ?? undefined) !== t.tenant
    )
      throw new HutsError("invalid_quote");
    return q;
  }
  async #runs<T>(action: string, id?: string): Promise<T> {
    if (action !== "list") checkId(id!);
    return (await this.#send("runs", { action, id })).json();
  }
  async list() {
    return (await this.#runs<{ runs: Job[] }>("list")).runs;
  }
  status(id: string) {
    return this.#runs<Job>("status", id);
  }
  logs(id: string) {
    return this.#runs<Job & { stdout: string; stderr: string }>("logs", id);
  }
  /** Resume strictly after a saved cursor. Detaching never cancels the job. */
  async *follow(
    id: string,
    { cursor, signal }: { cursor?: string; signal?: AbortSignal } = {},
  ): AsyncGenerator<ProjectEvent> {
    checkId(id);
    let failures = 0;
    for (;;) {
      signal?.throwIfAborted();
      let page: { events: ProjectEvent[]; done: boolean };
      try {
        const res = await this.#send(
          "runs",
          { action: "follow", id, cursor },
          undefined,
          signal,
        );
        page = await res.json();
      } catch (error) {
        signal?.throwIfAborted();
        if (
          error instanceof HutsError &&
          ![408, 429, 500, 502, 503, 504].includes(error.status)
        )
          throw error;
        if (failures >= 3) throw error;
        await pause(250 * 2 ** failures++, signal);
        continue;
      }
      failures = 0;
      if (!Array.isArray(page?.events) || typeof page.done !== "boolean")
        throw new HutsError("invalid_output");
      for (const event of page.events) {
        signal?.throwIfAborted();
        if (
          !event ||
          typeof event.cursor !== "string" ||
          !event.cursor ||
          event.cursor === cursor ||
          ("job" in event
            ? event.job?.id !== id || !page.done
            : typeof event.stdout !== "string" ||
              typeof event.stderr !== "string")
        )
          throw new HutsError("invalid_output");
        cursor = event.cursor;
        yield event;
      }
      if (page.done) return;
      await pause(400, signal);
    }
  }

  cancel(id: string) {
    return this.#runs<Job>("cancel", id);
  }
  async delete(id: string) {
    await this.#runs("delete", id);
  }
  async submit({ id, argv, output, files }: Project): Promise<Job> {
    checkId(id);
    const tar = archive(files);
    let billing;
    try {
      await this.status(id);
      billing = { ...policy, replay_only: true };
    } catch (e) {
      if (!(
        e instanceof HutsError &&
        e.code === "run_missing" &&
        e.status === 404
      ))
        throw e;
      billing = { ...policy, quote_id: (await this.quote()).id };
    }
    const job: Job = await (
      await this.#send("project", { id, argv, output, billing }, tar)
    ).json();
    if (job.id !== id) throw new HutsError("wrong_job");
    return job;
  }
  async wait(id: string, timeoutMs = 90000) {
    const end = Date.now() + timeoutMs;
    for (;;) {
      const job = await this.status(id);
      if (job.status !== "running" && job.status !== "cancelling") return job;
      if (Date.now() >= end) throw new HutsError("wait_timeout");
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  async fetch(id: string) {
    const { encoded, artifact } = await this.#runs<{
      encoded: string;
      artifact: NonNullable<Job["artifact"]>;
    }>("fetch", id);
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const hash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
    if (artifact.bytes !== bytes.length || hash !== artifact.sha256)
      throw new HutsError("invalid_artifact");
    return bytes;
  }
  async *stream(argv: string[]): AsyncGenerator<Event> {
    const billing = { ...policy, quote_id: (await this.quote()).id };
    const response = await this.#send("stream", { argv, billing });
    const reader = response
      .body!.pipeThrough(new TextDecoderStream())
      .getReader();
    let pending = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) throw new HutsError("incomplete_stream");
        pending += value;
        let nl;
        while ((nl = pending.indexOf("\n")) >= 0) {
          const event = JSON.parse(pending.slice(0, nl));
          pending = pending.slice(nl + 1);
          if (event.error) throw new HutsError(event.error);
          yield event;
          if ("exit_code" in event) return;
        }
      }
    } finally {
      await reader.cancel();
    }
  }
}
