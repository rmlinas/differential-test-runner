export class CaseError extends Error {
  constructor(kind, field) {
    super(kind);
    this.name = "CaseError";
    this.kind = kind;
    this.field = field;
  }
}

function reject(kind, field) {
  throw new CaseError(kind, field);
}

/**
 * Parse a JSON array of {id, input} cases.
 * Validation finishes before any caller can start a process.
 * `input` stays an exact UTF-8 string; no trailing LF is added.
 */
export function parseCases(raw) {
  let parsed = raw;
  if (typeof raw === "string" || Buffer.isBuffer(raw)) {
    try {
      parsed = JSON.parse(String(raw));
    } catch {
      reject("invalid-cases", "cases");
    }
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    reject("invalid-cases", "cases");
  }

  const seen = new Set();
  const cases = [];

  for (const item of parsed) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      reject("invalid-case", "case");
    }
    if (typeof item.id !== "string" || item.id.length === 0) {
      reject("invalid-id", "id");
    }
    if (seen.has(item.id)) {
      reject("duplicate-id", "id");
    }
    if (typeof item.input !== "string") {
      reject("invalid-input", "input");
    }
    seen.add(item.id);
    cases.push({ id: item.id, input: item.input });
  }

  return cases;
}

/** UTF-8 bytes for stdin. Does not append a newline. */
export function caseInputBytes(input) {
  if (typeof input !== "string") {
    reject("invalid-input", "input");
  }
  return Buffer.from(input, "utf8");
}
