import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { fixtureGit } from './helpers/git';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { plan, restore, sourceHash, type Plan } from '../api/gates/snapshot';
import { batches } from '../scripts/gate-measure';
import { checkRehearsal } from '../delivery/rehearse-linux';
import { testFile, verifySources } from '../delivery/verify';
import { releaseFixture } from './helpers/release-fixture';

const yaml = readFileSync('.github/workflows/rehearse-snapshot.yml', 'utf8');
const flow = Bun.YAML.parse(yaml) as any;
const { steps } = flow.jobs.rehearse;

test('only an explicitly pushed rehearsal gets a disposable read-only Linux runner', () => {
	expect(flow.on).toEqual({ push: { branches: ['rehearse/*'] } });
	expect(flow.permissions).toEqual({ contents: 'read' });
	expect(Object.keys(flow.jobs)).toEqual(['rehearse']);
	expect(flow.jobs.rehearse['runs-on']).toBe('ubuntu-24.04');
	expect(flow.jobs.rehearse['timeout-minutes']).toBeLessThanOrEqual(30);
	expect(yaml).not.toMatch(/secrets|id-token|environment:|write-all|upload-artifact|attest-/i);
	expect(steps.filter((s: any) => s.uses).map((s: any) => s.uses)).toEqual([
		'actions/checkout@v4',
		'actions/checkout@v4',
		'./runner/.github/actions/snapshot-runner'
	]);
	for (const i of [0, 2]) expect(steps[i].with['persist-credentials']).toBe(false);
	expect(steps[2].with.ref).toBe('${{ steps.pin.outputs.draft }}');
	expect(steps.at(-1).run).toContain(
		'env -i HOME="$HOME" PATH="$PATH" bun --no-env-file runner/delivery/rehearse-linux.ts'
	);
	const r = spawnSync(process.execPath, ['--no-env-file', 'delivery/rehearse-linux.ts'], {
		env: { ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'fixture' }
	});
	expect(r.status).toBe(1);
	expect(r.stderr.toString()).toContain('Identity forbidden');
});

test('the actual pin step accepts only the named parent and one added regular preview file', () => {
	const cwd = mkdtempSync(join(tmpdir(), 'maia-pin-'));
	const runner = join(cwd, 'runner');
	mkdirSync(runner);
	const git = fixtureGit(runner);
	const commit = () => {
		git('add', '-f', '.');
		git('commit', '-qm', 'test');
		return git('rev-parse', 'HEAD');
	};
	try {
		git('init', '-q');
		writeFileSync(join(runner, 'app'), 'draft');
		const base = commit();
		const file = join(runner, '.rehearsal-preview.json');
		writeFileSync(file, '{}');
		const head = commit();
		const pin = (sha: string, parent: string) =>
			spawnSync('bash', ['-c', steps[1].run], {
				cwd,
				env: {
					PATH: process.env.PATH,
					GITHUB_REF: 'refs/heads/rehearse/' + parent,
					GITHUB_SHA: sha,
					GITHUB_OUTPUT: join(cwd, 'out')
				}
			}).status;
		expect(pin(head, head)).not.toBe(0);
		expect(pin(base, base)).not.toBe(0);
		expect(pin(head, base)).toBe(0);
		expect(git('rev-parse', 'HEAD')).toBe(base);
		expect(readFileSync(join(cwd, 'preview.json'), 'utf8')).toBe('{}');
		expect(readFileSync(join(cwd, 'out'), 'utf8')).toBe('draft=' + base + '\n');
		writeFileSync(file, '{}');
		writeFileSync(join(runner, 'app'), 'changed');
		expect(pin(commit(), base)).not.toBe(0);
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
});

test('local rehearsal verdicts require complete passing readings and an exact candidate archive', () => {
	const cwd = mkdtempSync(join(tmpdir(), 'maia-proof-'));
	try {
		const archive = join(cwd, 'release.tar');
		const candidate = 'a'.repeat(40);
		writeFileSync(archive, releaseFixture(candidate));
		const a = testFile('a'.repeat(64), 'one.test.ts'),
			b = testFile('b'.repeat(64), 'two.test.ts');
		const p = plan([a], [a, b]);
		const check = (readings: unknown, sha = candidate) =>
			checkRehearsal(p, sha, '1'.repeat(64), archive, readings);
		const pass = [a, b].map(({ key }) => ({ key, value: 1 }));
		expect(check(pass)).toMatchObject({ passed: 2, candidate, policy: p.policy });
		expect(() => check(pass, 'b'.repeat(40))).toThrow();
		expect(() => check([pass[0]])).toThrow();
		expect(() => check([pass[0], pass[0]])).toThrow();
		expect(() => check([pass[0], { key: b.key, value: 0 }])).toThrow('two.test.ts');
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
});

test('shuffled rehearsal inputs produce the same ordered two-lane batches as Live', () => {
	const ws = realpathSync(mkdtempSync(join(tmpdir(), 'maia-order-')));
	try {
		const inventory = Array.from({ length: 6 }, (_, index) => {
			const path = `gate-${index}.test.ts`;
			const bytes = Buffer.from(path);
			writeFileSync(join(ws, path), bytes);
			return testFile(sourceHash(bytes), path);
		}).sort((a, b) => b.key.localeCompare(a.key));
		const policy = inventory.slice(0, 4);
		const rehearsal = plan(policy, inventory);
		const extra = rehearsal.candidate.map((g) => g.key);
		expect(extra).toEqual(
			inventory
				.slice(4)
				.map((g) => g.key)
				.sort()
		);
		const live = restore({
			policy: rehearsal.policy,
			required: rehearsal.required,
			extra,
			definitions: inventory
		});
		const groups = (p: Plan) =>
			batches(verifySources(ws, { checks: [...p.protected, ...p.candidate] }), 2);
		expect(groups(rehearsal)).toEqual(groups(live));
		expect(rehearsal).toEqual(live);
		expect(plan([...policy].reverse(), [...inventory].reverse())).toEqual(live);
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});
