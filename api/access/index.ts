// I-173: who may do what has one source and one enforcement point. capabilities/<area>.json declares
// every capability and the groups that hold it (I-355: one file per area, so adding one touches
// one file); groups.json says which groups a principal is in, from facts about it (its role, the
// agent client acting for it, the CI runner's token), and what a group includes. Nothing is
// granted by default: a capability no group holds is refused, and so is one nobody declared.
// Every op needs one declared capability (its own name unless it names another); other checks
// (MCP, voice, the board's live queries) name theirs. Nothing outside this folder decides access
// (G-206 counts every role, agent or op-list check elsewhere, and must read 0).
import type { CiClaims } from '../ci';
import type { User } from '../identity';
import { OpError, type Op } from '../ops/registry';
import { AREAS } from './capabilities';
import groupsJson from './groups.json';

export type Capability = {
	description: string;
	/** I-355: the groups that hold it (their includers hold it too). */
	groups: string[];
	/** Never for an agent, whoever it acts for (a release signature, a post approval). */
	humanOnly?: boolean;
	/**
	 * I-305: grants access (a role). Human-only whatever humanOnly says, and the op asks the person
	 * for a fresh passkey step-up where the environment holds passkeys (api/ops/passkey.ts).
	 */
	grantsAccess?: boolean;
	/** Only for an agent whose OAuth client is one of these (by its confirmed name, any case). */
	clients?: string[];
	/** The code an agent or client refusal throws (403), instead of forbidden. */
	denied?: string;
	/** The code thrown (403) when no group of the principal grants it, instead of forbidden. */
	refused?: string;
	/** false: browser plumbing, left out of the agents' catalog; who may run it is unchanged. */
	offered?: boolean;
};
type Group = { description: string; agent?: boolean; includes?: string[] };
type Groups = {
	roles: Record<string, string[]>;
	clients: Record<string, string[]>;
	runners: Record<string, string[]>;
	/** I-335: each system principal (a webhook, the schedule) by its id, and its own groups. */
	systems: Record<string, string[]>;
	groups: Record<string, Group>;
};

const CAPS = Object.assign({}, ...Object.values(AREAS)) as Record<string, Capability>;
const SPEC = groupsJson as Groups;

/** Every declared capability, as its area file declares it. */
export const declared = (): Readonly<Record<string, Capability>> => CAPS;

/** What a group grants itself: the capabilities that name it. */
const GRANTS = new Map<string, string[]>();
for (const [name, spec] of Object.entries(CAPS))
	for (const g of spec.groups) GRANTS.set(g, [...(GRANTS.get(g) ?? []), name]);
/** The capabilities a group is named in, its includes' left out. */
export const grantsOf = (group: string): readonly string[] => GRANTS.get(group) ?? [];

/** Capabilities that no op needs, checked where the decision is made. */
const FIELD = [
	'mcp.use',
	'voice.use',
	'board.live',
	'billing.order.any',
	'onboarding.invite.without_citizenship',
	'onboarding.invite.self',
	'brain.unfenced',
	'brain.person_rule',
	'outside.unfenced'
] as const;
export type FieldCapability = (typeof FIELD)[number];
export const fieldCapabilities = (): readonly string[] => FIELD;

/** Every capability a group holds, its includes' too. Throws on an unknown or cyclic group. */
const cache = new Map<string, Set<string>>();
export function effective(group: string, seen: string[] = []): Set<string> {
	const hit = cache.get(group);
	if (hit) return hit;
	const g = SPEC.groups[group];
	if (!g) throw new Error(`unknown group: ${group}`);
	if (seen.includes(group)) throw new Error(`group cycle: ${[...seen, group].join(' > ')}`);
	const all = new Set(grantsOf(group));
	for (const i of g.includes ?? []) for (const c of effective(i, [...seen, group])) all.add(c);
	cache.set(group, all);
	return all;
}

/** The groups a role puts a person in; none for no role or an unknown one. */
export const roleGroups = (role?: string | null): string[] => (role && SPEC.roles[role]) || [];

/** I-443: the agent client a principal acts through, unless its name is only its own word. */
const provedClient = (user: User) =>
	user.agent && !user.claimed ? (user.client ?? undefined) : undefined;

/**
 * The groups a principal is in. An agent client named in groups.json (avenMAIA) has its own
 * groups instead of its person's; any other agent has its person's, less what is human-only. A
 * system principal (built only at the door, api/ops/index.ts) is in the groups its id declares.
 */
