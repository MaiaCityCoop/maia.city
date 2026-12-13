import type { Role, User } from '../../api/identity';

/** A test's actor as tests write it: a literal whose role is a plain string. */
export type Actor = Omit<User, 'role' | 'liveRole'> & { role: string; liveRole: string };

const ROLES: readonly string[] = ['admin', 'traveler'] satisfies Role[];

/** The actor as a User; a role that is not one throws, so a typo cannot pass as a traveler. */
export function asUser(a: Actor): User {
	for (const r of [a.role, a.liveRole]) if (!ROLES.includes(r)) throw new Error(`not a role: ${r}`);
	return a as User;
}

// Only local tests seed historical versions. There is no CI activation endpoint.
export async function seedGateChanges(actor: Actor, intent: string) {
	const { contextFor } = await import('../../api/ops');
	const { db } = contextFor(asUser(actor));
	await db.query(
		`WITH applied AS (
 UPDATE gate_change c SET applied_at=now(),prev_def_hash=g.def_hash,prev_state=g.state
 FROM gate g WHERE c.intent_id=$1 AND c.gate_id=g.id AND c.applied_at IS NULL
 RETURNING c.gate_id,coalesce(c.def_hash,g.def_hash) AS version,c.def_hash IS NULL AS retired
 )
 UPDATE gate g SET state=CASE WHEN a.retired THEN 'retired' ELSE 'active' END,
 def_hash=d.def_hash,runner=d.runner,spec=d.spec,rule=d.rule,
 title=coalesce(d.title,g.title),description=coalesce(d.description,g.description),
 activated_by=$2,activated_at=now(),updated_at=now()
 FROM applied a JOIN gate_def d ON d.gate_id=a.gate_id AND d.def_hash=a.version
 WHERE g.id=a.gate_id`,
		[intent, actor.id]
	);
}

async function fixture<T>(actor: Actor, propose: (intent: string) => Promise<T>): Promise<T> {
	const { runOp } = await import('../../api/ops');
	const user = asUser(actor);
	const { id } = (await runOp('intent.create', { title: 'Gate fixture' }, user)) as { id: string };
	const result = await propose(id);
	await seedGateChanges(actor, id);
	await runOp('intent.move', { intent: id, state: 'archived' }, user);
	return result;
}

export function activeGate(
	actor: Actor,
	input: Record<string, unknown>
): Promise<{ id: string; def_hash: string }> {
	return fixture(actor, async (intent) => {
		const ops = await import('../../api/ops');
		return (await ops.runOp('gate.define', { ...input, intent }, asUser(actor))) as {
			id: string;
			def_hash: string;
		};
	});
}

export function retiredGate(actor: Actor, id: string) {
	return fixture(actor, async (intent) => {
		const ops = await import('../../api/ops');
		return ops.runOp('gate.retire', { id, intent }, asUser(actor));
	});
}
