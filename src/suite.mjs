import { caseInputBytes, parseCases } from "./cases.mjs";
import { compare } from "./compare.mjs";
import { ProcessError, runPair } from "./run.mjs";

export class SuiteError extends Error {
  constructor(kind, { id, side, completed = 0, mismatched = 0, results = [] } = {}) {
    super(kind);
    this.name = "SuiteError";
    this.kind = kind;
    this.id = id;
    this.side = side;
    this.completed = completed;
    this.mismatched = mismatched;
    this.results = results;
  }
}

function publicResult(id, compared) {
  return {
    id,
    equal: compared.equal,
    mismatchCount: compared.mismatchCount,
    lines: compared.lines,
    truncated: compared.truncated,
  };
}

/**
 * Run validated cases sequentially against the same two programs.
 * Continues after a stdout mismatch. Stops after a process error.
 * Reports never include stdin, stdout, stderr, or paths.
 */
export function runSuite(cases, leftArgv, rightArgv, options = {}) {
  const validated = parseCases(cases);
  const results = [];
  let mismatched = 0;

  for (const testCase of validated) {
    const input = caseInputBytes(testCase.input);
    let outputs;
    try {
      outputs = runPair(leftArgv, rightArgv, input, options);
    } catch (error) {
      if (error instanceof ProcessError) {
        throw new SuiteError(error.kind, {
          id: testCase.id,
          side: error.side,
          completed: results.length,
          mismatched,
          results,
        });
      }
      throw new SuiteError("process-failed", {
        id: testCase.id,
        completed: results.length,
        mismatched,
        results,
      });
    }

    const compared = compare(outputs.left, outputs.right, options.limit);
    const result = publicResult(testCase.id, compared);
    results.push(result);
    if (!result.equal) mismatched += 1;
  }

  return {
    completed: results.length,
    mismatched,
    results,
  };
}