export function groupsOf(user: User, ci?: CiClaims): string[] {
	if (ci) return ci.runner === 'billing' ? SPEC.runners.billing : [];
	if (isSystem(user)) return SPEC.systems[user.id] ?? [];
	const client = provedClient(user);
	const own = client ? SPEC.clients[client] : undefined;
	return own ?? roleGroups(user.role);
}

const holds = (groups: string[], capability: string) =>
	groups.some((g) => effective(g).has(capability));

const clientIs = (client: string | undefined, name: string) =>
	new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(client ?? '');

/** Never for an agent: human-only, or it grants access (I-305). */
const peopleOnly = (spec: Capability) => !!(spec.humanOnly || spec.grantsAccess);

/** True when a capability grants access, so its op asks for a passkey step-up (I-305). */
export const grantsAccess = (capability: string) => !!CAPS[capability]?.grantsAccess;

/** I-335: true for a system principal (a webhook, the schedule), for the observed log line. */
export const isSystem = (user: User) => user.role === 'system';

/** True for an agent, a fact about the principal for behaviour that is not access (a recall). */
export const isAgent = (user: User) => user.agent === true;

/**
 * The one enforcement point: returns, or throws OpError 403 with the capability's code. An agent
 * is refused what is human-only first, then anything its groups or its person's do not grant.
 */
export function authorize(user: User, capability: string): void {
	const spec = CAPS[capability];
	if (!spec) throw new OpError(403, 'forbidden');
	const agent = isAgent(user);
	if (agent && peopleOnly(spec)) throw new OpError(403, spec.denied ?? 'forbidden');
	if (spec.clients && !(agent && spec.clients.some((c) => clientIs(provedClient(user), c))))
		throw new OpError(403, spec.denied ?? 'forbidden');
	if (!holds(groupsOf(user), capability)) throw new OpError(403, spec.refused ?? 'forbidden');
	// An agent never has more than the person it acts for.
	if (agent && !holds(roleGroups(user.role), capability))
		throw new OpError(403, spec.refused ?? 'forbidden');
}

/** The codes authorize refuses with (403): forbidden and every capability's own. */
const REFUSALS = new Set([
	'forbidden',
	...Object.values(CAPS).flatMap((c) => [c.denied, c.refused].filter((x): x is string => !!x))
]);
/** True when an op's error is authorize's refusal, not a failure of the op itself. */
export const isRefusal = (code: string) => REFUSALS.has(code);

/** authorize as a yes or no, for a check that changes what is shown rather than refusing. */
export function may(user: User, capability: FieldCapability | string): boolean {
	try {
		authorize(user, capability);
		return true;
	} catch {
		return false;
	}
}

/** True when it is offered to agents at all: declared, not browser plumbing, not human-only. */
const offered = (capability: string) =>
	!!CAPS[capability] && CAPS[capability].offered !== false && !peopleOnly(CAPS[capability]);

/** What an agent's catalog lists: what it may run and is offered to agents. */
export const listedFor = (user: User, capability: string) =>
	offered(capability) && may(user, capability);

/** With no agent named: what some agent, acting for some person, may be offered. */
export const forAgents = (capability: string) =>
	offered(capability) && holds(Object.values(SPEC.roles).flat(), capability);

const RUNNER_GROUPS = Object.values(SPEC.runners).flat();

/**
 * A CI op, for a verified GitHub OIDC token: one no runner holds is unknown here (404, as it is
 * reached through runOp); one another runner holds is forbidden (I-68, I-133).
 */
export function authorizeCi(ci: CiClaims, capability: string): void {
	if (!holds(RUNNER_GROUPS, capability)) throw new OpError(404, 'unknown_op');
	if (!holds(groupsOf({} as User, ci), capability)) throw new OpError(403, 'forbidden');
}

/** An op's capability: the one it names, else its own name. It must be declared. */
export function checkOp<O extends Op>(op: O): O & { capability: string } {
	const capability = op.capability ?? op.name;
	if (!CAPS[capability]) throw new Error(`op ${op.name}: capability ${capability} is not declared`);
	return { ...op, capability };
}

/** I-349: groups.json as it is, for the Lean model's generator (scripts/lean-access.ts). */
export const accessGroups = (): Readonly<Groups> => SPEC;

/** The effective grants, group by capability: test/golden/access/<capability>.json, turned around. */
export function matrix(): Record<string, string[]> {
	return Object.fromEntries(
		Object.keys(SPEC.groups)
			.sort()
			.map((g) => [g, [...effective(g)].sort()])
	);
}
