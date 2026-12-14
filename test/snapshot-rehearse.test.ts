import { expect, test } from 'bun:test';
import { fixtureGit } from './helpers/git';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { defHash } from '../api/gates/def-hash';
import { parsePreview, PREVIEW_COLUMNS } from '../api/gates/preview';
import { bind, plan, restore, sourceHash, type Plan } from '../api/gates/snapshot';
import { testFile, verifySources } from '../delivery/verify';
import { batches } from '../scripts/gate-measure';
import { scannerTree } from './helpers/scanner-tree';

const path = 'test/check.test.ts';
const bytes = Buffer.from('test source');
const source = sourceHash(bytes);
const check = {
	runner: 'test' as const,
	filter: 'review',
	rule: '== 1',
	tolerance: 0,
	baseline: null,
	source
};
const preview = (file = path, hash = source) => {
	const original = defHash({
		...check,
		spec: { path: file, name: check.filter },
		source_hash: hash
	});
	return {
		intent: 'I-1',
		columns: PREVIEW_COLUMNS,
		gates: [
			[
				'G-1',
				check.runner,
				file,
				check.filter,
				check.rule,
				0,
				null,
				null,
				original,
				hash
			] satisfies [string, ...unknown[]]
		]
	};
};

test('a single full preview binds runner, filter, path and source in either transport', () => {
	const raw = preview();
	const result = { ok: true, op: 'gate.preview', result: raw };
	const expected = {
		intent: raw.intent,
		mapping: [{ name: 'G-1', original: raw.gates[0][8], ...bind(check, path) }]
	};
	expect(parsePreview(raw)).toEqual(expected);
	expect(parsePreview({ results: [result] })).toEqual(expected);
	for (const invalid of [
		{ results: [result, result] },
		{ results: [{ ...result, ok: false }] },
		{ ...raw, sources: {} },
		{ ...raw, columns: [...raw.columns].reverse() },
		{ ...raw, gates: [...raw.gates, ...raw.gates] }
	])
		expect(() => parsePreview(invalid)).toThrow();
	for (const index of [8, 9]) {
		const changed = preview();
		const full = String(changed.gates[0][index]);
		changed.gates[0][index] = full.slice(0, 12);
		expect(() => parsePreview(changed)).toThrow();
		changed.gates[0][index] = full.slice(0, 63) + (full.endsWith('a') ? 'b' : 'a');
		expect(() => parsePreview(changed)).toThrow('Version mismatch');
	}
});

test('rehearsal checks the committed bytes and never adds missing gates', () => {
	const cwd = mkdtempSync(join(tmpdir(), 'maia-rehearse-'));
	try {
		const git = fixtureGit(cwd);
		git('init', '-q');
		for (const f of scannerTree) {
			mkdirSync(dirname(join(cwd, f)), { recursive: true });
			writeFileSync(join(cwd, f), '');
		}
		writeFileSync(join(cwd, path), bytes);
		git('add', '-f', '.');
		git('commit', '-qm', 'fixture');
		const run = (input: unknown, ...files: string[]) => {
			writeFileSync(join(cwd, 'preview.json'), JSON.stringify(input));
			return Bun.spawnSync(
				[
					process.execPath,
					'--no-env-file',
					resolve('delivery/rehearse.ts'),
					'preview.json',
					...files
				],
				{ cwd }
			);
		};
		const good = run(preview());
		expect(good.exitCode).toBe(0);
		const required = bind(check, path);
		expect(JSON.parse(good.stdout.toString())).toMatchObject({
			base: git('rev-parse', 'HEAD'),
			required: 1,
			policy: plan([required], [required]).policy,
			tracked: 1,
			extra: 1
		});
		expect(run(preview(), 'sources.json').stderr.toString()).toContain('Usage');
		expect(run(preview(path, '0'.repeat(64))).stderr.toString()).toContain('Source mismatch');
		writeFileSync(join(cwd, 'extra.test.ts'), bytes);
		expect(run(preview('extra.test.ts')).stderr.toString()).toContain('Untracked source');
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
