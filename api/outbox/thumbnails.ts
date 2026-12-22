// The outbox's thumbnails adapter: one backfill pass of image thumbnails, inside
// the engine's minute, so within a smaller time budget than the old route had.
import { adapter } from './adapter';

export const thumbnails = adapter<{ kind: 'backfill' }>({
	budget: { perMinute: 1, perHour: 12 },
	kinds: {
		backfill: {
			key: () => 'backfill:thumbnails',
			deliver: async (ctx) =>
				(await import('../ops/thumbnails')).backfillThumbnails(ctx, { budgetMs: 10_000 })
		}
	}
});
