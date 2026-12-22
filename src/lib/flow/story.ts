// I-369: a flow drawn as a round trip, from the story its actor declares (api/actors/story.ts):
// one band per party that acts (lanes), the steps in time order left to right inside their lane's
// band, each arrow labelled with what starts the step (a person, an event, the schedule), loops
// back drawn as back edges under the steps, and the plumbing (the adapter, its budget and what
// waits in the outbox) as a note on the step that uses it, never a box. A step counts the subjects
// in the states it stands for. Several flows stack, each its own block of lanes. Pure and
// deterministic: the same declarations give the same drawing, whatever their order.
import { duration } from '../format';
import type { FlowEdge, FlowNode, Graph, Lane, Outbox } from './graph';

/** A story as actor.flows answers it: the declaration's own shape (api/actors/story.ts). */
export type When = { person: string } | { event: string } | { schedule: true };
export type Story = {
	summary: string;
	lanes: string[];
	steps: {
		id: string;
		lane: string;
		title: string;
		detail?: string;
		after?: string[];
		when: When;
		states?: string[];
		via?: string;
	}[];
	loops?: { from: string; to: string; label: string }[];
};

/** The least zoom a story is fitted at: its text never reads under 11 px (text-xs at 1). */
export const READABLE = 1;

const STEP = { w: 176, h: 100 };
/** A lane's head (its name, on the left), the gaps between columns and rows, a lane's padding. */
const HEAD = 132;
const GAP = { col: 104, row: 14, flow: 48 };
/** A band's padding: above the steps (room for a start's pill), below (room for the loops back). */
const PAD = { top: 30, bottom: 34 };

const every = (s: number) => `every ${duration(s)}`;

/** What starts a step, as the arrow into it (or its start pill) says it. */
export function whenOf(lane: Lane, w: When) {
	if ('person' in w) return `You ${w.person}`;
	if ('schedule' in w) return lane.tick ? every(lane.tick.every_s) : 'schedule';
	return w.event;
}
export const whenKind = (w: When) =>
	'person' in w ? 'person' : 'schedule' in w ? 'schedule' : 'event';

/** Each step's column: one right of the latest step it follows. */
function columns(story: Story) {
	const col = new Map<string, number>();
	story.steps.forEach((s, i) => {
		const after = s.after ?? (i ? [story.steps[i - 1]!.id] : []);
		col.set(s.id, after.length ? Math.max(...after.map((a) => col.get(a)!)) + 1 : 0);
	});
	return col;
}
/** The steps each step follows. */
const follows = (story: Story) =>
	new Map(story.steps.map((s, i) => [s.id, s.after ?? (i ? [story.steps[i - 1]!.id] : [])]));

/** The plumbing note of a step: the adapter, its budget and what waits for it now. */
function noteOf(via: string | undefined, outbox: Outbox) {
	if (!via) return undefined;
	const a = outbox.adapters.find((x) => x.adapter === via);
	if (!a) return `via ${via}`;
	return `via ${via} · ${a.perMinute}/min · ${a.perHour}/h${a.waiting ? ` · ${a.waiting} waiting` : ''}`;
}

/** One flow's block from y: its lanes as bands, its steps and arrows, its loops back. */
function block(lane: Lane, story: Story, outbox: Outbox, y: number, width: number) {
	const k = lane.kind;
	const col = columns(story);
	const after = follows(story);
	const stats = new Map(lane.numbers.states.map((n) => [n.state, n]));
	const nodes: FlowNode[] = [];
	const placed = new Map<string, FlowNode>();
	const edges: FlowEdge[] = [];
	const leads = new Set(story.steps.flatMap((s) => after.get(s.id)!));
	let top = y;
	for (const [i, name] of story.lanes.entries()) {
		const mine = story.steps.filter((s) => s.lane === name);
		// Steps of one lane in one column stack in rows, in their declared order.
		const row = new Map<string, number>();
		const taken = new Map<number, number>();
		for (const s of mine) {
			const c = col.get(s.id)!;
			row.set(s.id, taken.get(c) ?? 0);
			taken.set(c, (taken.get(c) ?? 0) + 1);
		}
		const rows = Math.max(1, ...taken.values());
		const h = PAD.top + rows * STEP.h + (rows - 1) * GAP.row + PAD.bottom;
		const band = `lane:${k}:${name}`;
		// The first lane of a block names its flow.
		const sub = i ? '' : k;
		nodes.push({ id: band, type: 'lane', kind: k, name, sub, x: 0, y: top, w: width, h });
		for (const s of mine) {
			const counted = (s.states ?? []).map((st) => stats.get(st));
			const first = story.steps[0]!.id === s.id || !after.get(s.id)!.length;
			placed.set(s.id, {
				id: `step:${k}:${s.id}`,
				type: 'step',
				kind: k,
				name: s.title,
				sub: s.detail ?? '',
				parent: band,
				states: s.states ?? [],
				note: noteOf(s.via, outbox),
				traced: !s.states?.length || undefined,
				start: first ? whenOf(lane, s.when) : undefined,
				end: !leads.has(s.id) || undefined,
				stats: s.states?.length
					? {
							instances: counted.reduce((n, c) => n + (c?.instances ?? 0), 0),
							failed: counted.reduce((n, c) => n + (c?.failed ?? 0), 0),
							waiting: counted.reduce((n, c) => n + (c?.waiting ?? 0), 0)
						}
					: undefined,
				x: HEAD + col.get(s.id)! * (STEP.w + GAP.col),
				y: top + PAD.top + row.get(s.id)! * (STEP.h + GAP.row),
				...STEP
			});
		}
		top += h;
	}
	// The steps after the lanes, in the story's own order.
	for (const s of story.steps) nodes.push(placed.get(s.id)!);
	for (const s of story.steps)
		for (const f of after.get(s.id)!)
			edges.push({
				id: `next:${k}:${f}>${s.id}`,
				from: `step:${k}:${f}`,
				to: `step:${k}:${s.id}`,
				label: whenOf(lane, s.when),
				when: whenKind(s.when)
			});
	for (const l of story.loops ?? [])
		edges.push({
			id: `loop:${k}:${l.from}>${l.to}`,
			from: `step:${k}:${l.from}`,
			to: `step:${k}:${l.to}`,
			label: l.label,
			back: true,
			loop: true
		});
	return { nodes, edges, bottom: top };
}

/** The width a story's steps take, its lane heads included. */
const widthOf = (story: Story) =>
	HEAD + (Math.max(...columns(story).values()) + 1) * (STEP.w + GAP.col);

/** The story graph of these flows: the ones that declare a story, each its own block of lanes. */
export function storyGraph(input: Lane[], outbox: Outbox): Graph {
	const told = [...input]
		.filter((l): l is Lane & { story: Story } => !!l.story)
		.sort((a, b) => a.kind.localeCompare(b.kind));
	const width = Math.max(0, ...told.map((l) => widthOf(l.story)));
	const nodes: FlowNode[] = [];
	const edges: FlowEdge[] = [];
	let y = 0;
	for (const l of told) {
		const b = block(l, l.story, outbox, y, width);
		nodes.push(...b.nodes);
		edges.push(...b.edges);
		y = b.bottom + GAP.flow;
	}
	return {
		nodes,
		edges,
		bounds: { x: 0, y: 0, w: width, h: Math.max(0, y - GAP.flow) }
	};
}
