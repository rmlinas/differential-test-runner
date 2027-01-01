import assert from "node:assert/strict";
import test from "node:test";
import { compare } from "../src/compare.mjs";

test("empty texts are equal", () => {
  assert.deepEqual(compare("", ""), {
    equal: true,
    mismatchCount: 0,
    lines: [],
    truncated: false,
  });
});

test("a single trailing LF is ignored", () => {
  assert.equal(compare("a\nb\n", "a\nb").equal, true);
  assert.equal(compare("\n", "").equal, true);
});

test("CRLF is treated as LF", () => {
  assert.equal(compare("a\r\nb\r\n", "a\nb").equal, true);
});

test("other empty records are preserved", () => {
  const result = compare("a\n\nb", "a\nb");
  assert.equal(result.equal, false);
  assert.equal(result.mismatchCount, 2);
  assert.deepEqual(result.lines, [2, 3]);
});

test("a\\nb and a differ on line 2", () => {
  const result = compare("a\nb", "a");
  assert.equal(result.equal, false);
  assert.equal(result.mismatchCount, 1);
  assert.deepEqual(result.lines, [2]);
  assert.equal(result.truncated, false);
});

test("51 mismatches with limit 2 reports count 51, lines [1,2], truncated", () => {
  const left = Array.from({ length: 51 }, (_, i) => `L${i}`).join("\n");
  const right = Array.from({ length: 51 }, (_, i) => `R${i}`).join("\n");
  const result = compare(left, right, 2);
  assert.equal(result.mismatchCount, 51);
  assert.deepEqual(result.lines, [1, 2]);
  assert.equal(result.truncated, true);
  assert.equal(result.equal, false);
});

test("default limit is 20", () => {
  const left = Array.from({ length: 21 }, (_, i) => `L${i}`).join("\n");
  const right = Array.from({ length: 21 }, (_, i) => `R${i}`).join("\n");
  const result = compare(left, right);
  assert.equal(result.mismatchCount, 21);
  assert.equal(result.lines.length, 20);
  assert.equal(result.truncated, true);
});

test("non-string inputs are rejected", () => {
  assert.throws(() => compare(Buffer.from("a"), "a"), TypeError);
  assert.throws(() => compare("a", "a", 1.5), TypeError);
});
