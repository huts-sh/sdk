// Canonical USTAR subset shared with the Python SDK. File order and headers
// are part of the idempotency digest, so never inherit local timestamps.
export function archive(
  files: Record<string, Uint8Array | string>,
): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const tar = new Uint8Array(4 * 1024 * 1024);
  let pos = 0;
  for (const name of Object.keys(files).sort()) {
    if (
      name.length > 100 ||
      !name.split("/").every((p) => /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(p))
    )
      throw new Error("Invalid input path");
    const file = files[name];
    const bytes = typeof file === "string" ? encoder.encode(file) : file;
    if (!(bytes instanceof Uint8Array))
      throw new TypeError("Expected bytes or text");
    const length = Math.ceil(bytes.length / 512) * 512;
    if (pos + 512 + length + 1024 > tar.length)
      throw new RangeError("Project exceeds 4 MiB");
    const field = (at: number, value: string) =>
      tar.set(encoder.encode(value), pos + at);
    field(0, name);
    field(100, "0000644\0" + "0000000\0" + "0000000\0");
    field(124, bytes.length.toString(8).padStart(11, "0"));
    field(136, "00000000000\0        0");
    field(257, "ustar\x0000");
    const sum = tar.subarray(pos, pos + 512).reduce((a, b) => a + b, 0);
    field(148, sum.toString(8).padStart(6, "0") + "\0 ");
    tar.set(bytes, pos + 512);
    pos += 512 + length;
  }
  return tar.slice(0, pos + 1024);
}
