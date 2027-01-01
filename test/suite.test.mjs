import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { SuiteError, runSuite } from "../src/suite.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const fixtures = join(root, "..", "fixtures");
const node = process.execPath;

function fixture(name) {
  return [node, join(fixtures, name)];
}

function script(source) {
  return [node, "-e", source];
}

const echoScript =
  "let d='';process.stdin.on('data',(c)=>d+=c);process.stdin.on('end',()=>process.stdout.write(d));";
const sleepOnToken =
  "let d='';process.stdin.on('data',(c)=>d+=c);process.stdin.on('end',()=>{if(d.includes('sleep-now')){setTimeout(()=>{},15000)}else{process.stdout.write(d)}});";
const exitOnToken =
  "let d='';process.stdin.on('data',(c)=>d+=c);process.stdin.on('end',()=>{if(d.includes('fail-now')){process.stderr.write('hidden-stderr-token\\n');process.exit(3)}process.stdout.write(d)});";

function assertSafeReport(report, secrets) {
  const text = JSON.stringify(report);
  for (const secret of secrets) {
    assert.equal(text.includes(secret), false);
  }
  assert.equal(text.includes(fixtures), false);
  assert.equal(text.includes("/"), false);
  assert.equal(text.includes("\\"), false);
  assert.equal(text.includes("hidden-stderr-token"), false);
}

test("two matches and one mismatch keep original order and continue", () => {
  const secret = "secret-stdin-token";
  const report = runSuite(
    [
      { id: "match-a", input: "ALPHA" },
      { id: "diff-b", input: `${secret}\nBeta` },
      { id: "match-c", input: "GAMMA" },
    ],
    fixture("echo.mjs"),
    fixture("upper.mjs"),
  );

  assert.equal(report.completed, 3);
  assert.equal(report.mismatched, 1);
  assert.deepEqual(
    report.results.map((item) => item.id),
    ["match-a", "diff-b", "match-c"],
  );
  assert.equal(report.results[0].equal, true);
  assert.equal(report.results[1].equal, false);
  assert.ok(report.results[1].mismatchCount >= 1);
  assert.equal(report.results[2].equal, true);
  assertSafeReport(report, [secret, secret.toUpperCase(), "Beta", "BETA"]);
});

test("timeout error names the case id and side and stops the suite", () => {
  const secret = "sleep-now-secret-stdin-token";
  assert.throws(
    () =>
      runSuite(
        [
          { id: "before", input: "READY" },
          { id: "slow-case", input: secret },
          { id: "after", input: "LATER" },
        ],
        script(sleepOnToken),
        script(echoScript),
        { timeoutMs: 200 },
      ),
    (error) => {
      assert.equal(error instanceof SuiteError, true);
      assert.equal(error.kind, "timeout");
      assert.equal(error.id, "slow-case");
      assert.equal(error.side, "left");
      assert.equal(error.completed, 1);
      assert.deepEqual(
        error.results.map((item) => item.id),
        ["before"],
      );
      const text = `${error.name}\n${error.message}\n${error.kind}\n${error.id}\n${error.side}\n${JSON.stringify(error.results)}`;
      assert.equal(text.includes(secret), false);
      assert.equal(text.includes("READY"), false);
      assert.equal(text.includes("hidden-stderr-token"), false);
      assert.equal(text.includes("/"), false);
      return true;
    },
  );
});

test("process failure after a mismatch stops without leaking streams or paths", () => {
  const secret = "fail-now-secret-stdin-token";
  assert.throws(
    () =>
      runSuite(
        [
          { id: "diff", input: "Beta" },
          { id: "boom", input: secret },
          { id: "skipped", input: "LATER" },
        ],
        script(exitOnToken),
        fixture("upper.mjs"),
      ),
    (error) => {
      assert.equal(error instanceof SuiteError, true);
      assert.equal(error.kind, "exit");
      assert.equal(error.id, "boom");
      assert.equal(error.side, "left");
      assert.equal(error.completed, 1);
      assert.equal(error.mismatched, 1);
      assert.deepEqual(
        error.results.map((item) => item.id),
        ["diff"],
      );
      const text = `${JSON.stringify(error.results)}\n${error.message}\n${error.id}`;
      assert.equal(text.includes(secret), false);
      assert.equal(text.includes("Beta"), false);
      assert.equal(text.includes("BETA"), false);
      assert.equal(text.includes("hidden-stderr-token"), false);
      assert.equal(text.includes(fixtures), false);
      return true;
    },
  );
});
