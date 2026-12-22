// The post actor. A post's life at Zernio:
// approved -> scheduled -> publishing -> posted | failed, and cancel back to approved. Its
// key is the post id. Publishing, reading back, rescheduling and cancelling are effects through the
// zernio adapter; Zernio's answer comes back as `answer`, a verified webhook event as `event`, and the
// reconcile poll is `tick`, a timer the actor sends itself while the post is unsettled. The handler
// is pure: what it may not write itself (a posted post's link) is an effect through `stories`.
import * as z from 'zod';
import { defineActor, type Effect, type Outgoing, registerActor } from '../actors';
import { stateOf, type ZernioStatus } from '../zernio';

export const POST_STATES = ['approved', 'scheduled', 'publishing', 'posted', 'failed'] as const;
type State = (typeof POST_STATES)[number];
/** While a post is unsettled, Zernio is read back this often: what a missed webhook costs at most. */
export const TICK_S = 10 * 60;

type Data = {
	external_id: string | null;
	url: string | null;
	error: string | null;
	/** A publish is out and its answer has not come back: a second one sends nothing. */
	sending: boolean;
	/** A tick waits: one chain of them per actor. */
	ticking: boolean;
	/** Zernio's platform name, from the publish: the link's title. */
	platform?: string;
	/** The link effect was sent once. */
	linked?: boolean;
};

const publication = z.object({
	externalId: z.string(),
	status: z.string(),
	url: z.string().nullable(),
	error: z.string().nullable()
});
const input = z.object({
	key: z.string(),
	text: z.string().min(1),
	platform: z.string(),
	accountId: z.string(),
	scheduledFor: z.string().nullable(),
	timezone: z.string()
});
type Answer = z.output<typeof publication>;
/** An outbox reply: Zernio's answer merged in beside ok and effect; none for a cancel. */
const answer = publication.partial().extend({ ok: z.boolean(), effect: z.string() });

const TRANSITIONS: [State, State][] = [
	['approved', 'scheduled'],
	['approved', 'publishing'],
	['approved', 'posted'],
	['approved', 'failed'],
	['scheduled', 'publishing'],
	['scheduled', 'posted'],
	['scheduled', 'failed'],
	['scheduled', 'approved'],
	['publishing', 'posted'],
	['publishing', 'failed'],
	['failed', 'scheduled'],
	['failed', 'publishing'],
	['failed', 'posted']
];
const allowed = (from: string, to: string) =>
	from === to || TRANSITIONS.some(([f, t]) => f === from && t === to);
const unsettled = (s: string) => s === 'scheduled' || s === 'publishing';

/** What Zernio says about the post, as the actor's next state and data; a stale word changes nothing. */
function learn(key: string, state: string, d: Data, pub: Answer, publishing: boolean) {
	const to = stateOf(pub.status as ZernioStatus);
	// Only an answer to our own publish names a new Zernio post; anything else must be about ours.
	if (!publishing && pub.externalId !== d.external_id) return {};
	if (!to || !allowed(state, to)) return { data: { ...d, sending: false } };
	const data: Data = {
		...d,
		sending: false,
		external_id: to === 'approved' ? null : pub.externalId || d.external_id,
		url: pub.url ?? d.url,
		error: pub.error
	};
	const effects: Effect[] = [];
	if (to === 'posted' && data.url && !d.linked) {
		effects.push({
			adapter: 'stories',
			write: { kind: 'link', post: key, platform: d.platform ?? 'post', url: data.url }
		});
		data.linked = true;
	}
	const send: Outgoing[] = [];
	if (unsettled(to) && !d.ticking) {
		send.push({ type: 'tick', delay_s: TICK_S });
		data.ticking = true;
	}
	return { state: to, data, effects, send };
}

