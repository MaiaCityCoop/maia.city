// I-207: property tests for the pure kernel that decides access. Each property is
// checked on many generated cases from a seeded generator (MAIA_SEED, 1 by default), so a run is
// the same everywhere and a failure names the seed and the case. No dependency: a 32-bit
// mulberry generator is enough to explore these small input spaces.
import { describe, expect, test } from 'bun:test';
import groupsJson from '../api/access/groups.json';
import { declared, effective, grantsOf, may, roleGroups } from '../api/access';
import type { User } from '../api/identity';

const SEED = Number(process.env.MAIA_SEED ?? 1);
const RUNS = 2000;
function rng(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
/** Runs a property on RUNS cases; a failure names the seed and the case. */
function forAll<T>(gen: (r: () => number) => T, prop: (x: T) => void) {
	const r = rng(SEED);
	for (let i = 0; i < RUNS; i++) {
		const x = gen(r);
		try {
			prop(x);
		} catch (e) {
			throw new Error(`MAIA_SEED=${SEED} case ${i}: ${JSON.stringify(x)}\n${(e as Error).message}`);
		}
	}
}

describe('access (api/access)', () => {
	const caps = Object.keys(declared());
	const spec = declared() as Record<string, { humanOnly?: boolean }>;
	const groups = groupsJson.groups as Record<string, { includes?: string[] }>;
	const roles = [...Object.keys(groupsJson.roles), 'nobody', null];
	const clients = [...Object.keys(groupsJson.clients), 'Claude Code', null];
	const user = (r: () => number): User =>
		({
			id: 'u',
			name: 'u',
			role: pick(r, roles),
			liveRole: null,
			agent: r() < 0.5,
			client: pick(r, clients)
		}) as unknown as User;
	const cap = (r: () => number) => (r() < 0.1 ? `undeclared.${int(r, 0, 9)}` : pick(r, caps));

	test('deny by default: what nobody declared is refused to everyone', () =>
		forAll(user, (u) => expect(may(u, 'nobody.declared.this')).toBe(false)));

	test('a principal with no known role holds nothing', () =>
		forAll(
			(r) => ({ ...user(r), role: pick(r, ['nobody', null]), agent: false }) as unknown as User,
			(u) => expect(caps.some((c) => may(u, c))).toBe(false)
		));

	test("an agent never holds more than its person's groups grant, and never what is human-only", () =>
		forAll(
			(r) => ({ u: user(r), c: cap(r) }),
			({ u, c }) => {
				if (!u.agent || !may(u, c)) return;
				expect(spec[c]?.humanOnly ?? false).toBe(false);
				expect(roleGroups(u.role).some((g) => effective(g).has(c))).toBe(true);
			}
		));

	test('what is allowed is granted by a group the principal is in', () =>
		forAll(
			(r) => ({ u: { ...user(r), agent: false, client: null } as unknown as User, c: cap(r) }),
			({ u, c }) => {
				if (may(u, c)) expect(roleGroups(u.role).some((g) => effective(g).has(c))).toBe(true);
			}
		));

	test('a group holds its grants and everything its includes hold, and nothing undeclared', () => {
		for (const [name, g] of Object.entries(groups)) {
			const all = effective(name);
			for (const c of grantsOf(name)) expect(all.has(c)).toBe(true);
			for (const i of g.includes ?? []) for (const c of effective(i)) expect(all.has(c)).toBe(true);
			for (const c of all) expect(caps).toContain(c);
		}
	});
});
