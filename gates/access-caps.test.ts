// G (I-173) Capabilities are the one source of truth for access, and nothing is open by default.
// What this pins, whatever the engine underneath looks like:
//   - api/access/capabilities/<area>.json declares every capability and the named groups that hold
//     it (I-355); api/access/groups.json says what a group includes and which groups a principal is
//     in (by role, by the agent client acting, by the CI runner). Nothing else grants anything.
//   - every op needs exactly one declared capability (its own name unless it names another): an
//     op whose capability is not declared does not register.
//   - a principal in no group is refused everything; a group grants only declared capabilities.
//   - a human-only capability (a release signature, a post approval) is never granted to an
//     agent, and an agent never has more than the person it acts for.
//   - CI capabilities belong to the runners alone, each runner to its own (I-68, I-133).
//   - the effective grants are golden, one file per capability, so every change is a diff.
// That the decisions live only there is counted by gates/arch/access-outside-caps.ts (== 0).
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { useBrain } from '../test/helpers/brain';

useBrain('access-caps');

type Groups = {
	roles: Record<string, string[]>;
	runners: Record<string, string[]>;
	groups: Record<string, { agent?: boolean; includes?: string[] }>;
};
const groupsSpec = (): Groups => JSON.parse(readFileSync('api/access/groups.json', 'utf8'));

const access = () => import('../api/access');
const capsSpec = async () => ({ capabilities: (await access()).declared() });
const registry = () => import('../api/ops');

/** Signed in, but with no role: in no group. */
const nobody = { id: 'u-nobody', name: 'Nobody', agent: false };
const admin = { id: 'u-admin', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const agent = { ...admin, agent: true, client: 'Claude Code' };

test('every op needs one declared capability, and every declared one is used', async () => {
	const declared = new Set(Object.keys((await capsSpec()).capabilities));
	const { allOps } = await registry();
	const used = new Set<string>();
	for (const op of allOps()) {
		expect(typeof op.capability, op.name).toBe('string');
		expect(declared.has(op.capability), `${op.name} needs ${op.capability}`).toBe(true);
		used.add(op.capability);
	}
	const { fieldCapabilities } = await access();
	for (const c of fieldCapabilities()) used.add(c);
	expect([...declared].filter((c) => !used.has(c))).toEqual([]);
});

test('an op whose capability is not declared does not register', async () => {
	const { checkOp } = await access();
	const z = await import('zod');
	const base = {
		name: 'x.y',
		kind: 'query',
		description: '',
		input: z.object({}),
		run: async () => 0
	};
	expect(() => checkOp(base as never)).toThrow();
	expect(() => checkOp({ ...base, capability: 'no.such.capability' } as never)).toThrow();
});

test('nothing is granted by default: no group, no access, for every op', async () => {
	const { authorize, groupsOf } = await access();
	expect(groupsOf(nobody as never)).toEqual([]);
	for (const c of Object.keys((await capsSpec()).capabilities))
		expect(() => authorize(nobody as never, c), c).toThrow();
	expect(() => authorize(admin as never, 'no.such.capability')).toThrow();
	const { allOps, runOp } = await registry();
	for (const op of allOps()) {
		const refused = await runOp(op.name, {}, nobody as never).then(
			() => null,
			(e: { status?: number }) => e.status
		);
		expect(refused, op.name).toBe(403);
	}
});

test('capabilities name only defined groups, which include through acyclic includes', async () => {
	const { groups, roles, runners } = groupsSpec();
	for (const [c, spec] of Object.entries((await capsSpec()).capabilities)) {
		expect(spec.groups.length, `${c} is held by some group`).toBeGreaterThan(0);
		for (const g of spec.groups) expect(groups[g], `${c} names ${g}`).toBeDefined();
	}
	for (const [name, g] of Object.entries(groups))
		for (const i of g.includes ?? []) expect(groups[i], `${name} includes ${i}`).toBeDefined();
	for (const g of [...Object.values(roles), ...Object.values(runners)].flat())
		expect(groups[g], g).toBeDefined();
	const { effective } = await access();
	for (const name of Object.keys(groups)) expect(() => effective(name)).not.toThrow();
});

test('human-only capabilities never reach an agent; an agent never exceeds its person', async () => {
	const human = Object.entries((await capsSpec()).capabilities)
		.filter(([, c]) => c.humanOnly)
		.map(([n]) => n);
	expect(human).toEqual(expect.arrayContaining(['release.sign', 'stories.approve']));
	const { groups } = groupsSpec();
	const { effective, authorize, groupsOf } = await access();
	for (const c of human) {
		expect(() => authorize(admin as never, c), c).not.toThrow();
		expect(() => authorize(agent as never, c), c).toThrow();
	}
	const mine = new Set(groupsOf(admin as never).flatMap((g: string) => [...effective(g)]));
	for (const [name, g] of Object.entries(groups))
		if (g.agent) for (const c of effective(name)) expect(mine.has(c), `${name}: ${c}`).toBe(true);
	for (const g of groupsOf(agent as never))
		for (const c of effective(g)) expect(mine.has(c), `agent ${g}: ${c}`).toBe(true);
	const { catalog } = await registry();
	for (const c of catalog(undefined, agent as never)) expect(human, c.name).not.toContain(c.name);
});

test('CI capabilities are the runners’ alone, each runner its own', async () => {
	const { runners, roles } = groupsSpec();
	const { effective, authorizeCi } = await access();
	const held = (gs: string[]) => new Set(gs.flatMap((g) => [...effective(g)]));
	const people = held(Object.values(roles).flat());
	const sets = Object.entries(runners).map(([r, gs]) => [r, held(gs)] as const);
	for (const [r, caps] of sets) {
		for (const c of caps) expect(people.has(c), `${r}: ${c}`).toBe(false);
		for (const [other, theirs] of sets)
			if (other !== r)
				for (const c of caps) expect(theirs.has(c), `${r}/${other}: ${c}`).toBe(false);
	}
	const ci = (runner?: string) => ({ runner }) as never;
	expect(() => authorizeCi(ci('billing'), 'billing.sync')).not.toThrow();
	expect(() => authorizeCi(ci(), 'billing.sync')).toThrow('forbidden');
	expect(() => authorizeCi(ci('billing'), 'intent.get')).toThrow('unknown_op');
});

test('the effective grants are the golden files: every change is a reviewed diff', async () => {
	const { holders, readAccess } = await import('../scripts/golden');
	expect(readAccess()).toEqual(await holders());
});
