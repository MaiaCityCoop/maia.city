// G-281. The holder names exact versions and bytes. Live resolves locations from active
// definitions and proposes every sibling together, without changing the active policy.
import { afterEach, beforeAll, expect, test } from 'bun:test';
import { defHash, sourceHash } from '../api/gates';
import { activeGate, retiredGate } from '../test/helpers/active-gate';
import { ada, bob, useBrain } from '../test/helpers/brain';
import { gateDef, b64, recordingForge } from '../test/helpers/fixtures';

const { provide, run, sql } = useBrain('gate-from-branch');
const person = { id: 'u-sam', name: 'Sam', role: 'admin', liveRole: 'admin', agent: false };
const PUSHED = '1'.repeat(40);
const ELSEWHERE = '3'.repeat(40);
const shared = 'test/fb-a.test.ts';
const other = 'gates/fb-b.test.ts';
const same = 'gates/fb-same.test.ts';
const pushed = new Map([
	[shared, '// a, second version'],
	[other, '// b, second version'],
	[same, '// same']
]);
const bytes = (s: string) => new TextEncoder().encode(s);
const raw = (path: string) => {
	const source = pushed.get(path);
	if (!source) throw new Error('unexpected path');
	return bytes(source);
};
const hash = (path: string) => sourceHash(raw(path));
let claimedBranch: string;
const reads: { path: string; sha: string }[] = [];
let compares = 0;

function fakeGithub(onRead?: () => Promise<void>) {
	const { forge } = recordingForge({
		history: async (ref) => (ref === claimedBranch ? [PUSHED] : [ELSEWHERE]),
		raw: async (path, sha) => {
			reads.push({ path, sha });
			if (path === shared) await onRead?.();
			if (sha !== PUSHED) throw new Error('unexpected source');
			return raw(path);
		}
	});
	provide(
		'forge',
		Object.assign(forge, {
			compare: async () => {
				compares++;
				return [];
			}
		})
	);
}
afterEach(() => {
	reads.length = 0;
	provide('forge', null);
	expect(compares).toBe(0);
});

const fixture = (path: string, rule = '>= 1', tolerance = 0.05) =>
	gateDef(path, {
		title: `Measures ${path}`,
		runner: 'metric',
		rule,
		tolerance,
		scope: 'global',
		source: { base64: b64(path === same ? '// same' : '// first version') }
	});
async function active(path: string, rule?: string, tolerance?: number) {
	const { id, def_hash } = await activeGate(ada, fixture(path, rule, tolerance));
	return { gate: id, expected_def_hash: def_hash, source_hash: hash(path) };
}
type Entry = Awaited<ReturnType<typeof active>>;
let a: Entry, sibling: Entry, b: Entry, unchanged: Entry;
beforeAll(async () => {
	a = await active(shared, '>= 3', 0.02);
	sibling = await active(shared, '>= 2');
	b = await active(other);
	unchanged = await active(same);
});
const request = (intent: string, entries = [a, sibling, b, unchanged]) => ({
	intent,
	commit: PUSHED,
	entries
});
const changes = (id: string) =>
	sql('SELECT gate_id,def_hash FROM gate_change WHERE intent_id=$1 AND applied_at IS NULL', [id]);

let nextPr = 9228;
async function claimed(title: string, by = ada) {
	const i = await run('intent.create', { title }, by);
	const c = await run('intent.claim', { intent: i.id }, by);
	claimedBranch = `avenMAIA/i-from-branch-${i.id}`;
	await run('intent.update', { intent: i.id, branch: claimedBranch, pr_number: nextPr++ }, by);
	return { id: i.id as string, token: c.claim.token as number };
}

test('one read per pinned location proposes all changed versions, preserving each rule', async () => {
	fakeGithub();
	const i = await claimed('Rewords two files');
	const out = await run('gate.from_branch', request(i.id));
	const want = (entry: Entry, path: string, rule: string, tolerance: number) => ({
		gate_id: entry.gate,
		def_hash: defHash({
			runner: 'metric',
			spec: { path },
			rule,
			tolerance,
			source_hash: entry.source_hash
		})
	});
	const expected = [
		want(a, shared, '>= 3', 0.02),
		want(sibling, shared, '>= 2', 0.05),
		want(b, other, '>= 1', 0.05)
	];
	expect(out.commit).toBe(PUSHED);
	expect(out.proposed).toHaveLength(expected.length);
	for (const { gate_id, def_hash } of expected) {
		const path = gate_id === b.gate ? other : shared;
		expect(out.proposed).toContainEqual(
			expect.objectContaining({ gate: gate_id, path, def_hash, source_hash: hash(path) })
		);
	}
	expect(out.skipped).toEqual([{ path: same, why: 'unchanged' }]);
	expect(reads.map((r) => r.path).sort()).toEqual([...pushed.keys()].sort());
	expect(reads.every((r) => r.sha === PUSHED)).toBe(true);
	const saved = await changes(i.id);
	expect(saved).toHaveLength(expected.length);
	expect(saved).toEqual(expect.arrayContaining(expected));
	for (const entry of request(i.id).entries)
		expect((await run('gate.get', { id: entry.gate })).def_hash).toBe(entry.expected_def_hash);
	const stored = await sql('SELECT size FROM blob WHERE hash = $1', [a.source_hash]);
	expect(stored[0]?.size).toBe(raw(shared).length);
	const replay = await run('gate.from_branch', request(i.id));
	expect(replay.proposed).toEqual([]);
	expect(replay.skipped.map((r: { path: string }) => r.path).sort()).toEqual(
		[shared, shared, other, same].sort()
	);
	expect(await changes(i.id)).toEqual(expect.arrayContaining(expected));
});

