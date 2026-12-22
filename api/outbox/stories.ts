// The outbox's Stories adapter: our own store, for what a pure handler may not write
// itself: a posted post's live URL as an artifact the post points at.
import { adapter } from './adapter';

export type LinkWrite = { kind: 'link'; post: string; platform: string; url: string };

export const stories = adapter<LinkWrite>({
	budget: { perMinute: 600, perHour: 36_000 },
	kinds: {
		link: {
			key: (w) => `link:${w.post}`,
			deliver: async (ctx, w) => (await import('../ops/content-publish')).linkPost(ctx, w)
		}
	}
});
