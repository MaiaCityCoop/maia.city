// I-349: writes gates/proofs/lean/Ladder/AccessData.lean from api/access (capabilities/*.json and groups.json), the
// files the Lean model of authorize (gates/proofs/lean/Ladder/Access.lean) is proved on. Names become indexes.
// It also writes the TypeScript authorize's answer for every principal kind and capability, which
// the Lean proof agrees_with_typescript holds the model to: the differential test, checked by the
// kernel. gates/access-proved.test.ts holds the written file equal to what this answers now.
//
//   bun scripts/lean-access.ts     writes the file
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { accessGroups, declared, effective, grantsOf, may } from '../api/access';
import type { User } from '../api/identity';

type Cap = { humanOnly?: boolean; grantsAccess?: boolean; clients?: string[] };
type Group = { agent?: boolean; includes?: string[] };
const CAPS: Readonly<Record<string, Cap>> = declared();
const SPEC: {
	roles: Record<string, string[]>;
	clients: Record<string, string[]>;
	groups: Record<string, Group>;
} = accessGroups();

export const DATA_FILE = resolve(
	import.meta.dir,
	'..',
	'gates',
	'proofs',
	'lean',
	'Ladder',
	'AccessData.lean'
);

/** Groups with every include before its includer; throws on an unknown group or a cycle. */
function ordered(groups: Record<string, Group>) {
	const out: string[] = [];
	const visit = (g: string, path: string[]) => {
		if (out.includes(g)) return;
		if (!groups[g]) throw new Error(`unknown group: ${g}`);
		if (path.includes(g)) throw new Error(`group cycle: ${[...path, g].join(' > ')}`);
		for (const i of groups[g].includes ?? []) visit(i, [...path, g]);
		out.push(g);
	};
	for (const g of Object.keys(groups)) visit(g, []);
	return out;
}

/** A set of indexes as a bit mask, a numeral the kernel tests bits of quickly. */
const mask = (xs: number[]) => xs.reduce((m, i) => m | (1n << BigInt(i)), 0n);
const list = (xs: (string | number)[]) => `[${xs.join(', ')}]`;
const bool = (b: unknown) => (b ? 'true' : 'false');
/** Lean list items, one per line, each with its name as a comment after the comma. */
const items = (rows: [string, string][]) =>
	rows.map(([v, note], i) => `    ${v}${i < rows.length - 1 ? ',' : ''} -- ${note}`).join('\n');

/** Every name the files use, as indexes: capabilities, groups (includes first), roles, clients. */
function indexes() {
	const caps = Object.keys(CAPS);
	const groups = ordered(SPEC.groups);
	const roles = Object.keys(SPEC.roles).sort();
	const clientNames = [
		...new Set([
			...Object.keys(SPEC.clients),
			...Object.values(CAPS).flatMap((c) => c.clients ?? [])
		])
	].sort();
	return {
		caps,
		groups,
		roles,
		clientNames,
		cap: (c: string) => caps.indexOf(c),
		group: (g: string) => groups.indexOf(g),
		client: (n: string) => clientNames.indexOf(n)
	};
}
type Ix = ReturnType<typeof indexes>;

/** The spec's four lists, as Lean items. */
function specLines({ caps, groups, roles, clientNames, cap, group, client }: Ix) {
	return {
		caps: caps.map((c): [string, string] => {
			const s = CAPS[c];
			const clients = s.clients ? `some ${list(s.clients.map(client))}` : 'none';
			return [`⟨${bool(s.humanOnly)}, ${bool(s.grantsAccess)}, ${clients}⟩`, `${cap(c)} ${c}`];
		}),
		groups: groups.map((g, i): [string, string] => {
			const s = SPEC.groups[g];
			return [
				`⟨${bool(s.agent)}, ${list((s.includes ?? []).map(group))}, ${list(grantsOf(g).map(cap))}⟩`,
				`${i} ${g}`
			];
		}),
		roles: roles.map((r, i): [string, string] => [list(SPEC.roles[r].map(group)), `${i} ${r}`]),
		clients: clientNames.map((n, i): [string, string] => {
			const own = SPEC.clients[n];
			return [own ? `some ${list(own.map(group))}` : 'none', `${i} ${n}`];
		}),
		// Each group's effective grants as a bit mask (bit i: capability i). The proof masks_checked
		// recomputes the closure in Lean and compares, so this is a claim the kernel checks.
		closures: groups.map((g, i): [string, string] => [
			String(mask([...effective(g)].map(cap))),
			`${i} ${g}`
		])
	};
}

/**
 * The TypeScript's answers for every principal kind it can be asked about: each role, no role,
 * 'system' and an unknown one; a person, and an agent of each client the files name or of none.
 */
function decisionLines({ caps, roles, clientNames, cap }: Ix) {
	const roleKinds: [string | null, string][] = [
		...roles.map((r, i): [string | null, string] => [r, `some ${i}`]),
		[null, 'none'],
		['system', 'none'],
		['no-such-role', 'none']
	];
	const agentKinds: [boolean, string | null, string][] = [
		[false, null, 'none'],
		...clientNames.map((n, i): [boolean, string | null, string] => [true, n, `some ${i}`]),
		[true, 'Some Other Agent', 'none'],
		[true, null, 'none']
	];
	return roleKinds.flatMap(([role, leanRole]) =>
		agentKinds.map(([agent, clientName, leanClient]): [string, string] => {
			const user = { id: 'u', name: 'P', role, liveRole: role, agent, client: clientName } as User;
			const allowed = caps.filter((c) => may(user, c));
			const who = agent ? `agent ${clientName ?? 'with no client'}` : 'person';
			return [
				`(⟨${leanRole}, ${bool(agent)}, ${leanClient}⟩, ${mask(allowed.map(cap))})`,
				`${allowed.length} allowed: ${role ?? 'no role'}, ${who}`
			];
		})
	);
}

/** The Lean data file's text. */
export function accessData(): string {
	const ix = indexes();
	const lines = specLines(ix);
	const decisions = decisionLines(ix);
	return `-- Written by scripts/lean-access.ts from api/access's files (I-349). Do not edit by hand:
-- run \`bun scripts/lean-access.ts\`. gates/access-proved.test.ts holds it current.
import Ladder.AccessSpec
namespace Ladder.Access

/-- api/access's two files. -/
def spec : Spec where
  caps := [
${items(lines.caps)}
  ]
  groups := [
${items(lines.groups)}
  ]
  roles := [
${items(lines.roles)}
  ]
  clients := [
${items(lines.clients)}
  ]

/-- Each group's closure as a bit mask, by group index: Ladder.Access.masks_checked proves them. -/
def closureMasks : List Nat := [
${items(lines.closures)}
]

/-- How many capabilities are declared: indexes below this one. -/
def declared : Nat := ${ix.caps.length}

/-- What the TypeScript authorize allowed each principal kind: bit i for capability i. -/
def allowedByTypescript : List (Principal × Nat) := [
${items(decisions)}
]

end Ladder.Access
`;
}

if (import.meta.main) {
	writeFileSync(DATA_FILE, accessData());
	console.log(`wrote ${join('gates', 'proofs', 'lean', 'Ladder', 'AccessData.lean')}`);
}
