// Delegation, dependency readiness, and explicit PR progress. Delivery belongs to Live.
import * as z from 'zod';
import { defineActor, type Effect, registerActor, type Result } from '../actors';
import { fireText } from '../cloud-worker';

/** What the caller read of the world: the task's token is here; the intent is held or a fire waits. */
const world = { fire: z.boolean(), busy: z.boolean().default(false) };
/** A start: the intent's name and title, what it still waits for (empty: nothing). */
const start = z.object({
	name: z.string().min(1).max(20),
	title: z.string().max(200),
	waits: z.string().max(2000).default(''),
	...world
});
const pr = z.number().int().positive();

/** Its name and title for the fire's words; the PR number stays on the intent alone (I-294). */
type Data = { name?: string; title?: string };

/** The fire through the claudeTasks adapter, did its trace once sent; its answer comes back as 'started'. */
const fire = (key: string, text: string, did: string): Effect => ({
	adapter: 'claudeTasks',
	write: { kind: 'fire', intent: key, text, did },
	reply: 'started'
});

/** Starts the worker now, or waits for what the intent needs and says so. */
function begin(key: string, data: Data, d: z.output<typeof start>): Result<Data> | void {
	const next = { ...data, name: d.name, title: d.title };
	if (d.waits)
		return {
			state: 'waiting',
			data: next,
			say: `Waits for ${d.waits}: its worker starts when they land`
		};
	// A session holds it, or a start already waits in the outbox: nothing more.
	if (d.busy) return;
	if (!d.fire)
		return { state: 'starting', data: next, say: `No cloud worker can start for ${d.name}` };
	return {
		state: 'starting',
		data: next,
		effects: [
			fire(
				key,
				fireText({ id: key, ...d }),
				`Cloud worker started for ${d.name}: live fired its task`
			)
		],
		say: `Cloud worker for ${d.name} waits in the outbox`
	};
}

const BEFORE_PR = ['idle', 'waiting', 'starting', 'started'];

export const intentActor = defineActor({
	kind: 'intent',
	description:
		"An intent's way from delegation to merged (I-265): it waits for the intents it needs, starts its cloud worker and tracks its PR.",
	initial: 'idle',
	data: {} as Data,
	states: ['idle', 'waiting', 'starting', 'started', 'working', 'done'],
	transitions: [
		...(['idle', 'waiting', 'started', 'working', 'done'] as const).flatMap((f) => [
			[f, 'starting'] as [string, string],
			[f, 'waiting'] as [string, string]
		]),
		['starting', 'waiting'],
		['starting', 'started'],
		...BEFORE_PR.flatMap((f) => [
			[f, 'idle'] as [string, string],
			[f, 'working'] as [string, string],
			[f, 'done'] as [string, string]
		]),
		['working', 'done']
	].filter(([f, t]) => f !== t) as [string, string][],
	messages: {
		/** intent.delegate to Claude, or intent.needs dropping what it waited for. */
		delegate: start,
		/** The delegation was taken back. */
		withdraw: z.object({}),
		/** The last intent it waited for landed. */
		freed: start,
		/** The outbox sent the fire. */
		started: z.object({ ok: z.boolean(), effect: z.string() }),
		/** Its PR is linked: the work goes on there. */
		linked: z.object({ pr }),
		/** It merged (or went further): the flow ends. */
		landed: z.object({})
	},
	effects: ['claudeTasks'],
	story: {
		summary:
			'You delegate an intent; Live waits for what it needs and starts a cloud worker, which builds it and opens a PR; you submit the approved head and Live verifies the snapshot before signature and deployment.',
		lanes: ['You', 'Live', 'Cloud worker', 'GitHub'],
		steps: [
			{
				id: 'delegate',
				lane: 'You',
				title: 'You delegate an intent',
				detail: 'to Claude',
				when: { person: 'delegate' },
				states: ['idle']
			},
			{
				id: 'wait',
				lane: 'Live',
				title: 'Live waits for its needs',
				detail: 'until they merge',
				when: { event: 'delegated' },
				states: ['waiting']
			},
			{
				id: 'start',
				lane: 'Live',
				title: 'Live starts a cloud worker',
				detail: 'fires its task',
				when: { event: 'needs merged' },
				states: ['starting', 'started'],
				via: 'claudeTasks'
			},
			{
				id: 'build',
				lane: 'Cloud worker',
				title: 'The worker builds it',
				detail: 'codes, tests, opens a PR',
				when: { event: 'task fired' }
			},
			{
				id: 'check',
				lane: 'GitHub',
				title: 'Review the PR',
				detail: 'approve the exact head',
				when: { event: 'PR opened' },
				states: ['working']
			},
			{
				id: 'merge',
				lane: 'Live',
				title: 'Live verifies the snapshot',
				detail: 'from the submitted revision',
				when: { event: 'submitted' },
				states: ['done']
			},
			{
				id: 'promote',
				lane: 'Live',
				title: 'Live stages the verified artifact',
				detail: 'a release proposal',
				when: { event: 'snapshot verified' }
			},
			{
				id: 'sign',
				lane: 'You',
				title: 'You sign the release',
				detail: 'with your passkey',
				when: { person: 'sign' }
			},
			{
				id: 'deploy',
				lane: 'Live',
				title: 'Live deploys it',
				detail: 'now on live',
				when: { event: 'signed' }
			}
		],
		loops: [{ from: 'check', to: 'build', label: 'Review requires changes' }]
	},
	handle: ({ key, state, data }, m): Result<Data> | void => {
		const linked = state === 'working' || state === 'done';
		switch (m.type) {
			case 'delegate':
				return begin(key, data, m.payload);
			case 'freed':
				return state === 'waiting' ? begin(key, data, { ...m.payload, waits: '' }) : undefined;
			case 'withdraw':
				return linked ? undefined : { state: 'idle' };
			case 'started':
				// The outbox traces the task it sent.
				return state === 'starting' ? { state: 'started' } : undefined;
			case 'linked':
				return { state: state === 'done' ? 'done' : 'working' };
			case 'landed':
				return { state: 'done' };
		}
	}
});

registerActor(intentActor);
