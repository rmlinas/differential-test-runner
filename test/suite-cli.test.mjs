import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const cli = join(root, "bin", "compare.mjs");
const fixtures = join(root, "fixtures");
const node = process.execPath;

function runCases(casesPath, left, right) {
  return spawnSync(
    node,
    [cli, "--cases", casesPath, JSON.stringify(left), JSON.stringify(right)],
    { encoding: "utf8", shell: false },
  );
}

function parseSingleJson(stdout) {
  const trimmed = stdout.trim();
  assert.equal(trimmed.includes("\n"), false);
  return JSON.parse(trimmed);
}

test("suite CLI returns 0, 1 and 2 with one JSON document", () => {
  const dir = mkdtempSync(join(tmpdir(), "differential-test-runner-suite-"));
  const echo = [node, join(fixtures, "echo.mjs")];
  const upper = [node, join(fixtures, "upper.mjs")];
  const exit3 = [node, join(fixtures, "exit3.mjs")];
  const secret = "original-secret-line";

  const matchPath = join(dir, "match.json");
  writeFileSync(
    matchPath,
    JSON.stringify([
      { id: "one", input: "ALPHA" },
      { id: "two", input: "BETA" },
    ]),
  );
  const match = runCases(matchPath, echo, echo);
  assert.equal(match.status, 0);
  const matchJson = parseSingleJson(match.stdout);
  assert.equal(matchJson.ok, true);
  assert.equal(matchJson.completed, 2);
  assert.equal(matchJson.mismatched, 0);
  assert.equal(matchJson.results.length, 2);
  assert.equal(match.stdout.includes(secret), false);

  const mismatchPath = join(dir, "mismatch.json");
  writeFileSync(
    mismatchPath,
    JSON.stringify([
      { id: "same", input: "ALPHA" },
      { id: "diff", input: `${secret}\nBeta` },
    ]),
  );
  const mismatch = runCases(mismatchPath, echo, upper);
  assert.equal(mismatch.status, 1);
  const mismatchJson = parseSingleJson(mismatch.stdout);
  assert.equal(mismatchJson.completed, 2);
  assert.equal(mismatchJson.mismatched, 1);
  assert.equal(mismatchJson.results[0].equal, true);
  assert.equal(mismatchJson.results[1].equal, false);
  assert.equal(mismatch.stdout.includes(secret), false);
  assert.equal(mismatch.stdout.includes(secret.toUpperCase()), false);

  const failPath = join(dir, "fail.json");
  writeFileSync(failPath, JSON.stringify([{ id: "boom", input: secret }]));
  const failed = runCases(failPath, exit3, echo);
  assert.equal(failed.status, 2);
  const failedJson = parseSingleJson(failed.stdout);
  assert.equal(failedJson.ok, false);
  assert.equal(failedJson.error.kind, "exit");
  assert.equal(failedJson.error.id, "boom");
  assert.equal(failedJson.error.side, "left");
  assert.equal(failed.stdout.includes(secret), false);
  assert.equal(failed.stdout.includes("hidden-stderr-token"), false);
  assert.equal(failed.stdout.includes(failPath), false);
  assert.equal(failed.stdout.includes(dir), false);
});

test("51 differing lines stay counted and truncated", () => {
  const dir = mkdtempSync(join(tmpdir(), "differential-test-runner-trunc-"));
  const input = Array.from({ length: 51 }, (_, i) => `line-${i}`).join("\n");
  const casesPath = join(dir, "many.json");
  writeFileSync(casesPath, JSON.stringify([{ id: "fifty-one", input }]));

  const result = runCases(
    casesPath,
    [node, join(fixtures, "echo.mjs")],
    [node, join(fixtures, "upper.mjs")],
  );
  assert.equal(result.status, 1);
  const payload = parseSingleJson(result.stdout);
  assert.equal(payload.completed, 1);
  assert.equal(payload.mismatched, 1);
  assert.equal(payload.results[0].mismatchCount, 51);
  assert.equal(payload.results[0].lines.length, 20);
  assert.equal(payload.results[0].truncated, true);
  assert.equal(result.stdout.includes("line-0"), false);
  assert.equal(result.stdout.includes("LINE-0"), false);
});

test("invalid last case exits 2 before any process starts", () => {
  const dir = mkdtempSync(join(tmpdir(), "differential-test-runner-invalid-"));
  const marker = join(dir, "started.txt");
  const casesPath = join(dir, "broken.json");
  writeFileSync(
    casesPath,
    JSON.stringify([
      { id: "ok", input: "alpha" },
      { id: "bad", input: 9 },
    ]),
  );

  const starter = [
    node,
    "-e",
    `require("fs").writeFileSync(${JSON.stringify(marker)}, "started");`,
  ];
  const result = runCases(casesPath, starter, starter);
  assert.equal(result.status, 2);
  const payload = parseSingleJson(result.stdout);
  assert.equal(payload.ok, false);
  assert.equal(existsSync(marker), false);
  assert.equal(result.stdout.includes(casesPath), false);
});

test("single-file contract is unchanged", () => {
  const dir = mkdtempSync(join(tmpdir(), "differential-test-runner-single-"));
  const inputPath = join(dir, "sample.txt");
  writeFileSync(inputPath, "alpha\n");
  const echo = [node, join(fixtures, "echo.mjs")];
  const result = spawnSync(
    node,
    [cli, inputPath, JSON.stringify(echo), JSON.stringify(echo)],
    { encoding: "utf8", shell: false },
  );
  assert.equal(result.status, 0);
  const payload = parseSingleJson(result.stdout);
  assert.equal(payload.ok, true);
  assert.equal(payload.equal, true);
  assert.equal(Object.hasOwn(payload, "completed"), false);
  assert.equal(Object.hasOwn(payload, "results"), false);
});
