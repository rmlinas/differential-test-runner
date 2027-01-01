#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { CaseError, parseCases } from "../src/cases.mjs";
import { compare } from "../src/compare.mjs";
import { ProcessError, runPair } from "../src/run.mjs";
import { SuiteError, runSuite } from "../src/suite.mjs";

function writeJson(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function fail(payload) {
  writeJson(payload);
  process.exit(2);
}

function parseArgvJson(raw, name) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    fail({ ok: false, error: { kind: "invalid-argument", field: name } });
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    fail({ ok: false, error: { kind: "invalid-argument", field: name } });
  }
  if (parsed.some((item) => typeof item !== "string" || item.length === 0)) {
    fail({ ok: false, error: { kind: "invalid-argument", field: name } });
  }
  return parsed;
}

function usage() {
  fail({
    ok: false,
    error: { kind: "invalid-argument", field: "argv" },
  });
}

function runSingleFile(inputPath, leftRaw, rightRaw) {
  if (typeof inputPath !== "string" || inputPath.length === 0) usage();

  const leftArgv = parseArgvJson(leftRaw, "left");
  const rightArgv = parseArgvJson(rightRaw, "right");

  let input;
  try {
    input = readFileSync(inputPath);
  } catch {
    fail({ ok: false, error: { kind: "input-unreadable" } });
  }

  let outputs;
  try {
    outputs = runPair(leftArgv, rightArgv, input);
  } catch (error) {
    if (error instanceof ProcessError) {
      fail({
        ok: false,
        error: { kind: error.kind, side: error.side },
      });
    }
    fail({ ok: false, error: { kind: "process-failed" } });
  }

  const result = compare(outputs.left, outputs.right);
  writeJson({
    ok: true,
    equal: result.equal,
    mismatchCount: result.mismatchCount,
    lines: result.lines,
    truncated: result.truncated,
  });
  process.exit(result.equal ? 0 : 1);
}

function runCases(casesPath, leftRaw, rightRaw) {
  if (typeof casesPath !== "string" || casesPath.length === 0) usage();

  const leftArgv = parseArgvJson(leftRaw, "left");
  const rightArgv = parseArgvJson(rightRaw, "right");

  let raw;
  try {
    raw = readFileSync(casesPath, "utf8");
  } catch {
    fail({ ok: false, error: { kind: "input-unreadable" } });
  }

  let cases;
  try {
    cases = parseCases(raw);
  } catch (error) {
    if (error instanceof CaseError) {
      fail({ ok: false, error: { kind: error.kind, field: error.field } });
    }
    fail({ ok: false, error: { kind: "invalid-cases", field: "cases" } });
  }

  let report;
  try {
    report = runSuite(cases, leftArgv, rightArgv);
  } catch (error) {
    if (error instanceof SuiteError) {
      const payload = {
        ok: false,
        completed: error.completed,
        mismatched: error.mismatched,
        results: error.results,
        error: { kind: error.kind, id: error.id },
      };
      if (error.side) payload.error.side = error.side;
      fail(payload);
    }
    fail({ ok: false, error: { kind: "process-failed" } });
  }

  writeJson({
    ok: true,
    completed: report.completed,
    mismatched: report.mismatched,
    results: report.results,
  });
  process.exit(report.mismatched === 0 ? 0 : 1);
}

const args = process.argv.slice(2);
if (args[0] === "--cases") {
  if (args.length !== 4) usage();
  runCases(args[1], args[2], args[3]);
} else {
  if (args.length !== 3) usage();
  runSingleFile(args[0], args[1], args[2]);
}
