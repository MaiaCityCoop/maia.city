// The in-memory Zernio for PGlite (dev, tests) only: posts live in memory and nothing
// leaves the process. Every deployed environment has the real client or none (api/zernio.ts).
import type { Captions, Publication, Publisher, PublishInput, ZernioStatus } from './zernio';

/** The fake: posts live in memory, nothing leaves the process. One X account is connected. */
export function fakePublisher(): Publisher & {
	posts: Map<string, Publication & PublishInput>;
	tracks: Map<string, Captions>;
} {
	const posts = new Map<string, Publication & PublishInput>();
	/** Caption tracks by video id, as tests set them. */
	const tracks = new Map<string, Captions>();
	const byKey = new Map<string, string>();
	const get = (id: string) => {
		const p = posts.get(id);
		if (!p) throw new Error(`zernio GET /posts/${id}: 404`);
		return p;
	};
	const view = ({ externalId, status, url, error }: Publication): Publication => ({
		externalId,
		status,
		url,
		error
	});
	return {
		real: false,
		posts,
		tracks,
		captions: async (_accountId, videoId) => tracks.get(videoId) ?? null,
		accounts: async () => [{ id: 'fake-x-account', platform: 'twitter', active: true }],
		publish: async (p) => {
			// Same key, same post: a retry never makes a second one (Zernio's Idempotency-Key).
			const known = byKey.get(p.key);
			if (known) return view(get(known));
			const externalId = `fake-${crypto.randomUUID()}`;
			const now = !p.scheduledFor;
			const post = {
				...p,
				externalId,
				status: (now ? 'published' : 'scheduled') as ZernioStatus,
				url: now ? `https://example.invalid/${p.platform}/${externalId}` : null,
				error: null
			};
			posts.set(externalId, post);
			byKey.set(p.key, externalId);
			return view(post);
		},
		reschedule: async (id, scheduledFor, timezone) => {
			const p = get(id);
			Object.assign(p, { scheduledFor, timezone, status: 'scheduled' });
			return view(p);
		},
		cancel: async (id) => {
			get(id).status = 'cancelled';
		},
		read: async (id) => view(get(id))
	};
}
