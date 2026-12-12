import { config, isPglite } from '../config';
import { OpError, type OpContext } from './registry';

// An initialized stream owns coordination even when no batch is ready.
export async function snapshotsActive(ctx: OpContext, lock = false) {
	const [stream] = await ctx.db.query(
		'SELECT singleton FROM delivery.stream' + (lock ? ' FOR UPDATE' : '')
	);
	if (!stream) return false;
	if (!config.github.acceptSnapshots && !isPglite) throw new OpError(403, 'not_live');
	return true;
}

// Serialize edits with intent.submit. Query again after acquiring the row lock
// so a concurrent commit is visible under READ COMMITTED.
export async function assertRevisionEditable(ctx: OpContext, id: string) {
	await ctx.db.query('SELECT id FROM intent WHERE id=$1 FOR UPDATE', [id]);
	const [pinned] = await ctx.db.query(
		"SELECT 1 FROM delivery.change WHERE intent=$1 AND state IN ('ready','checking','verified')",
		[id]
	);
	if (pinned) throw new OpError(400, 'revision_pinned');
}
