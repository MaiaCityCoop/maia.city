// I-209 The Ladder's proof runner. A gate with runner 'proof' is planned and measured like a test
// or a metric: it runs `lake build` in its spec.path and counts 1 only for a build that succeeded
// with no sorry. The Lean toolchain is one pinned release (version and SHA-256), the same in
// lean/lean-toolchain, fetched before measuring and only when a proof gate is planned. The first
// proofs (lean/Ladder/Rule.lean) hold the gate pass rule of api/gates/rule.ts: the ratchet only
// tightens, and a rule isLooser calls not looser accepts nothing new.
// Hermetic: a stub `lake` on PATH stands in for Lean here; CI's proofs job builds the real thing.
import { afterAll, describe, expect, test } from 'bun:test';
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	realpathSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const dirs: string[] = [];
afterAll(() => {
	for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** A workspace and a stub lake that records its arguments and answers with `script`. */
function stub(script: string) {
	const ws = realpathSync(mkdtempSync(join(tmpdir(), 'i209-ws-')));
	const bin = mkdtempSync(join(tmpdir(), 'i209-bin-'));
	dirs.push(ws, bin);
	mkdirSync(join(ws, 'lean'), { recursive: true });
	writeFileSync(
		join(bin, 'lake'),
		`#!/bin/sh\necho "$PWD $*" > "${join(bin, 'args')}"\n${script}\n`
	);
	chmodSync(join(bin, 'lake'), 0o755);
	return { ws, bin, args: () => readFileSync(join(bin, 'args'), 'utf8').trim() };
}

async function measureWith(script: string) {
	const s = stub(script);
	const { measure } = await import('../scripts/gate-measure');
	const path = process.env.PATH;
	process.env.PATH = `${s.bin}:${path}`;
	try {
		const m = await measure(s.ws, { runner: 'proof', spec: { path: 'lean' } });
		return { ...m, args: s.args(), ws: s.ws };
	} finally {
		process.env.PATH = path;
	}
}

describe('runner proof', () => {
	test('a clean lake build in spec.path counts 1', async () => {
		const m = await measureWith('echo "Build completed successfully."; exit 0');
		expect(m.value).toBe(1);
		expect(m.args).toBe(`${m.ws} --dir lean build`);
	});
	test('a build that uses sorry counts 0', async () => {
		const m = await measureWith(
			`echo "warning: ./Ladder/Rule.lean:1:8: declaration uses 'sorry'"; exit 0`
		);
		expect(m.value).toBe(0);
	});
	test('a failed build counts 0', async () => {
		const m = await measureWith('echo "error: unsolved goals"; exit 1');
		expect(m.value).toBe(0);
	});
	test('proof gates are planned with tests and metrics', async () => {
		const { RUNNABLE } = await import('../api/ops/open-work');
		expect(RUNNABLE).toContain('proof');
	});
});

describe('the pinned toolchain', () => {
	test('lean-toolchain and scripts/lean.ts name one released version with its SHA-256', async () => {
		const { LEAN } = await import('../scripts/lean');
		expect(read('lean/lean-toolchain').trim()).toBe(`leanprover/lean4:v${LEAN.version}`);
		expect(LEAN.version).toMatch(/^\d+\.\d+\.\d+$/);
		expect(LEAN.url).toContain(`/v${LEAN.version}/`);
		expect(LEAN.sha256).toMatch(/^[0-9a-f]{64}$/);
	});
	test('the gate runner fetches it before measuring, only when a proof gate is planned', async () => {
		const runner = read('delivery/runner.ts');
		const prep = runner.indexOf('await forProofs(checks.map');
		expect(prep).toBeGreaterThan(0);
		expect(runner.indexOf('await collect(')).toBeGreaterThan(prep);
		expect(runner).toContain('sandboxPath(await toolchain())');
		const { forProofs } = await import('../scripts/lean');
		const path = process.env.PATH;
		await forProofs([{ runner: 'test' }, { runner: 'metric' }]);
		expect(process.env.PATH).toBe(path);
	});
	test('CI builds the proofs and runs the differential test, with the toolchain cached', () => {
		const ci = read('.github/workflows/ci.yml');
		expect(ci).toContain('bun run proofs');
		expect(ci).toMatch(
			/path: ~\/\.cache\/lean\s+key: lean-\$\{\{ steps\.lean\.outputs\.version \}\}/
		);
		expect(JSON.parse(read('package.json')).scripts.proofs).toBe('bun scripts/lean.ts');
	});
});

describe('the first proofs', () => {
	const rule = read('lean/Ladder/Rule.lean');
	test('the ratchet and isLooser are proved, with no sorry and no axiom', () => {
		for (const name of [
			'judge_within_rule',
			'ratchet_tightens',
			'not_looser_sound',
			'exact_holds_target'
		])
			expect(rule).toContain(`theorem ${name}`);
		expect(rule).not.toMatch(/\bsorry\b|^\s*axiom\b|admit/m);
	});
	test('the differential cases agree with the TypeScript on known answers', async () => {
		const { tsAnswer, cases } = await import('../scripts/lean');
		// isLooser, limit, judge none, judge with baseline, improves
		expect(tsAnswer('<= 10 <= 10 5 3')).toBe('0 3 1 0 0');
		expect(tsAnswer('< 10 <= 10 10 12')).toBe('0 10 0 0 1');
		expect(tsAnswer('== 1 >= 1 1 0')).toBe('0 1 1 1 0');
		expect(cases(3)).toEqual(cases(3));
		expect(cases(1000).every((c) => c.split(' ').length === 6)).toBe(true);
	});
});