test('rejects discovery, caller paths, malformed hashes, duplicate and incomplete entries', async () => {
	fakeGithub();
	const { id } = await claimed('Strict manifest');
	for (const input of [
		{ intent: id, commit: PUSHED },
		request(id, []),
		{ ...request(id), path: shared },
		{ ...request(id), entries: [{ ...b, path: other }] },
		request(id, [{ ...b, gate: 'G-1' }]),
		request(id, [{ ...b, source_hash: 'A'.repeat(64) }]),
		request(id, [{ ...b, expected_def_hash: 'a'.repeat(63) }])
	])
		await expect(run('gate.from_branch', input)).rejects.toThrow('bad_input');
	const reject = (entries: Entry[]) =>
		expect(run('gate.from_branch', request(id, entries))).rejects;
	await reject([b, b]).toThrow('duplicate_gate');
	await reject([b, a]).toThrow('incomplete_manifest');
	await reject([{ ...b, expected_def_hash: '0'.repeat(64) }]).toThrow('policy_changed');
	await reject([{ ...b, gate: crypto.randomUUID() }]).toThrow('policy_changed');
	await reject([a, { ...sibling, source_hash: b.source_hash }]).toThrow('source_mismatch');
	expect(reads).toEqual([]);
	expect(await changes(id)).toEqual([]);
});

test('wrong bytes in a later location invalidate the entire batch', async () => {
	fakeGithub();
	const { id } = await claimed('Mismatched raw source');
	await expect(
		run('gate.from_branch', request(id, [a, sibling, { ...b, source_hash: a.source_hash }]))
	).rejects.toThrow('source_mismatch');
	expect(reads).toContainEqual({ path: other, sha: PUSHED });
	expect(await changes(id)).toEqual([]);
});

test('only the session holding the intent claim may call it', async () => {
	fakeGithub();
	const i = await claimed('Held by Ada');
	await expect(run('gate.from_branch', request(i.id), bob)).rejects.toThrow('claimed');
	await run('intent.release', { intent: i.id, token: i.token });
	await expect(run('gate.from_branch', request(i.id))).rejects.toThrow('not_holder');
	await expect(run('gate.from_branch', request(i.id), person)).rejects.toThrow('not_holder');
	expect(reads).toEqual([]);
});

test("the commit must be on the intent's own branch", async () => {
	fakeGithub();
	const i = await claimed('Names a stray commit');
	await expect(run('gate.from_branch', { ...request(i.id), commit: ELSEWHERE })).rejects.toThrow(
		'bad_input'
	);
	await run('intent.update', { intent: i.id, branch: null });
	await expect(run('gate.from_branch', request(i.id))).rejects.toThrow('bad_input');
	expect(reads).toEqual([]);
	const none = await sql(`SELECT 1 FROM gate_change WHERE intent_id = $1`, [i.id]);
	expect(none).toEqual([]);
});

test('without a forge it says so and proposes nothing', async () => {
	const i = await claimed('No GitHub here');
	await expect(run('gate.from_branch', request(i.id))).rejects.toThrow('no_forge');
});

test('a same-holder reclaim during network reads invalidates every proposal', async () => {
	const i = await claimed('Superseded review');
	fakeGithub(async () => {
		await run('intent.release', { intent: i.id, token: i.token });
		await run('intent.claim', { intent: i.id });
	});
	await expect(run('gate.from_branch', request(i.id))).rejects.toThrow('not_holder');
	expect(await sql('SELECT 1 FROM gate_change WHERE intent_id=$1', [i.id])).toEqual([]);
});

test('a pending retirement cannot be overwritten by a batch', async () => {
	fakeGithub();
	const { id } = await claimed('Protected retirement');
	await run('gate.retire', { intent: id, id: b.gate });
	await expect(run('gate.from_branch', request(id))).rejects.toThrow('pending_change');
	expect(await changes(id)).toEqual([{ gate_id: b.gate, def_hash: null }]);
});

test('a new active sibling during a raw read invalidates the batch', async () => {
	const { id } = await claimed('Policy changed mid-read');
	let extra: Entry | undefined;
	fakeGithub(async () => {
		extra = await active(shared, '>= 5');
	});
	try {
		await expect(run('gate.from_branch', request(id))).rejects.toThrow('incomplete_manifest');
		expect(await changes(id)).toEqual([]);
	} finally {
		if (extra) await retiredGate(ada, extra.gate);
	}
});
