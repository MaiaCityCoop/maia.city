// I-408 (a slice of I-402): the gate set of a main commit is the gate files that commit carries, by
// hash. A push run on main, next or live measures each gate whose file its commit holds at the
// version whose source is that file (its git object id in the commit's tree, read by the judge),
// whatever the active pointer says. A PR is still measured at the active and proposed versions, so
// it cannot weaken its own gates by editing their files.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { createHash } from 'node:crypto';
import { activeGate } from '../test/helpers/active-gate';

useLocal('carried');

const sha = (c: string) => c.repeat(40);
/** A file's git object id: sha1 of "blob <length>\0" and its bytes. */
const oid = (text: string) => {
	const bytes = Buffer.from(text);
	return createHash('sha1')
		.update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes]))
		.digest('hex');
};
const entry = (path: string, text: string) => ({
	path,
	type: 'blob' as const,
	mode: '100644',
	sha: oid(text)
});

test('a push plan takes the version its commit carries; a PR keeps the locked versions', async () => {
	const ops: any = await import('../api/ops');
	const { setForge } = await import('../api/forge');
	const admin = { id: 'u-c', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
	const run = (name: string, input: object): any => ops.runOp(name, input, admin);

	const PATH = 'gates/x.test.ts';
	// Each commit's files: a and c carry v1 (c reverts b), b carries v2, d carries a file no version has.
	const files: Record<string, Record<string, string>> = {
		[sha('a')]: { [PATH]: '// v1', 'README.md': 'a' },
		[sha('b')]: { [PATH]: '// v2', 'README.md': 'b' },
		[sha('c')]: { [PATH]: '// v1', 'README.md': 'c' },
		[sha('d')]: { [PATH]: '// edited, never proposed', 'README.md': 'd' },
		[sha('e')]: { [PATH]: '// v2', 'README.md': 'e' }
	};
	setForge({
		check: async () => {},
		pulls: async () => ({}),
		history: async () => [],
		tree: async (commit) =>
			Object.entries(files[commit] ?? {}).map(([path, text]) => entry(path, text))
	});

	const def = (source: string, extra: object = {}) => ({
		title: source,
		runner: 'test',
		spec: { path: PATH },
		rule: '== 1',
		strength: 'tested',
		scope: 'global',
		source: { base64: Buffer.from(source).toString('base64') },
		...extra
	});
	const ci = (
		name: string,
		input: object,
		commit: string,
		runId: string,
		ref = 'refs/heads/main',
		pr: number | null = null
	): any =>
		ops.runCiOp(name, input, {
			sha: commit,
			ref,
			pr,
			event: pr == null ? 'push' : 'pull_request',
			runId
		});
	const planned = async (commit: string, runId: string, ref?: string, pr?: number) =>
		Object.fromEntries(
			(await ci('gate.plan', {}, commit, runId, ref, pr ?? null)).gates.map((g: any) => [
				g.gate_id,
				g.def_hash
			])
		);

	const v1 = await activeGate(admin, def('// v1'));
	const v2 = await activeGate(admin, { ...def('// v2'), id: v1.id });
	// A gate whose source lives only on live (not in any commit): planned at its active version.
	const liveOnly = await activeGate(admin, {
		...def('// live only'),
		spec: { path: 'gates/live-only.test.ts' }
	});

	// The active pointer is at v2. Commit a carries v1's file: main measures v1 there.
	expect(await planned(sha('a'), 'r-a')).toEqual({
		[v1.id]: v1.def_hash,
		[liveOnly.id]: liveOnly.def_hash
	});
	expect(await planned(sha('b'), 'r-b')).toEqual({
		[v1.id]: v2.def_hash,
		[liveOnly.id]: liveOnly.def_hash
	});
	// c reverts b on main: the gate set follows the files, with no un-apply by anyone.
	expect((await planned(sha('c'), 'r-c'))[v1.id]).toBe(v1.def_hash);
	// next and live are judged by the files they carry too.
	expect((await planned(sha('c'), 'r-c-next', 'refs/heads/next'))[v1.id]).toBe(v1.def_hash);
	expect((await planned(sha('b'), 'r-b-live', 'refs/heads/live'))[v1.id]).toBe(v2.def_hash);

	// A stale activation (G-98 on 2026-12-10) puts v1 back on the pointer; main's file still says v2.
	await activeGate(admin, { ...def('// v1'), id: v1.id });
	expect((await planned(sha('e'), 'r-e'))[v1.id]).toBe(v2.def_hash);

	// A file no version has keeps today's plan: never fewer gates (G-346).
	expect((await planned(sha('d'), 'r-d'))[v1.id]).toBe(v1.def_hash);

	// A PR is planned at the locked versions whatever its files say: it cannot weaken its gates.
	expect((await planned(sha('e'), 'r-pr', 'refs/pull/5/merge', 5))[v1.id]).toBe(v1.def_hash);

	// The judge accepts the carried version a push run was planned with, and the run is green on it.
	const report = (def_hash: string) => ({ gate_id: v1.id, def_hash, value: 1 });
	expect((await ci('gate.report', report(v2.def_hash), sha('e'), 'r-e')).pass).toBe(true);
	await ci(
		'gate.report',
		{ gate_id: liveOnly.id, def_hash: liveOnly.def_hash, value: 1 },
		sha('e'),
		'r-e'
	);

	// The property, over every commit planned here: each planned gate whose path the commit holds is
	// planned at the version whose source is that file.
	const sources: Record<string, string> = {
		[v1.def_hash]: '// v1',
		[v2.def_hash]: '// v2',
		[liveOnly.def_hash]: '// live only'
	};
	for (const commit of [sha('a'), sha('b'), sha('c'), sha('e')]) {
		const plan = await ci('gate.plan', {}, commit, `prop-${commit[0]}`);
		for (const g of plan.gates) {
			const carried = files[commit]![g.spec.path];
			if (carried != null) expect(oid(sources[g.def_hash]!)).toBe(oid(carried));
		}
	}
});
