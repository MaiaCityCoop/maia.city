// G (I-176) An agent never has more access than its human. The admin, 2026-12-09: "any kind of
// agent can never have any more ACC than its human owner. This is a hard gate rule." Checked
// exhaustively, not by example: for every role in groups.json (and none), every agent client named
// there plus Claude Code and an unknown one, and every declared capability, authorize lets the agent
// through only when the person's own groups grant it (their ACC). A group granted to an agent client
// can only narrow what its person has, never widen it; a human-only capability is never an agent's.
// A capability narrowed to named agent clients is still the person's: their groups grant it.
import { expect, test } from 'bun:test';
import groupsJson from '../api/access/groups.json';
import { authorize, declared, effective, may, roleGroups } from '../api/access';

const CAPS = Object.keys(declared());
const ROLES = [...Object.keys(groupsJson.roles), null, 'no-such-role'];
const CLIENTS = [...Object.keys(groupsJson.clients), 'Claude Code', 'Some Other Agent', null];

const person = (role: string | null) =>
	({ id: 'u-subset', name: 'P', role, liveRole: role, agent: false }) as any;
const agentOf = (role: string | null, client: string | null) =>
	({ ...person(role), agent: true, client, session: 's-subset' }) as any;

/** The person's ACC: what their role's groups grant. */
const owns = (role: string | null, cap: string) =>
	roleGroups(role).some((g) => effective(g).has(cap));

test('the check covers every capability, role and agent client', () => {
	expect(CAPS.length).toBeGreaterThan(60);
	expect(ROLES).toContain('admin');
	expect(CLIENTS).toContain('avenMAIA');
});

test('no agent, for any person, may do what that person may not', () => {
	const wider: string[] = [];
	for (const role of ROLES)
		for (const client of CLIENTS)
			for (const cap of CAPS)
				if (may(agentOf(role, client), cap) && !owns(role, cap))
					wider.push(`${client ?? 'agent'} for ${role ?? 'no role'}: ${cap}`);
	expect(wider).toEqual([]);
});

test('a human-only capability is never an agent’s, whoever it acts for', () => {
	const humanOnly = Object.entries(declared())
		.filter(([, c]) => c.humanOnly)
		.map(([k]) => k);
	expect(humanOnly.length).toBeGreaterThan(0);
	for (const role of ROLES)
		for (const client of CLIENTS)
			for (const cap of humanOnly) expect(may(agentOf(role, client), cap)).toBe(false);
});

test('an undeclared capability is refused for agents and people alike', () => {
	for (const role of ROLES) {
		expect(() => authorize(person(role), 'no.such_op')).toThrow();
		for (const client of CLIENTS)
			expect(() => authorize(agentOf(role, client), 'no.such_op')).toThrow();
	}
});

test('what an agent may run and its person may run directly differs only by narrowing', () => {
	for (const role of ROLES)
		for (const cap of CAPS) if (may(person(role), cap)) expect(owns(role, cap)).toBe(true);
});
