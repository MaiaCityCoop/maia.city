import { parsePreview } from '../api/gates/preview';
import { defHash } from '../api/gates/def-hash';
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { expect, test } from 'bun:test';
import {
	symlinkSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { useBrain } from '../test/helpers/brain';

const { run, sql } = useBrain('gates-local');

const b64 = (s: string) => Buffer.from(s).toString('base64');
const hash = (s: string) => bytesToHex(blake3(new TextEncoder().encode(s)));

test('gate.preview is one row per gate with full hashes and no executable bytes', async () => {
	const intent = await run('intent.create', { title: 'Holds the gates' });
	await sql(`UPDATE intent SET state = 'defined' WHERE id = $1`, [intent.id]);
	const made = [];
	for (let i = 0; i < 20; i++) {
		const g = await run('gate.define', {
			intent: intent.id,
			title: `A long title that a preview never needs to carry along, number ${i}`,
			runner: i % 2 ? 'metric' : 'test',
			spec: { path: `gates/compact-${i}.test.ts` },
			rule: i % 2 ? '<= 10' : '== 1',
			strength: 'tested',
			scope: 'referenced',
			source: { base64: b64(`// source ${i}\n${'x'.repeat(2000)}`) }
		});
		made.push(g);
	}
	const preview = await run('gate.preview', { intent: intent.id });
	expect(preview.columns).toEqual([
		'name',
		'runner',
		'path',
		'test',
		'rule',
		'tolerance',
		'baseline',
		'main',
		'def',
		'source'
	]);
	const mine = preview.gates.filter((r: unknown[]) => String(r[2]).startsWith('gates/compact-'));
	expect(mine).toHaveLength(20);
	const text = JSON.stringify(preview);
	expect(text).not.toContain('A long title');
	expect(text).not.toContain(made[0].id);
	expect(text).not.toContain('base64');
	const first = mine.find((r: unknown[]) => r[2] === 'gates/compact-0.test.ts');
	expect(first.slice(0, 5)).toEqual([
		expect.stringMatching(/^G-\d+$/),
		'test',
		first[2],
		null,
		'== 1'
	]);
	expect(first[8]).toBe(made[0].def_hash);
	expect(first[9]).toBe(
		hash(
			`// source 0\nxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`
		)
	);
	expect(parsePreview(preview).mapping.length).toBe(preview.gates.length);
});

test('local measurement refuses changed, absent or symlinked sources without replacing files', async () => {
	const { checkGates } = await import('../scripts/gates-changed');
	const ws = mkdtempSync(join(tmpdir(), 'gates-local-'));
	try {
		mkdirSync(join(ws, 'scripts'));
		const planned = 'console.log(3)\n';
		const stale = 'console.log(99)\n';
		const red = 'console.log(42)\n';
		writeFileSync(join(ws, 'scripts/differs.ts'), stale);
		writeFileSync(join(ws, 'scripts/red.ts'), red);
		writeFileSync(join(ws, 'scripts/same.ts'), planned);
		const row = (name: string, path: string, source: string) => [
			name,
			'metric',
			path,
			null,
			'<= 5',
			0,
			null,
			null,
			defHash({
				runner: 'metric',
				spec: { path },
				rule: '<= 5',
				tolerance: 0,
				source_hash: hash(source)
			}),
			hash(source)
		];
		const preview = {
			intent: 'I-1',
			columns: [
				'name',
				'runner',
				'path',
				'test',
				'rule',
				'tolerance',
				'baseline',
				'main',
				'def',
				'source'
			],
			gates: [
				row('G-1', 'scripts/differs.ts', planned),
				row('G-2', 'scripts/red.ts', red),
				row('G-3', 'scripts/same.ts', planned),
				row('G-4', 'scripts/missing.ts', planned)
			]
		};
		const parsed = parsePreview(preview);
		await expect(checkGates(ws, parsed)).rejects.toThrow('Source mismatch');
		await expect(checkGates(ws, parsed, new Set(['G-4']))).rejects.toThrow('Missing source');
		expect(readFileSync(join(ws, 'scripts/differs.ts'), 'utf8')).toBe(stale);
		expect(existsSync(join(ws, 'scripts/missing.ts'))).toBe(false);
		symlinkSync('same.ts', join(ws, 'scripts/missing.ts'));
		await expect(checkGates(ws, parsed, new Set(['G-4']))).rejects.toThrow('Source mismatch');
		expect(await checkGates(ws, parsed, new Set(['G-2', 'G-3']))).toMatchObject([
			{ name: 'G-2', value: 42, status: 'fail' },
			{ name: 'G-3', value: 3, status: 'pass' }
		]);
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});

test('a worker runs the lanes and then the gate check before every push', () => {
	const worker = readFileSync('cloud/worker.md', 'utf8');
	const build = worker.slice(worker.indexOf('5. Build it'), worker.indexOf('6. Run'));
	expect(build.indexOf('`bun run ci:lanes`')).toBeGreaterThan(-1);
	expect(build.indexOf('bun run gates:changed')).toBeGreaterThan(
		build.indexOf('`bun run ci:lanes`')
	);
	expect(build).toContain('sources');
	expect(build).not.toMatch(/unknown_op/);
	// Defined before built: the board shows the intent as defined while its code is written.
	const define = worker.slice(worker.indexOf('4. If the trace'), worker.indexOf('5. Build it'));
	expect(define).toMatch(/define it first, before you write\s+any code/);
	// Every place that runs the lanes before a push (a new draft, a fix round) runs the gate check next.
	const lanes = [...worker.matchAll(/bun run ci:lanes/g)].map((m) => m.index);
	expect(lanes.length).toBeGreaterThan(1);
	for (const at of lanes) expect(worker.slice(at, at + 400)).toContain('bun run gates:changed');
});
