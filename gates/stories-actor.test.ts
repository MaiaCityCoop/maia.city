// G (I-264) Stories run on actors: a post actor publishes through Zernio, and its reconcile is a tick.
// Slice 4 of I-258. A post's life at Zernio (approved -> scheduled -> publishing -> posted | failed,
// and cancel back to approved) is a `post` actor's state, keyed by the post id:
//   - publishing, reading back, rescheduling and cancelling are effects through the `zernio` adapter
//     of the one outbox, and Zernio's answer comes back to the actor as a message;
//   - a retry never posts twice: a refused send is sent again under the same key, and a second
//     publish while one is out sends nothing;
//   - a webhook Zernio never delivered is healed by the actor's own tick, a timer message, so no
//     /jobs/content-reconcile route or Neon schedule is left;
//   - a live URL becomes an artifact the post points at, through the `stories` adapter;
//   - only a post a person approved is sent, with exactly the approved content.
// Nothing here may reach zernio.com: the publisher is the fake, made to refuse where a test says.
import { beforeAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { User } from '../api/identity';

import { actors, useLocal } from '../test/helpers/local';

let zernio: typeof import('../api/zernio');
let engine: typeof import('../api/ops/actors');
let app: typeof import('../api/index')['app'];
const person = actors.admin;
const agent: User = { ...actors.agent, session: 'mcp-stories-actor' };

delete process.env.ZERNIO_API_KEY;
// ctx is the person's; ops run as their agent unless a test names the person.
const local = useLocal('gate-stories-actor', { as: person });
const { provide } = local;
const { ctx, sql } = local;
const run = (name: string, input: object, user: User = agent) => local.run(name, input, user);

beforeAll(async () => {
	zernio = await import('../api/zernio');
	engine = await import('../api/ops/actors');
	app = (await import('../api/index')).app;
});

async function approvedPost(text: string, scheduled_at = '2027-03-01T10:00:00Z') {
	const { id: story } = await run('stories.create_story', { title: `Story ${text}` });
	const { id: post } = await run('stories.draft', {
		story,
		platform: 'x',
		type: 'text',
		content: { text },
		scheduled_at
	});
	await run('stories.submit', { post });
	await run('stories.approve', { post }, person);
	return post as string;
}

const actor = (post: string) => run('actor.get', { kind: 'post', key: post }, person);
/** Makes every waiting timer and outbox row due now, then runs the engine's pass. */
async function pass() {
	await sql(
		`UPDATE actor_message SET deliver_at = now(), retry_at = NULL WHERE handled_at IS NULL`
	);
	await sql(`UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL`);
	await engine.run(ctx, { budgetMs: 10_000 });
	await engine.run(ctx, { budgetMs: 10_000 });
}

test('the post actor is declared: its states, transitions, messages and adapters', async () => {
	const kinds = await run('actor.kinds', {}, person);
	const post = kinds.find((k: { kind: string }) => k.kind === 'post');
	expect(post).toBeDefined();
	expect(post.initial).toBe('approved');
	expect(post.states).toEqual(['approved', 'scheduled', 'publishing', 'posted', 'failed']);
	expect(post.effects).toEqual(['zernio', 'stories']);
	for (const m of ['publish', 'answer', 'event', 'tick', 'poll', 'reschedule', 'cancel'])
		expect(Object.keys(post.messages)).toContain(m);
	for (const [f, t] of [
		['approved', 'scheduled'],
		['scheduled', 'publishing'],
		['publishing', 'posted'],
		['publishing', 'failed'],
		['scheduled', 'approved']
	])
		expect(post.transitions).toContainEqual([f, t]);
});

test('publishing is an effect through the outbox, and the answer moves the actor', async () => {
	const fake = zernio.fakePublisher();
	provide('publisher', fake);
	const post = await approvedPost('Actor day 1: scheduled.');
	const out = await run('stories.publish', { post });
	expect(out.state).toBe('scheduled');
	const a = await actor(post);
	expect(a.state).toBe('scheduled');
	const sent = [...fake.posts.values()];
	expect(sent).toHaveLength(1);
	expect(sent[0]).toMatchObject({
		key: post,
		text: 'Actor day 1: scheduled.',
		platform: 'twitter'
	});
	expect(a.data.external_id).toBe(sent[0]!.externalId);
	// The effect went through the zernio adapter of the one outbox, keyed by the post.
	const rows = await sql(`SELECT adapter, key FROM forge_outbox WHERE key = $1`, [
		`publish:${post}`
	]);
	expect(rows.map((r) => r.adapter)).toEqual(['zernio']);
	// Its steps are in the one trace: publish (no move yet), then Zernio's answer.
	const moves = a.steps.map((s: { type: string; from: string; to: string }) => [
		s.type,
		s.from,
		s.to
	]);
	expect(moves).toContainEqual(['publish', 'approved', 'approved']);
	expect(moves).toContainEqual(['answer', 'approved', 'scheduled']);
	// Its state is the post's state wherever the post is read; a scheduled post cannot be edited.
	const { stories } = await run('stories.stories', {});
	const seen = stories
		.flatMap((s: { posts: { id: string }[] }) => s.posts)
		.find((p: any) => p.id === post);
	expect(seen.state).toBe('scheduled');
	await expect(run('stories.edit', { post, content: { text: 'changed' } })).rejects.toThrow(
		'wrong_state: scheduled'
	);
	await expect(run('stories.publish', { post })).rejects.toThrow('wrong_state: scheduled');
});

test('a retry never posts twice: a refused send is sent again, a second publish sends nothing', async () => {
	const fake = zernio.fakePublisher();
	let refuse = true;
	const publish = fake.publish;
	fake.publish = async (p) => {
		if (refuse) throw new Error('zernio POST /posts: 503 unavailable');
		return publish(p);
	};
	provide('publisher', fake);
	const post = await approvedPost('Actor day 2: Zernio was down.');
	const out = await run('stories.publish', { post });
	// Out but unanswered: publishing, and neither publish nor edit is open to a person now.
	expect(out.state).toBe('publishing');
	expect(fake.posts.size).toBe(0);
	await expect(run('stories.publish', { post })).rejects.toThrow('wrong_state: publishing');
	// The same publish again while the first is out: nothing new is sent.
	await engine.send(ctx, {
		kind: 'post',
		key: post,
		type: 'publish',
		payload: await lastPublish(post)
	});
	await engine.run(ctx, { budgetMs: 10_000 });
	const waiting = await sql(
		`SELECT count(*)::int AS n FROM forge_outbox WHERE key = $1 AND sent_at IS NULL`,
		[`publish:${post}`]
	);
	expect(waiting[0].n).toBe(1);
	refuse = false;
	await pass();
	expect((await actor(post)).state).toBe('scheduled');
	expect(fake.posts.size).toBe(1);
	// Delivered twice by the outbox (a lost acknowledgement): the key keeps Zernio to one post.
	await fake.publish({ ...[...fake.posts.values()][0]!, key: post });
	expect(fake.posts.size).toBe(1);
});

async function lastPublish(post: string) {
	const [m] = await sql(
		`SELECT payload FROM actor_message WHERE kind = 'post' AND key = $1 AND type = 'publish' ORDER BY seq DESC LIMIT 1`,
		[post]
	);
	return m.payload;
}

test('a missed webhook is healed by the tick: posted with its URL as an artifact, or failed', async () => {
	const fake = zernio.fakePublisher();
	provide('publisher', fake);
	const ok = await approvedPost('Actor day 3: published, webhook lost.');
	const bad = await approvedPost('Actor day 3: failed, webhook lost.');
	await run('stories.publish', { post: ok });
	await run('stories.publish', { post: bad });
	// A tick waits for each, about ten minutes out: the reconcile is the actor's own timer.
	const ticks = await sql(
		`SELECT key, deliver_at > now() + interval '5 minutes' AS later FROM actor_message
		 WHERE kind = 'post' AND type = 'tick' AND handled_at IS NULL AND key = ANY($1::text[])`,
		[[ok, bad]]
	);
	expect(ticks).toHaveLength(2);
	expect(ticks.every((t) => t.later)).toBe(true);
	Object.assign(fake.posts.get((await actor(ok)).data.external_id)!, {
		status: 'published',
		url: 'https://x.com/maiacity/status/42'
	});
	Object.assign(fake.posts.get((await actor(bad)).data.external_id)!, {
		status: 'failed',
		error: 'duplicate content'
	});
	await pass();
	await pass();
	const a = await actor(ok);
	expect(a).toMatchObject({ state: 'posted', data: { url: 'https://x.com/maiacity/status/42' } });
	expect(await actor(bad)).toMatchObject({ state: 'failed', data: { error: 'duplicate content' } });
	const [p] = await sql(
		`SELECT a.url FROM content_post p JOIN artifact a ON a.id = p.artifact_id WHERE p.id = $1`,
		[ok]
	);
	expect(p.url).toBe('https://x.com/maiacity/status/42');
	// Settled: no tick waits any more.
	const left = await sql(
		`SELECT count(*)::int AS n FROM actor_message
		 WHERE kind = 'post' AND type = 'tick' AND handled_at IS NULL AND key = ANY($1::text[])`,
		[[ok, bad]]
	);
	expect(left[0].n).toBe(0);
});

test('cancel and reschedule go through the actor; cancel brings the post back to approved', async () => {
	const fake = zernio.fakePublisher();
	provide('publisher', fake);
	const post = await approvedPost('Actor day 4: moved, then taken back.');
	await run('stories.publish', { post });
	const id = (await actor(post)).data.external_id;
	await run('stories.reschedule', { post, scheduled_at: '2027-04-01T09:30:00+02:00' });
	expect(fake.posts.get(id)!.scheduledFor).toBe('2027-04-01T07:30:00.000Z');
	await run('stories.cancel', { post });
	expect(fake.posts.get(id)!.status).toBe('cancelled');
	expect(await actor(post)).toMatchObject({ state: 'approved', data: { external_id: null } });
});

test('no content-reconcile job or schedule is left: the tick replaced it', async () => {
	const neon = readFileSync(new URL('../neon.ts', import.meta.url), 'utf8');
	expect(neon).not.toContain('content-reconcile');
	expect((await app.request('/jobs/content-reconcile', { method: 'POST' })).status).toBe(404);
});
