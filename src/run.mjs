import { spawnSync } from "node:child_process";

export const DEFAULT_TIMEOUT_MS = 5000;
export const DEFAULT_MAX_BUFFER = 4 * 1024 * 1024;

export class ProcessError extends Error {
  constructor(kind, side) {
    super(`${side} process ${kind}`);
    this.name = "ProcessError";
    this.kind = kind;
    this.side = side;
  }
}

function assertArgv(argv, name) {
  if (!Array.isArray(argv) || argv.length === 0) {
    throw new TypeError(`${name} must be a non-empty argument array`);
  }
  for (const item of argv) {
    if (typeof item !== "string") {
      throw new TypeError(`${name} entries must be strings`);
    }
  }
}

function classifyFailure(result) {
  if (result.error) {
    const code = result.error.code;
    if (code === "ETIMEDOUT") return "timeout";
    if (code === "ENOBUFS") return "output-limit";
    if (code === "ENOENT") return "not-found";
    return "spawn-failed";
  }
  if (result.status !== 0) return "exit";
  return null;
}

function runOne(argv, input, timeoutMs, maxBuffer, side) {
  const [command, ...args] = argv;
  const result = spawnSync(command, args, {
    input,
    shell: false,
    timeout: timeoutMs,
    maxBuffer,
    encoding: "buffer",
    windowsHide: true,
  });
  const failure = classifyFailure(result);
  if (failure) {
    throw new ProcessError(failure, side);
  }
  return Buffer.isBuffer(result.stdout) ? result.stdout.toString("utf8") : String(result.stdout ?? "");
}

/**
 * Run two local programs with the same input Buffer.
 * Distinguishes process failure from an output mismatch by throwing ProcessError.
 * Thrown errors never include stdin, stderr, or absolute paths.
 */
export function runPair(leftArgv, rightArgv, input, options = {}) {
  assertArgv(leftArgv, "left");
  assertArgv(rightArgv, "right");
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBuffer = options.maxBuffer ?? DEFAULT_MAX_BUFFER;
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError("timeoutMs must be a positive integer");
  }
  if (!Number.isInteger(maxBuffer) || maxBuffer <= 0) {
    throw new TypeError("maxBuffer must be a positive integer");
  }

  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(String(input), "utf8");
  const left = runOne(leftArgv, buffer, timeoutMs, maxBuffer, "left");
  const right = runOne(rightArgv, buffer, timeoutMs, maxBuffer, "right");
  return { left, right };
}
