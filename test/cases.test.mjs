import assert from "node:assert/strict";
import test from "node:test";
import { CaseError, caseInputBytes, parseCases } from "../src/cases.mjs";

test("empty text, Lithuanian letters and multiple lines stay exact", () => {
  const cases = parseCases([
    { id: "empty", input: "" },
    { id: "lt", input: "ąžuolas čia" },
    { id: "lines", input: "pirma\nantra\ntrečia" },
  ]);

  assert.equal(cases.length, 3);
  assert.equal(cases[0].input, "");
  assert.equal(cases[1].input, "ąžuolas čia");
  assert.equal(cases[2].input, "pirma\nantra\ntrečia");

  assert.deepEqual(caseInputBytes(cases[0].input), Buffer.alloc(0));
  assert.equal(caseInputBytes(cases[1].input).toString("utf8"), "ąžuolas čia");
  assert.equal(caseInputBytes(cases[2].input).toString("utf8"), "pirma\nantra\ntrečia");
  assert.equal(caseInputBytes("no-auto-lf").includes(0x0a), false);
  assert.equal(caseInputBytes("kept\n").toString("utf8"), "kept\n");
});

test("empty array, empty id, duplicate id and non-text input are rejected", () => {
  assert.throws(() => parseCases([]), (error) => error instanceof CaseError);
  assert.throws(() => parseCases([{ id: "", input: "x" }]), (error) => error instanceof CaseError);
  assert.throws(
    () =>
      parseCases([
        { id: "same", input: "a" },
        { id: "same", input: "b" },
      ]),
    (error) => error instanceof CaseError,
  );
  assert.throws(() => parseCases([{ id: "n", input: 12 }]), (error) => error instanceof CaseError);
  assert.throws(() => parseCases("not-json"), (error) => error instanceof CaseError);
});

test("a corrupted last record rejects the whole list before any process starts", () => {
  let started = 0;
  const payload = [
    { id: "ok-1", input: "alpha" },
    { id: "ok-2", input: "beta" },
    { id: "broken", input: { text: "gamma" } },
  ];

  assert.throws(
    () => {
      const cases = parseCases(payload);
      for (const item of cases) {
        started += 1;
        caseInputBytes(item.input);
      }
    },
    (error) => error instanceof CaseError && error.kind === "invalid-input",
  );
  assert.equal(started, 0);
});
