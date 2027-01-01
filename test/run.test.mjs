import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { ProcessError, runPair } from "../src/run.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const fixtures = join(root, "..", "fixtures");
const node = process.execPath;

function fixture(name) {
  return join(fixtures, name);
}

function assertSafeError(error, input) {
  const text = `${error?.name ?? ""}\n${error?.message ?? ""}\n${error?.kind ?? ""}\n${error?.side ?? ""}`;
  assert.equal(text.includes(String(input)), false);
  assert.equal(text.includes("hidden-stderr-token"), false);
  assert.equal(text.includes("/"), false);
  assert.equal(text.includes("\\"), false);
}

test("runs Node fixtures from a path containing a space", () => {
  const dir = mkdtempSync(join(tmpdir(), "cli diff space "));
  const spaced = join(dir, "fix tures");
  mkdirSync(spaced);
  cpSync(fixtures, spaced, { recursive: true });
  const echo = join(spaced, "echo.mjs");
  const input = Buffer.from("alpha\nbeta\n", "utf8");
  const result = runPair([node, echo], [node, echo], input);
  assert.equal(result.left, "alpha\nbeta\n");
  assert.equal(result.right, "alpha\nbeta\n");
});

test("non-zero exit is a process error, not a mismatch", () => {
  const input = Buffer.from("secret-stdin-token", "utf8");
  assert.throws(
    () => runPair([node, fixture("exit3.mjs")], [node, fixture("echo.mjs")], input),
    (error) => {
      assert.equal(error instanceof ProcessError, true);
      assert.equal(error.kind, "exit");
      assert.equal(error.side, "left");
      assertSafeError(error, input);
      return true;
    },
  );
});

test("timeout is reported without leaking input", () => {
  const input = Buffer.from("secret-stdin-token", "utf8");
  assert.throws(
    () =>
      runPair([node, fixture("sleep.mjs")], [node, fixture("echo.mjs")], input, {
        timeoutMs: 200,
      }),
    (error) => {
      assert.equal(error instanceof ProcessError, true);
      assert.equal(error.kind, "timeout");
      assertSafeError(error, input);
      return true;
    },
  );
});

test("oversized output is reported without leaking input", () => {
  const input = Buffer.from("secret-stdin-token", "utf8");
  assert.throws(
    () => runPair([node, fixture("flood.mjs")], [node, fixture("echo.mjs")], input),
    (error) => {
      assert.equal(error instanceof ProcessError, true);
      assert.equal(error.kind, "output-limit");
      assertSafeError(error, input);
      return true;
    },
  );
});

test("both sides receive the same input buffer", () => {
  const input = Buffer.from("shared-bytes", "utf8");
  const result = runPair(
    [node, fixture("upper.mjs")],
    [node, fixture("echo.mjs")],
    input,
  );
  assert.equal(result.left, "SHARED-BYTES");
  assert.equal(result.right, "shared-bytes");
});
