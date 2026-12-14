// I-462: a start is the scarce thing, so a reviewer that live started may take up to two more small
// commits that still wait for a start. Each keeps its own task, head and verdict.
import { holderOf } from './intent-edit';
import { WAITING } from '../shared';
import type { OpContext } from './registry';

/** Reviews one session gives at most, and the files a commit may change to count as small. */
const IN_ONE_SESSION = 3;
const SMALL = 12;

export type NextReview = { intent: string; name: string; head: string; task: string };

export async function nextReview(ctx: OpContext): Promise<NextReview | null> {
	const [next] = await ctx.db.query<NextReview>(
		`UPDATE forge_outbox o SET error = NULL, sent_at = now(), parked_at = NULL,
		  body = o.body || jsonb_build_object('session', $1::text)
		 FROM intent i WHERE i.id::text = o.body->>'intent' AND o.id = (
		  SELECT w.id FROM forge_outbox w WHERE w.kind = 'review' AND w.error = '${WAITING}'
		   AND (w.body->>'files')::int <= ${SMALL}
		   AND (SELECT count(*) FROM forge_outbox h WHERE h.kind = 'review' AND h.body->>'session' = $1) < ${IN_ONE_SESSION}
		  ORDER BY w.seq LIMIT 1 FOR UPDATE SKIP LOCKED)
		 RETURNING i.id AS intent, 'I-' || i.seq AS name, o.body->>'head' AS head, o.id AS task`,
		[holderOf(ctx)]
	);
	return next ?? null;
}
