import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const cli = join(root, "bin", "compare.mjs");
const fixtures = join(root, "fixtures");
const node = process.execPath;

function runCli(inputPath, left, right, command = cli) {
  return spawnSync(node, [command, inputPath, JSON.stringify(left), JSON.stringify(right)], {
    encoding: "utf8",
    shell: false,
  });
}

test("CLI returns 0, 1 and 2 for match, mismatch and failure", () => {
  const dir = mkdtempSync(join(tmpdir(), "differential-test-runner-"));
  const inputPath = join(dir, "sample.txt");
  const secret = "original-secret-line";
  writeFileSync(inputPath, `${secret}\nsecond\n`);

  const echo = [node, join(fixtures, "echo.mjs")];
  const upper = [node, join(fixtures, "upper.mjs")];
  const exit3 = [node, join(fixtures, "exit3.mjs")];

  const match = runCli(inputPath, echo, echo);
  assert.equal(match.status, 0);
  const matchJson = JSON.parse(match.stdout);
  assert.equal(matchJson.equal, true);
  assert.equal(match.stdout.includes(secret), false);
  assert.equal(match.stderr.includes(secret), false);

  const mismatch = runCli(inputPath, echo, upper);
  assert.equal(mismatch.status, 1);
  const mismatchJson = JSON.parse(mismatch.stdout);
  assert.equal(mismatchJson.equal, false);
  assert.ok(mismatchJson.mismatchCount >= 1);
  assert.equal(mismatch.stdout.includes(secret), false);
  assert.equal(mismatch.stdout.includes(secret.toUpperCase()), false);

  const failed = runCli(inputPath, exit3, echo);
  assert.equal(failed.status, 2);
  const failedJson = JSON.parse(failed.stdout);
  assert.equal(failedJson.ok, false);
  assert.equal(failedJson.error.kind, "exit");
  assert.equal(failed.stdout.includes(secret), false);
  assert.equal(failed.stdout.includes("hidden-stderr-token"), false);
  assert.equal(failed.stdout.includes(inputPath), false);
});

test("invalid arguments return exit 2 and JSON", () => {
  const result = spawnSync(node, [cli, "missing.txt", "not-json", "[]"], {
    encoding: "utf8",
    shell: false,
  });
  assert.equal(result.status, 2);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.ok, false);
});

test("package bins share one file and both names keep the single-file contract", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal(pkg.name, "differential-test-runner");
  assert.equal(pkg.bin["differential-test-runner"], "./bin/compare.mjs");
  assert.equal(pkg.bin["cli-output-diff"], "./bin/compare.mjs");

  const dir = mkdtempSync(join(tmpdir(), "differential-test-runner-bins-"));
  const inputPath = join(dir, "sample.txt");
  writeFileSync(inputPath, "alpha\nBeta\n");

  const primary = join(dir, "differential-test-runner");
  const alias = join(dir, "cli-output-diff");
  symlinkSync(cli, primary);
  symlinkSync(cli, alias);
  chmodSync(cli, 0o755);

  const left = [node, join(fixtures, "echo.mjs")];
  const right = [node, join(fixtures, "upper.mjs")];
  const args = [inputPath, JSON.stringify(left), JSON.stringify(right)];

  const fromPrimary = spawnSync(primary, args, { encoding: "utf8", shell: false });
  const fromAlias = spawnSync(alias, args, { encoding: "utf8", shell: false });
  const fromSource = spawnSync(node, [cli, ...args], { encoding: "utf8", shell: false });

  assert.equal(fromPrimary.status, 1);
  assert.equal(fromAlias.status, fromPrimary.status);
  assert.equal(fromSource.status, fromPrimary.status);
  assert.equal(fromAlias.stdout, fromPrimary.stdout);
  assert.equal(fromSource.stdout, fromPrimary.stdout);
  const payload = JSON.parse(fromPrimary.stdout);
  assert.equal(payload.equal, false);
  assert.ok(payload.mismatchCount >= 1);
});