export const postActor = defineActor({
	kind: 'post',
	description:
		"A post's life at Zernio: published, read back, rescheduled and cancelled through the zernio adapter; webhooks are events and a tick reads back what they missed.",
	initial: 'approved',
	data: {
		external_id: null,
		url: null,
		error: null,
		sending: false,
		ticking: false
	} as Data,
	states: [...POST_STATES],
	transitions: TRANSITIONS,
	messages: {
		/** Sent by stories.publish, only for a post a person approved, with its approved text. */
		publish: input,
		answer,
		/** A verified Zernio webhook event about this post. */
		event: z.object({ publication }),
		/** The actor's own timer: read Zernio back and wait again while unsettled. */
		tick: z.object({}),
		/** stories.reconcile: read Zernio back now, once. */
		poll: z.object({}),
		reschedule: z.object({ scheduledFor: z.string(), timezone: z.string() }),
		cancel: z.object({})
	},
	effects: ['zernio', 'stories'],
	story: {
		summary:
			'You approve a post; Live sends it to Zernio, which holds it until its time and publishes it; Live learns the outcome from a webhook or by reading Zernio back.',
		lanes: ['You', 'Live', 'Zernio'],
		steps: [
			{
				id: 'approve',
				lane: 'You',
				title: 'You approve a post',
				detail: 'with its text',
				when: { person: 'approve' },
				states: ['approved']
			},
			{
				id: 'send',
				lane: 'Live',
				title: 'Live sends it to Zernio',
				detail: 'to publish or schedule',
				when: { event: 'publish' },
				states: ['publishing'],
				via: 'zernio'
			},
			{
				id: 'hold',
				lane: 'Zernio',
				title: 'Zernio holds it until its time',
				when: { event: 'accepted' },
				states: ['scheduled']
			},
			{ id: 'publish', lane: 'Zernio', title: 'Zernio publishes it', when: { event: 'its time' } },
			{
				id: 'posted',
				lane: 'Live',
				title: 'Live records it as posted',
				detail: 'with its link',
				when: { event: 'webhook or read-back' },
				states: ['posted'],
				via: 'stories'
			},
			{
				id: 'failed',
				lane: 'Live',
				title: 'Live records the failure',
				detail: "with Zernio's error",
				after: ['publish'],
				when: { event: 'Zernio failed' },
				states: ['failed']
			}
		],
		loops: [
			{ from: 'failed', to: 'send', label: 'tried again' },
			{ from: 'hold', to: 'approve', label: 'cancelled' }
		]
	},
	handle: (s, m) => {
		const d = s.data;
		const zernio = (write: Effect['write'], reply?: string): Effect => ({
			adapter: 'zernio',
			write,
			reply
		});
		switch (m.type) {
			case 'publish':
				if ((s.state !== 'approved' && s.state !== 'failed') || d.sending) return;
				return {
					data: { ...d, sending: true, error: null, platform: m.payload.platform },
					effects: [
						zernio({ kind: 'publish', post: s.key, input: { ...m.payload, key: s.key } }, 'answer')
					]
				};
			case 'answer': {
				const p = publication.safeParse(m.payload);
				if (!p.success) return;
				return learn(s.key, s.state, d, p.data, d.sending);
			}
			case 'event':
				return learn(s.key, s.state, d, m.payload.publication, false);
			case 'tick':
			case 'poll': {
				const again = m.type === 'tick';
				if (!unsettled(s.state) || !d.external_id)
					return again ? { data: { ...d, ticking: false } } : undefined;
				return {
					effects: [zernio({ kind: 'read', post: s.key, externalId: d.external_id }, 'answer')],
					send: again ? [{ type: 'tick', delay_s: TICK_S }] : []
				};
			}
			case 'reschedule':
				if (s.state !== 'scheduled' || !d.external_id) return;
				return {
					effects: [
						zernio(
							{ kind: 'reschedule', post: s.key, externalId: d.external_id, ...m.payload },
							'answer'
						)
					]
				};
			case 'cancel':
				if (s.state !== 'scheduled' || !d.external_id) return;
				return {
					state: 'approved',
					data: { ...d, external_id: null },
					effects: [zernio({ kind: 'cancel', post: s.key, externalId: d.external_id })]
				};
		}
	}
});

registerActor(postActor);
