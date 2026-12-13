// I-210: TLC checks the TLA+ models in models/ (the actor engine and its outbox, claims and leases;
// I-439: snapshot isolation, cumulative consent and delivery).
// Each check names a spec, a config and what TLC must say: no error, or (for a config that states a
// promise the code does not keep) the one invariant it must find violated, so a model that stops
// reaching that case is caught too. TLC is one pinned jar, fetched once into a cache (CI keeps the
// cache keyed on the version) and checked against its SHA-256; Java comes with the runner image.
// Gates measure nothing over the network, so this runs as CI's `model` job, not as a gate.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** A released TLC, never the rolling v1.8.0 tag (its jar changes under the same name). */
export const TLC = {
	version: '1.7.4',
	url: 'https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar',
	sha256: '936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88'
};

export type Check = { spec: string; cfg: string; violates?: string };

export const CHECKS: Check[] = [
	{ spec: 'models/ActorEngine.tla', cfg: 'models/ActorEngine.cfg' },
	{ spec: 'models/ActorEngine.tla', cfg: 'models/ActorEngine.strict.cfg', violates: 'SentOnce' },
	{ spec: 'models/Claims.tla', cfg: 'models/Claims.cfg' },
	{ spec: 'models/Pipeline.tla', cfg: 'models/Pipeline.cfg' },
	{ spec: 'models/Pipeline.tla', cfg: 'models/Pipeline.stale.cfg', violates: 'FreshConsent' }
];

export type Verdict = {
	/** TLC finished and found no error. */
	clean: boolean;
	/** The invariant or property TLC found violated ('deadlock', 'temporal' for liveness). */
	violated: string | null;
	/** TLC could not check at all (parse error, bad config, crash). */
	broken: boolean;
	states: number | null;
};

/** What TLC's output says. */
export function verdict(out: string): Verdict {
	const named = /Error: (?:Invariant|Action property) (\w+) is violated/.exec(out)?.[1];
	const violated =
		named ??
		(/Error: Deadlock reached/.test(out)
			? 'deadlock'
			: /Error: Temporal properties were violated/.test(out)
				? 'temporal'
				: null);
	const clean = /Model checking completed\. No error has been found\./.test(out);
	const states = /(\d[\d,]*) distinct states found/.exec(out)?.[1];
	return {
		clean,
		violated,
		broken: !clean && !violated,
		states: states ? Number(states.replace(/,/g, '')) : null
	};
}

/** Whether a verdict is what its check expects. */
export const expected = (c: Check, v: Verdict) =>
	c.violates ? v.violated === c.violates : v.clean && !v.violated;

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** The pinned jar from the cache, fetched and verified when missing. */
export async function jar(dir = process.env.TLA_CACHE ?? join(homedir(), '.cache', 'tla')) {
	const path = join(dir, `tla2tools-${TLC.version}.jar`);
	if (existsSync(path) && sha(readFileSync(path)) === TLC.sha256) return path;
	const res = await fetch(TLC.url);
	if (!res.ok) throw new Error(`TLC ${TLC.version}: ${res.status} from ${TLC.url}`);
	const bytes = new Uint8Array(await res.arrayBuffer());
	if (sha(bytes) !== TLC.sha256) throw new Error(`TLC ${TLC.version}: SHA-256 does not match`);
	mkdirSync(dir, { recursive: true });
	writeFileSync(path, bytes);
	return path;
}

/** Runs TLC on one check; answers its verdict and output. */
export async function check(c: Check, jarPath: string, root = process.cwd()) {
	const meta = mkdtempSync(join(tmpdir(), 'tlc-'));
	try {
		const p = Bun.spawn(
			[
				'java',
				'-XX:+UseParallelGC',
				'-cp',
				jarPath,
				'tlc2.TLC',
				'-workers',
				'auto',
				'-metadir',
				meta,
				'-config',
				resolve(root, c.cfg),
				resolve(root, c.spec)
			],
			{ stdout: 'pipe', stderr: 'pipe', cwd: resolve(root, 'models') }
		);
		const [out, err] = await Promise.all([
			new Response(p.stdout).text(),
			new Response(p.stderr).text()
		]);
		await p.exited;
		const output = out + err;
		return { verdict: verdict(output), output };
	} finally {
		rmSync(meta, { recursive: true, force: true });
	}
}

if (import.meta.main) {
	const path = await jar();
	let failed = 0;
	for (const c of CHECKS) {
		const started = performance.now();
		const { verdict: v, output } = await check(c, path);
		const ok = expected(c, v);
		const said = v.clean ? 'no error' : v.violated ? `${v.violated} violated` : 'could not check';
		const want = c.violates ? `${c.violates} violated` : 'no error';
		const s = ((performance.now() - started) / 1000).toFixed(1);
		console.log(
			`${ok ? 'ok  ' : 'FAIL'} ${c.cfg}: ${said} (want ${want}; ${v.states ?? '?'} states, ${s} s)`
		);
		if (!ok) {
			failed++;
			console.log(`::group::TLC output for ${c.cfg}\n${output}\n::endgroup::`);
			console.log(`::error::${c.cfg}: TLC said ${said}, want ${want}`);
		}
	}
	process.exit(failed ? 1 : 0);
}
