// Every mail flow is an actor on the engine, kind mail.<flow>, one instance per mail
// (its key is the mail's id). Its trigger is a request message, checked by the flow's guards (a
// valid address, the template's values); its delay is a timer (a due message sent to itself);
// sending is an effect through the postmark adapter, whose answer comes back as sent; Postmark's
// events (delivery, open, click, bounce, spam complaint, unsubscribe) come back as postmark messages
// and move its state forward only. The mail's state lives here and nowhere else.
import * as z from 'zod';
import { type ActorState, defineActor, registerActor, type Story } from '../actors';
import { FLOWS, type Flow, type FlowName } from './flows';

/** Where a mail can be, in the order a mail moves; a bounce, a complaint or an unsubscribe is final. */
export const MAIL_STATES = [
	'idle',
	'waiting',
	'sending',
	'sent',
	'delivered',
	'opened',
	'clicked',
	'bounced',
	'spam',
	'unsubscribed',
	'failed'
] as const;
type MailState = (typeof MAIL_STATES)[number];

/** The states Postmark's events move a mail through; a higher rank wins, a lower one is ignored. */
const RANK: Partial<Record<MailState, number>> = {
	sending: 0,
	sent: 0,
	delivered: 1,
	opened: 2,
	clicked: 3,
	bounced: 9,
	spam: 9,
	unsubscribed: 9
};
const TRACKED = Object.keys(RANK) as MailState[];

/** What a Postmark event moves its mail to, or null when it leaves the state alone. */
export function stateOfEvent(record: string, suppress?: boolean | null): MailState | null {
	if (record === 'SubscriptionChange') return suppress ? 'unsubscribed' : null;
	const by: Record<string, MailState> = {
		Delivery: 'delivered',
		Open: 'opened',
		Click: 'clicked',
		Bounce: 'bounced',
		SpamComplaint: 'spam'
	};
	return by[record] ?? null;
}

/** Every move a Postmark event may make: from a tracked state to any of higher rank. */
const eventMoves = TRACKED.flatMap((f) =>
	TRACKED.filter((t) => RANK[t]! > RANK[f]!).map((t) => [f, t] as [string, string])
);

export const kindOf = (flow: FlowName) => `mail.${flow}`;

type Data = { postmark_id: string | null };

/** The messages a flow's actor accepts; request's schema is the flow's guards. */
function messagesOf(flow: Flow) {
	const request = z.object({
		to: z.email().max(320),
		values: flow.values,
		user_id: z.string().max(200).nullish()
	});
	return {
		/** The trigger: the flow's guards are this schema. */
		request,
		/** The flow's delay ran out: send now. */
		due: request,
		/** The postmark adapter's answer: Postmark's id, or why it refused for good. */
		sent: z.object({
			ok: z.boolean(),
			effect: z.string().optional(),
			postmark_id: z.string().nullish(),
			rejected: z.string().nullish()
		}),
		/** One of Postmark's events on this mail. */
		postmark: z.object({
			record: z.string().max(100),
			suppress: z.boolean().nullish()
		})
	};
}
type Request = z.output<ReturnType<typeof messagesOf>['request']>;

/** The step that sends the mail: one postmark write, answered as sent. */
const sending = (flow: string, key: string, m: Request) => ({
	state: 'sending',
	effects: [
		{
			adapter: 'postmark' as const,
			write: {
				kind: 'mail' as const,
				mail: {
					id: key,
					flow,
					to: m.to,
					values: m.values as Record<string, string>,
					user_id: m.user_id ?? null
				}
			},
			reply: 'sent'
		}
	]
});

/** A Postmark event: the state it moves to, when that is forward; nothing otherwise. */
function onEvent(state: string, record: string, suppress?: boolean | null) {
	const to = stateOfEvent(record, suppress);
	const from = RANK[state as MailState];
	if (!to || from === undefined || RANK[to]! <= from) return;
	return { state: to };
}

/**
 * A mail flow's story, from its declaration: what triggers it, the wait (when it has a delay),
 * the send through Postmark, and what Postmark then reports about the mail.
 */
function storyOf(flow: Flow): Story {
	const [, title = flow.trigger, detail] = /^(.*?)\s*(?:\((.*)\))?$/.exec(flow.trigger) ?? [];
	const wait = flow.delay > 0;
	return {
		summary: `${title}; Live sends the ${flow.template} mail through Postmark, which reports what happens to it.`,
		lanes: ['Live', 'Postmark', 'Reader'],
		steps: [
			{
				id: 'trigger',
				lane: 'Live',
				title,
				detail,
				when: { event: 'request' },
				states: wait ? ['idle'] : ['idle', 'waiting']
			},
			...(wait
				? [
						{
							id: 'wait',
							lane: 'Live',
							title: 'Live waits before sending',
							detail: `${Math.round(flow.delay / 60)} min`,
							when: { event: 'guards hold' },
							states: ['waiting']
						}
					]
				: []),
			{
				id: 'send',
				lane: 'Live',
				title: `Live sends the ${flow.template} mail`,
				when: { event: wait ? 'due' : 'guards hold' },
				states: ['sending'],
				via: 'postmark'
			},
			{
				id: 'deliver',
				lane: 'Postmark',
				title: 'Postmark delivers it',
				when: { event: 'accepted' },
				states: ['sent', 'delivered']
			},
			{
				id: 'read',
				lane: 'Reader',
				title: 'The reader opens it',
				detail: 'and may click',
				when: { event: 'Postmark event' },
				states: ['opened', 'clicked']
			},
			{
				id: 'lost',
				lane: 'Postmark',
				title: 'It bounces or is refused',
				detail: 'or marked spam',
				after: ['send'],
				when: { event: 'Postmark event' },
				states: ['bounced', 'spam', 'unsubscribed', 'failed']
			}
		]
	};
}

/** The actor of one flow, made from its declaration in ./flows. */
export function mailActor(name: string, flow: Flow) {
	return defineActor({
		kind: `mail.${name}`,
		description: `Mail flow ${name}: ${flow.trigger}`,
		initial: 'idle',
		data: { postmark_id: null } as Data,
		states: [...MAIL_STATES],
		transitions: [
			['idle', 'waiting'],
			['idle', 'sending'],
			['waiting', 'sending'],
			['sending', 'sent'],
			['sending', 'failed'],
			...eventMoves
		],
		messages: messagesOf(flow),
		effects: ['postmark'],
		story: storyOf(flow),
		handle(s: ActorState<Data>, m) {
			switch (m.type) {
				case 'request':
					if (s.state !== 'idle') return;
					if (flow.delay > 0)
						return {
							state: 'waiting',
							send: [{ type: 'due', payload: m.payload, delay_s: flow.delay }]
						};
					return sending(name, s.key, m.payload);
				case 'due':
					return s.state === 'waiting' ? sending(name, s.key, m.payload) : undefined;
				case 'sent':
					if (s.state !== 'sending') return;
					if (m.payload.rejected) return { state: 'failed' };
					return { state: 'sent', data: { postmark_id: m.payload.postmark_id ?? null } };
				case 'postmark':
					return onEvent(s.state, m.payload.record, m.payload.suppress);
			}
		}
	});
}

/** Every flow's actor, made known to the engine once. */
export const MAIL_ACTORS = Object.entries(FLOWS).map(([name, f]) => mailActor(name, f as Flow));
for (const a of MAIL_ACTORS) registerActor(a);
