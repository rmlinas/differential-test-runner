# differential-test-runner

Compare the UTF-8 stdout of two trusted local programs. Run one input file, or a JSON list of cases, and collect one report.

Use this when you rewrite a CLI and want to check that the replacement still prints the same text. The tool does not measure performance.

`cli-output-diff` is a second command name for the same program.

## Screenshot

![Differential Test Runner report showing three mismatched output lines](docs/screenshots/differential-test-runner.png)

Captured from the included sample.

## Requirements

- Node.js 22 or newer
- Two local programs that you trust. This package launches only the commands you pass. It does not sandbox them.

## Install from a packed archive

```sh
npm pack
mkdir demo-install
cd demo-install
npm install ../differential-test-runner-0.1.0.tgz
cp node_modules/differential-test-runner/examples/sample.txt .
cp node_modules/differential-test-runner/examples/upper.mjs .
cp node_modules/differential-test-runner/examples/lower.mjs .
cp node_modules/differential-test-runner/examples/cases.json .
```

The archive contains the sample input, the case list, and the two transforms. Copy them into the empty install directory before running the commands below.

## Single-file usage

Pass the input file and two JSON argument arrays. The first element of each array is the program.

Matching transforms exit `0`:

```sh
npx differential-test-runner sample.txt '["node","upper.mjs"]' '["node","upper.mjs"]'
```

Independent transforms that change letter case exit `1`:

```sh
npx differential-test-runner sample.txt '["node","upper.mjs"]' '["node","lower.mjs"]'
```

The same commands work with `cli-output-diff` in place of `differential-test-runner`. After a global or local install, the command names work without `npx`. From a source checkout, run `node bin/compare.mjs examples/sample.txt '["node","examples/upper.mjs"]' '["node","examples/upper.mjs"]'` and the matching lower-case comparison.

Standard output is a single JSON object. Exit codes:

| Code | Meaning |
| --- | --- |
| 0 | The two stdout texts match |
| 1 | The two stdout texts differ |
| 2 | Arguments were invalid, the input file could not be read, or a process failed |

JSON reports mismatch line numbers. It does not include the original input text, program stdout, or stderr.

## Case-list usage

Pass `--cases`, a JSON file, and the same two argument arrays.

The case file is an array of `{ "id", "input" }` objects. Each `input` is a UTF-8 string sent to both programs on stdin with no added newline.

Matching transforms exit `0`:

```sh
npx differential-test-runner --cases cases.json '["node","upper.mjs"]' '["node","upper.mjs"]'
```

Differing transforms exit `1`:

```sh
npx cli-output-diff --cases cases.json '["node","upper.mjs"]' '["node","lower.mjs"]'
```

The suite report is one JSON object with `completed`, `mismatched`, and `results`. Cases run in order. A stdout mismatch is recorded and the suite continues. A process failure stops the suite and exits `2`.

| Code | Meaning |
| --- | --- |
| 0 | Every case matched |
| 1 | At least one case differed |
| 2 | The case file was invalid, unreadable, or a process failed |

## Comparison rules

- Texts are compared as UTF-8 lines.
- CRLF is treated as LF.
- One trailing LF is ignored. Other empty records are kept.
- By default the result lists at most 20 mismatch line numbers and still reports the full mismatch count.
- A non-zero exit, timeout, or oversized output is a process failure, not a text mismatch.

Default process limits are 5 seconds and 4 MiB of output per program.

## Safety

Only run programs you already trust on your machine. Arguments are passed without a shell. Do not use this tool to execute untrusted input as a command.

## License

MIT
