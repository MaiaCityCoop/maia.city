// One request opens the app (I-18): who you are, plus a live handle for every query the
// board subscribes to on start. Sealing is local work, so this costs one round trip.
import * as z from 'zod';
import { FACTS_SQL } from './facts';
import { BOARD_SQL } from './intents';
import { defineOp } from './registry';
import { may } from '../access';

/** The live queries the app opens on start, by the op name the browser renews them with. */
export const START_QUERIES = {
	'intent.live': BOARD_SQL,
	// I-459: who holds each, its PR, its agent, its question and the brake, all in one feed.
	'intent.live_facts': FACTS_SQL
};

export const bootOps = [
	defineOp({
		name: 'app.boot',
		kind: 'query',
		description:
			'Who you are and a live handle for every query the app opens on start. Travelers (wait list) get no handles.',
		input: z.object({}),
		run: async (ctx) => {
			const { id, name, role, liveRole } = ctx.user;
			const live: Record<string, unknown> = {};
			if (may(ctx.user, 'board.live'))
				for (const [op, sql] of Object.entries(START_QUERIES))
					live[op] = await ctx.live.expose({ sql, params: [] });
			return { me: { id, name, role, liveRole, env: ctx.env }, live };
		}
	})
];
