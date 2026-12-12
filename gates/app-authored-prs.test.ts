// Only the production App opens a PR.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const tracked = () =>
	Bun.spawnSync(['git', 'ls-files']).stdout.toString().split('\n').filter(Boolean);
const isTest = (f: string) => /(^|\/)(gates|test|e2e)\/|\.test\.tsx?$/.test(f);

test('only live opens PRs through the App', () => {
	const files = tracked().filter((f) => /\.(ts|tsx|sh|yml|md)$/.test(f) && !isTest(f));
	const creates = files.filter((f) =>
		/gh\s+pr\s+create|'pr',\s*'create'|POST[^\n]*\/pulls\b/.test(readFileSync(f, 'utf8'))
	);
	expect(creates).toEqual(['api/forge-pr.ts']);
	expect(
		files.filter(
			(f) =>
				f.startsWith('.github/') &&
				readFileSync(f, 'utf8').includes('actions/create-github-app-token')
		)
	).toEqual([]);
});
test('agents ask live for their PR; they never create it themselves', () => {
	// I-217, I-299: the brief a worker follows is cloud/worker.md; it runs intent.pr, never gh pr create.
	const brief = readFileSync('cloud/worker.md', 'utf8');
	expect(brief).toContain('`intent.pr`');
	expect(brief).not.toMatch(/gh pr create|workflow run/);
	const op = readFileSync('api/ops/intent-pr.ts', 'utf8');
	expect(op).toContain("kind: 'pr'");
	expect(op).toContain('heldBranch');
});

test('only the live deployment passes the App key to the API', () => {
	const files = tracked().filter((f) => /\.(ts|tsx|sh|yml|json)$/.test(f) && !isTest(f));
	const readers = files.filter((f) => /MAIA_BOT_PRIVATE_KEY/.test(readFileSync(f, 'utf8')));
	for (const f of readers) {
		if (f === '.github/workflows/deploy.yml') {
			const lines = readFileSync(f, 'utf8')
				.split('\n')
				.filter((l) => l.includes('MAIA_BOT_PRIVATE_KEY'));
			expect(lines.map((l) => l.trim())).toEqual([
				"MAIA_BOT_PRIVATE_KEY: ${{ github.ref_name == 'live' && secrets.MAIA_BOT_PRIVATE_KEY || '' }}"
			]);
			continue;
		}

		// The API reads it on live only (the judge's check runs); never a script on an agent machine.
		expect(f.startsWith('api/') || f === 'neon.ts', `${f} reads the App key`).toBe(true);
	}
});
