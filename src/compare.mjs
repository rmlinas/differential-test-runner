const DEFAULT_LIMIT = 20;

function asUtf8Text(value, name) {
  if (typeof value !== "string") {
    throw new TypeError(`${name} must be a UTF-8 string`);
  }
  return value;
}

function normalizeNewlines(text) {
  return text.replace(/\r\n/g, "\n");
}

function splitRecords(text) {
  const normalized = normalizeNewlines(text);
  const withoutFinalLf = normalized.endsWith("\n") ? normalized.slice(0, -1) : normalized;
  return withoutFinalLf.split("\n");
}

/**
 * Compare two UTF-8 texts line by line.
 * CRLF is treated as LF. One trailing LF is ignored. Other empty records are kept.
 * `lines` holds only the first `limit` 1-based mismatch line numbers.
 */
export function compare(left, right, limit = DEFAULT_LIMIT) {
  const leftText = asUtf8Text(left, "left");
  const rightText = asUtf8Text(right, "right");
  if (!Number.isInteger(limit) || limit < 0) {
    throw new TypeError("limit must be a non-negative integer");
  }

  const leftLines = splitRecords(leftText);
  const rightLines = splitRecords(rightText);
  const total = Math.max(leftLines.length, rightLines.length);
  const lines = [];
  let mismatchCount = 0;

  for (let index = 0; index < total; index += 1) {
    if (leftLines[index] !== rightLines[index]) {
      mismatchCount += 1;
      if (lines.length < limit) {
        lines.push(index + 1);
      }
    }
  }

  return {
    equal: mismatchCount === 0,
    mismatchCount,
    lines,
    truncated: mismatchCount > lines.length,
  };
}
