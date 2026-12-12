// I-266: the pr actor (slice 6 of I-258). One instance per PR (key: its number) hears GitHub's
// pull_request deliveries (api/ops/github-events.ts sends them and steps it at once). A ready PR into
// main from this repository goes merging, GitHub's auto-merge switched on as its effect (I-251) when
// it opens, reopens, becomes ready and on every push (a push can switch it off); a draft, another base
// or a fork stays open; a closed PR's actor is closed. The handler is pure: whether the PR's head is
// in this repository comes in the message.
import * as z from 'zod';
import { defineActor, registerActor, type Result } from '../actors';

/** The pull_request actions after which a ready PR's auto-merge is switched on (again). */
const MERGE_ON = ['opened', 'reopened', 'ready_for_review', 'synchronize'];

const event = z.object({
	action: z.string().max(40),
	draft: z.boolean().default(false),
	base: z.string().max(200).default(''),
	head: z.string().max(64),
	node: z.string().max(200).nullable().default(null),
	/** The head is in this repository, not a fork. */
	own: z.boolean()
});

type Data = { head?: string };

/** Why a PR's auto-merge stays off: the first reason that holds. */
function why(e: z.output<typeof event>) {
	if (e.draft) return 'a draft';
	if (e.base !== 'main') return `into ${e.base}`;
	return e.own ? 'no node id' : 'a fork';
}

export const prActor = defineActor({
	kind: 'pr',
	description:
		"A PR's way to its merge (I-266): a ready PR into main from this repository has GitHub's auto-merge switched on when it opens, becomes ready and on every push; it closes with the PR.",
	initial: 'open',
	data: {} as Data,
	states: ['open', 'merging', 'closed'],
	transitions: [
		['open', 'merging'],
		['open', 'closed'],
		['merging', 'open'],
		['merging', 'closed'],
		['closed', 'open'],
		['closed', 'merging']
	],
	messages: { event },
	effects: ['github'],
	story: {
		summary: "GitHub tells Live of each PR event; Live switches a ready PR's auto-merge on.",
		lanes: ['GitHub', 'Live'],
		steps: [
			{
				id: 'event',
				lane: 'GitHub',
				title: 'GitHub reports a PR event',
				detail: 'opened, ready or pushed',
				when: { event: 'pull_request' },
				states: ['open']
			},
			{
				id: 'merging',
				lane: 'Live',
				title: 'Live switches auto-merge on',
				detail: 'a ready PR into main',
				when: { event: 'ready PR' },
				states: ['merging'],
				via: 'github'
			},
			{
				id: 'closed',
				lane: 'GitHub',
				title: 'GitHub closes the PR',
				detail: 'merged or closed',
				when: { event: 'closed' },
				states: ['closed']
			}
		],
		loops: [{ from: 'merging', to: 'event', label: 'every push' }]
	},
	handle: ({ key, state }, m): Result<Data> | undefined => {
		const e = m.payload;
		if (e.action === 'closed') return { state: 'closed', say: `PR #${key} closed` };
		if (e.action === 'converted_to_draft')
			return { state: 'open', say: `PR #${key} is a draft again` };
		if (!MERGE_ON.includes(e.action)) return;
		const data = { head: e.head };
		if (e.draft || e.base !== 'main' || !e.own || !e.node)
			return {
				state: 'open',
				data,
				say: `PR #${key} waits: ${why(e)}`
			};
		return {
			state: 'merging',
			data,
			effects: [
				{
					adapter: 'github',
					write: { kind: 'automerge', pr: { number: Number(key), node: e.node, head: e.head } }
				}
			],
			say: `PR #${key}: auto-merge switched on at ${e.head.slice(0, 7)}${state === 'merging' ? ' again' : ''}`
		};
	}
});

registerActor(prActor);
