// The outbox's evals adapter (I-223): one play of the rule evals through avenMAIA's model, which
// only live holds the key of. The rule-evals actor sends one at a time, so a run stops at its
// token budget; a play can outlast a drain's lease, and the actor counts a play answered twice once.
import type { Play } from '../evals';
import { adapter } from './adapter';

export const evals = adapter<{ kind: 'play'; play: Play }>({
	budget: { perMinute: 1, perHour: 60 },
	reachable: (ctx) => !!ctx.ports.ai,
	kinds: {
		play: {
			key: (w) => `play:${w.play.id}`,
			deliver: async (ctx, w) => {
				const { playOne, SET } = await import('../evals');
				return playOne(ctx.ports.ai!, SET, w.play, ctx.db);
			}
		}
	}
});
