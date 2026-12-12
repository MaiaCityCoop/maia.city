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
export async function pausedActors(ctx: OpContext) {
	return (await snapshotsActive(ctx)) ? ['pipeline', 'nightly'] : [];
}
