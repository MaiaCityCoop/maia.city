// I-461: the one row that says which installed version answers (delivery.front_door). Nothing else
// writes it. Each write is one statement that names what it read, so of two deliveries the older
// one can no longer switch, and no version is installed over the one that answers.
import type { Pool } from 'pg';
import type { Active } from './door';

type Db = Pick<Pool, 'query'>;
export const SLOTS = ['apia', 'apib'] as const;
export type Slot = (typeof SLOTS)[number];

/** The version that answers; null before the first switch. */
export async function readActive(db: Db): Promise<Active | null> {
	const { rows } = await db.query<Active & { slot: string | null }>(
		'select slot,candidate as commit,bundle,generation::text from delivery.front_door'
	);
	if (rows.length !== 1) throw Error('Missing pointer');
	return rows[0].slot ? rows[0] : null;
}

/**
 * Takes the free slot for one delivery and takes it away from any other. From here on that slot is
 * overwritten, so the version before can no longer be switched back to.
 */
export async function claimSlot(db: Db, claim: string): Promise<Slot> {
	const { rows } = await db.query<{ claimed: Slot }>(
		`update delivery.front_door set claim=$1,claimed_at=now(),before=null,
 claimed=case when slot=$2 then $3 else $2 end returning claimed`,
		[claim, ...SLOTS]
	);
	if (rows.length !== 1) throw Error('Missing pointer');
	return rows[0].claimed;
}

type Installed = { candidate: string; bundle: string; snapshot: string };
const MIGRATIONS = '(select count(*)::int from schema_migrations)';
/**
 * Switches to what this claim installed. Fails if another delivery took the slot meanwhile. Without
 * `undo` the version before cannot come back: the door no longer holds the key it answers to.
 */
export async function switchTo(db: Db, claim: string, version: Installed, undo = true) {
	const { candidate, bundle, snapshot } = version;
	const { rows } = await db.query<{ generation: string }>(
		`update delivery.front_door set
 before=case when slot is not null and $5 then jsonb_build_object('slot',slot,'candidate',candidate,
  'bundle',bundle,'snapshot',snapshot::text,'migrations',migrations) end,
 slot=claimed,candidate=$2,bundle=$3,snapshot=$4,migrations=${MIGRATIONS},generation=generation+1,switched_at=now(),
 claim=null,claimed=null,claimed_at=null
 where claim=$1 returning generation::text`,
		[claim, candidate, bundle, snapshot, undo]
	);
	if (rows.length !== 1) throw Error('Another delivery took the front door');
	return rows[0].generation;
}

/**
 * Back to the version before, if it is still installed and no migration ran since it was switched on:
 * its code was never tested with a later one. The caller
 * names the generation it wants undone, so a repeated or late undo does nothing. A delivery at work
 * loses its claim: it meant to overwrite the slot that answers from now on.
 */
export async function undoSwitch(db: Db, generation: string) {
	const { rows } = await db.query<{ slot: string }>(
		`update delivery.front_door set slot=before->>'slot',candidate=before->>'candidate',
 bundle=before->>'bundle',snapshot=(before->>'snapshot')::bigint,before=null,
 generation=generation+1,switched_at=now(),claim=null,claimed=null,claimed_at=null
 where generation=$1 and (before->>'migrations')::int=${MIGRATIONS} returning slot`,
		[generation]
	);
	if (rows.length !== 1) throw Error('Nothing to undo');
	return rows[0].slot;
}
