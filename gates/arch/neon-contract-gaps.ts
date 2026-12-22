// The adapter contract runs whole against Neon. Counts, so that every part of
// test/contract.test.ts that passes on PGlite also runs on the deployed next branch:
//   - a skipped, conditional or todo test in test/contract.test.ts (skip, skipIf, todo, if,
//     only): on neon a missing key must fail the contract, never hide a half of it;
//   - a workflow step that runs the contract with CONTRACT_TARGET=neon without the
//     object-storage variables (a `neon env pull` naming object-storage, loaded by its --env-file).
// Must be 0.
import { files, report, text } from './lib';

const findings: string[] = [];

const CONTRACT = 'test/contract.test.ts';
text(CONTRACT)
	.split('\n')
	.forEach((line, i) => {
		if (/\b(?:test|it|describe)\.(?:skip|skipIf|todo|if|only)\b/.test(line))
			findings.push(
				`${CONTRACT}:${i + 1} a contract test that may not run: make it run on every target`
			);
	});

const WORKFLOWS = '.github/workflows';
for (const path of files(WORKFLOWS)) {
	if (!/^[^/]+\.ya?ml$/.test(path.slice(WORKFLOWS.length + 1))) continue;
	const lines = text(path).split('\n');
	lines.forEach((line, i) => {
		if (!/CONTRACT_TARGET=neon\b/.test(line)) return;
		// The step's own lines: from its `- name:` (or `- run:`) down to the next step.
		let start = i;
		while (start > 0 && !/^\s*-\s+(?:name|run|uses|if):/.test(lines[start]!)) start--;
		let end = i + 1;
		while (end < lines.length && !/^\s*-\s+(?:name|run|uses|if):/.test(lines[end]!)) end++;
		// Shell continuations (`\` at a line's end) join into one command line.
		const step = lines
			.slice(start, end)
			.join('\n')
			.replace(/\\\n\s*/g, ' ');
		const pull = step.match(
			/env pull[^\n]*--services?[ =][^\n]*object-storage[^\n]*--file[ =](\S+)/
		);
		if (!pull || !step.includes(`--env-file=${pull[1]}`))
			findings.push(
				`${path}:${i + 1} the Neon contract runs without the object-storage keys: pull them with \`neon env pull --services object-storage --file <f>\` and pass --env-file=<f>`
			);
	});
}

report(findings.map((f) => `${f}.`));
