// G (I-210) The TLA+ model of the actor engine and its outbox is checked by TLC on every change.
// gates/proofs/models/ActorEngine.tla states the invariants (one step at a
// time per instance, order, each message ended once, step and effects committed together, nothing
// lost, a write sent once unless a drain let it go); scripts/tlc.ts runs TLC on every config in gates/proofs/models/ and holds each to what it must say: no
// error, or, for ActorEngine.strict.cfg, the outbox's at-least-once counterexample (SentOnce), so
// a model that stops reaching that case fails too. TLC is a pinned, released jar checked by SHA-256
// and cached by version; CI's model job runs it, since gates measure nothing over the network.
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { CHECKS, expected, TLC, verdict } from '../scripts/tlc';

const yaml = (p: string) => Bun.YAML.parse(readFileSync(p, 'utf8')) as any;

/** The names a config asks TLC to check. */
function named(cfg: string) {
	const text = readFileSync(cfg, 'utf8').replace(/\\\*.*$/gm, '');
	const block = (h: string) =>
		new RegExp(`^${h}\\s*\\n((?:[ \\t]+\\w+[ \\t]*\\n?)+)`, 'm').exec(text)?.[1]?.match(/\w+/g) ??
		[];
	return [...block('INVARIANTS'), ...block('PROPERTIES')];
}

test('every config in gates/proofs/models/ is checked, and every name it checks is defined in its spec', () => {
	const cfgs = readdirSync('gates/proofs/models')
		.filter((f) => f.endsWith('.cfg'))
		.map((f) => `gates/proofs/models/${f}`);
	expect(CHECKS.map((c) => c.cfg).sort()).toEqual(cfgs.sort());
	for (const c of CHECKS) {
		const spec = readFileSync(c.spec, 'utf8');
		const names = named(c.cfg);
		expect({ cfg: c.cfg, checks: names.length > 0 }).toEqual({ cfg: c.cfg, checks: true });
		for (const n of names)
			expect({ cfg: c.cfg, n, defined: new RegExp(`^${n}\\s*==`, 'm').test(spec) }).toEqual({
				cfg: c.cfg,
				n,
				defined: true
			});
		if (c.violates) expect(names).toEqual([c.violates]);
	}
	// The engine's model states what the engine promises (I-261).
	expect(named('gates/proofs/models/ActorEngine.cfg')).toEqual(
		expect.arrayContaining([
			'OneStepAtATime',
			'HandledOnce',
			'InOrder',
			'EffectCommitted',
			'NothingLost',
			'SentOnceUnlessLetGo',
			'AllHandled',
			'AllSent'
		])
	);
});

test("TLC's answer is read right: clean, a named violation, or broken", () => {
	const clean = verdict(
		'Model checking completed. No error has been found.\n' +
			'12,345 states generated, 2,048 distinct states found, 0 states left on queue.'
	);
	expect(clean).toEqual({ clean: true, violated: null, broken: false, states: 2048 });
	const bad = verdict(
		'Error: Invariant SentOnce is violated.\nError: The behavior up to this point is:'
	);
	expect(bad).toMatchObject({ clean: false, violated: 'SentOnce', broken: false });
	expect(verdict('Error: Action property TakeoverRaises is violated.').violated).toBe(
		'TakeoverRaises'
	);
	expect(verdict('Error: Temporal properties were violated.').violated).toBe('temporal');
	expect(verdict('Error: Deadlock reached.').violated).toBe('deadlock');
	const broken = verdict('*** Errors: 1\nError: Parsing or semantic analysis failed.');
	expect(broken).toMatchObject({ clean: false, violated: null, broken: true });

	const plain = { spec: 'gates/proofs/models/X.tla', cfg: 'gates/proofs/models/X.cfg' };
	const strict = { ...plain, violates: 'SentOnce' };
	expect(expected(plain, clean)).toBe(true);
	expect(expected(plain, bad)).toBe(false);
	expect(expected(plain, broken)).toBe(false);
	// The strict config must find its counterexample; passing means the model lost that case.
	expect(expected(strict, bad)).toBe(true);
	expect(expected(strict, clean)).toBe(false);
	expect(expected(strict, verdict('Error: Invariant OneHolder is violated.'))).toBe(false);
});

test('TLC is a released jar pinned by SHA-256, and CI runs it on every change from a cache', () => {
	expect(TLC.sha256).toMatch(/^[0-9a-f]{64}$/);
	expect(TLC.url).toBe(
		`https://github.com/tlaplus/tlaplus/releases/download/v${TLC.version}/tla2tools.jar`
	);
	expect(TLC.version).not.toBe('1.8.0');
	expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts.model).toBe('bun scripts/tlc.ts');
	const { model: job } = yaml('.github/workflows/ci.yml').jobs;
	const steps = job.steps as {
		run?: string;
		uses?: string;
		with?: any;
		['timeout-minutes']?: number;
	}[];
	const model = steps.find((s) => s.run === 'bun run model');
	expect(model?.['timeout-minutes']).toBeLessThanOrEqual(15);
	const cache = steps.find(
		(s) => s.uses?.startsWith('actions/cache') && s.with?.path === '~/.cache/tla'
	);
	expect(cache?.with.key).toContain('steps.tlc.outputs.version');
	expect(steps.indexOf(cache!)).toBeLessThan(steps.indexOf(model!));
	expect(JSON.stringify(steps)).not.toMatch(/apt(-get)?\s+install|setup-java/);
});
