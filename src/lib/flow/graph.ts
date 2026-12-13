// I-317: every flow as one graph of typed nodes, built from what runs (actor.flows: the declarations
// and the one trace) and laid out by our own small layered layout, left to right:
//   triggers (the messages a kind accepts) -> the actor, framed with its states by depth from its
//   initial state -> its operation (the handler and the effects it emits) -> the outbox (where
//   effects wait, under each adapter's budget) -> the adapters (the outside systems), whose answers
//   come back to the triggers named after them.
// Pure and deterministic: the same declarations give the same drawing, whatever their order.
import { duration } from '../format';
import type { Story } from './story';

/** One actor kind as actor.flows answers it (I-263, I-317). */
export type Lane = {
	kind: string;
	description: string;
	initial: string;
	states: string[];
	transitions: [string, string][];
	messages: string[];
	effects: string[];
	tick: { every_s: number; deploy: boolean } | null;
	numbers: {
		states: {
			state: string;
			instances: number;
			handled: number;
			failed: number;
			waiting: number;
			last: string | null;
		}[];
		edges: { from: string; to: string; taken: number }[];
	};
	/** I-369: subjects named (I-xxx and title for an intent), the key when nothing names them. */
	subjects: { subject: string; key: string; label?: string | null; state: string; at: string }[];
	/** I-369: the round trip as the kind declares it; null for a kind that tells none. */
	story?: Story | null;
};
/** The outbox as actor.flows answers it: per adapter its writes, budget and rows waiting. */
export type Outbox = {
	waiting: number;
	adapters: {
		adapter: string;
		writes: string[];
		perMinute: number;
		perHour: number;
		waiting: number;
	}[];
};

export type NodeType =
	| 'trigger'
	| 'actor'
	| 'state'
	| 'operation'
	| 'outbox'
	| 'adapter'
	| 'lane'
	| 'step';
/** Where a trigger's message comes from, as far as the declaration says. */
export type Source = 'schedule' | 'answer' | 'message';
export type FlowNode = {
	id: string;
	type: NodeType;
	/** The actor kind it belongs to; none for the outbox and the adapters, which all flows share. */
	kind: string | null;
	/** What it is called in its declaration: a message, a state, a kind, an adapter. */
	name: string;
	sub: string;
	x: number;
	y: number;
	w: number;
	h: number;
	parent?: string;
	source?: Source;
	initial?: boolean;
	/** A state's numbers: instances in it now, failed and waiting messages. */
	stats?: { instances: number; failed: number; waiting: number };
	/** I-369, a story's step: the actor states it stands for (none: only the trace records it). */
	states?: string[];
	/** The plumbing under a step: the adapter, its budget, what waits. */
	note?: string;
	traced?: boolean;
	/** What starts the flow here, on a step that starts it; an end is a step nothing follows. */
	start?: string;
	end?: boolean;
};
export type FlowEdge = {
	id: string;
	from: string;
	to: string;
	label?: string;
	count?: number;
	/** Something is moving along it now: effects waiting to go out. */
	active?: boolean;
	/** An answer coming back against the flow, drawn faint. */
	back?: boolean;
	/** I-369: a loop back in a story, drawn under the steps. */
	loop?: boolean;
	/** What starts the step it leads to: a person, an event or the schedule. */
	when?: 'person' | 'event' | 'schedule';
};
export type Graph = {
	nodes: FlowNode[];
	edges: FlowEdge[];
	bounds: { x: number; y: number; w: number; h: number };
};

const TRIGGER = { w: 176, h: 52 };
const STATE = { w: 150, h: 60 };
const OPERATION = { w: 176, h: 64 };
const OUTBOX = { w: 176, h: 72 };
const ADAPTER = { w: 168, h: 60 };
/** Between columns, between states in a frame, between rows, between flows. */
const GAP = { col: 80, state: 80, row: 16, lane: 56 };
/** A frame's padding and the room its title takes. */
const FRAME = { pad: 16, head: 40 };

/** A period in words: every 10 min, every 2 h. */
const every = (s: number) => `every ${duration(s)}`;

/** Where a kind's message comes from, from its declaration alone. */
export function sourceOf(lane: Lane, message: string): Source {
	if (message === 'tick') return 'schedule';
	if (lane.effects.includes(message)) return 'answer';
	return 'message';
}

const triggerSub = (lane: Lane, m: string) => {
	const s = sourceOf(lane, m);
	if (s === 'schedule') return lane.tick ? `schedule, ${every(lane.tick.every_s)}` : 'schedule';
	if (s === 'answer') return `answer from ${m}`;
	return 'from an op or an actor';
};

/** Each state's column: its depth from the initial state; a state no transition reaches comes last. */
function columns(lane: Lane): string[][] {
	const depth = new Map([[lane.initial, 0]]);
	const queue = [lane.initial];
	while (queue.length) {
		const s = queue.shift()!;
		for (const [from, to] of lane.transitions)
			if (from === s && !depth.has(to)) {
				depth.set(to, depth.get(s)! + 1);
				queue.push(to);
			}
	}
	const last = Math.max(...depth.values()) + 1;
	const cols: string[][] = [];
	for (const s of lane.states) (cols[depth.get(s) ?? last] ??= []).push(s);
	return cols.filter(Boolean);
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const stack = (n: number, h: number) => (n ? n * h + (n - 1) * GAP.row : 0);

const frameW = (cols: string[][]) =>
	2 * FRAME.pad + cols.length * STATE.w + (cols.length - 1) * GAP.state;

/** The columns' x: triggers at 0, then the frames, the operations, the outbox and the adapters. */
function columnsX(widest: number) {
	const frame = TRIGGER.w + GAP.col;
	const operation = frame + widest + GAP.col;
	const outbox = operation + OPERATION.w + GAP.col;
	return { frame, operation, outbox, adapter: outbox + OUTBOX.w + GAP.col };
}
type X = ReturnType<typeof columnsX>;

/** One flow's band from y: its triggers, its frame with its states, its operation. */
function laneNodes(lane: Lane, cols: string[][], x: X, y: number) {
	const k = lane.kind;
	const rows = Math.max(...cols.map((c) => c.length));
	const frameH = FRAME.head + FRAME.pad + stack(rows, STATE.h);
	const trigH = stack(lane.messages.length, TRIGGER.h);
	const band = Math.max(frameH, trigH, OPERATION.h);
	const fy = y + (band - frameH) / 2;
	const frame = `actor:${k}`;
	const stats = new Map(lane.numbers.states.map((n) => [n.state, n]));
	const nodes: FlowNode[] = lane.messages.map((m, i) => ({
		id: `trigger:${k}:${m}`,
		type: 'trigger',
		kind: k,
		name: m,
		sub: triggerSub(lane, m),
		source: sourceOf(lane, m),
		x: 0,
		y: y + (band - trigH) / 2 + i * (TRIGGER.h + GAP.row),
		...TRIGGER
	}));
	nodes.push({
		id: frame,
		type: 'actor',
		kind: k,
		name: k,
		sub: lane.description,
		x: x.frame,
		y: fy,
		w: frameW(cols),
		h: frameH
	});
	cols.forEach((col, c) =>
		col.forEach((s, r) => {
			const n = stats.get(s);
			nodes.push({
				id: `state:${k}:${s}`,
				type: 'state',
				kind: k,
				name: s,
				sub: s === lane.initial ? 'starts here' : '',
				parent: frame,
				initial: s === lane.initial,
				stats: { instances: n?.instances ?? 0, failed: n?.failed ?? 0, waiting: n?.waiting ?? 0 },
				x: x.frame + FRAME.pad + c * (STATE.w + GAP.state),
				y: fy + FRAME.head + r * (STATE.h + GAP.row),
				...STATE
			});
		})
	);
	const effects = lane.effects.length ? `effects: ${lane.effects.join(', ')}` : 'no effects';
	nodes.push({
		id: `operation:${k}`,
		type: 'operation',
		kind: k,
		name: 'handle',
		sub: lane.tick ? `${every(lane.tick.every_s)} · ${effects}` : effects,
		x: x.operation,
		y: y + (band - OPERATION.h) / 2,
		...OPERATION
	});
	return { nodes, band };
}

/** One flow's edges: its messages in, its transitions with how often each was taken, its effects out. */
function laneEdges(lane: Lane): FlowEdge[] {
	const k = lane.kind;
	const frame = `actor:${k}`;
	const edges: FlowEdge[] = lane.messages.map((m) => ({
		id: `in:${k}:${m}`,
		from: `trigger:${k}:${m}`,
		to: frame
	}));
	for (const [from, to] of lane.transitions) {
		const taken = lane.numbers.edges.find((e) => e.from === from && e.to === to)?.taken ?? 0;
		edges.push({
			id: `move:${k}:${from}>${to}`,
			from: `state:${k}:${from}`,
			to: `state:${k}:${to}`,
			count: taken,
			label: taken ? `${taken} taken` : undefined
		});
	}
	edges.push({ id: `emit:${k}`, from: frame, to: `operation:${k}` });
	if (lane.effects.length) edges.push({ id: `wait:${k}`, from: `operation:${k}`, to: 'outbox' });
	return edges;
}

/**
 * The outbox, centred in height, and the adapters these flows go through, each beside the
 * operations that use it (opCentre), none overlapping; with what waits and the answers back.
 */
function shared(
	lanes: Lane[],
	outbox: Outbox,
	x: X,
	height: number,
	opCentre: Map<string, number>
) {
	const nodes: FlowNode[] = [];
	const edges: FlowEdge[] = [];
	const used = outbox.adapters.filter((a) => lanes.some((l) => l.effects.includes(a.adapter)));
	const wanted = used.map((a) => {
		const users = lanes.filter((l) => l.effects.includes(a.adapter));
		return { a, y: sum(users.map((l) => opCentre.get(l.kind)!)) / users.length - ADAPTER.h / 2 };
	});
	wanted.sort((p, q) => p.y - q.y || p.a.adapter.localeCompare(q.a.adapter));
	let floor = -Infinity;
	for (const { a, y: want } of wanted) {
		const y = Math.max(want, floor);
		floor = y + ADAPTER.h + GAP.row;
		const sub = `${a.perMinute}/min · ${a.perHour}/h`;
		nodes.push({
			id: `adapter:${a.adapter}`,
			type: 'adapter',
			kind: null,
			name: a.adapter,
			sub,
			x: x.adapter,
			y,
			...ADAPTER
		});
		edges.push({
			id: `send:${a.adapter}`,
			from: 'outbox',
			to: `adapter:${a.adapter}`,
			count: a.waiting,
			label: a.waiting ? `${a.waiting} waiting` : a.writes.join(', '),
			active: a.waiting > 0
		});
		for (const l of lanes)
			if (l.effects.includes(a.adapter) && l.messages.includes(a.adapter))
				edges.push({
					id: `answer:${l.kind}:${a.adapter}`,
					from: `adapter:${a.adapter}`,
					to: `trigger:${l.kind}:${a.adapter}`,
					back: true
				});
	}
	if (lanes.length)
		nodes.push({
			id: 'outbox',
			type: 'outbox',
			kind: null,
			name: 'outbox',
			sub: `${sum(used.map((a) => a.waiting))} waiting`,
			x: x.outbox,
			y: (height - OUTBOX.h) / 2,
			...OUTBOX
		});
	return { nodes, edges };
}

function boundsOf(nodes: FlowNode[]) {
	const x0 = Math.min(0, ...nodes.map((n) => n.x));
	const y0 = Math.min(0, ...nodes.map((n) => n.y));
	const x1 = Math.max(0, ...nodes.map((n) => n.x + n.w));
	const y1 = Math.max(0, ...nodes.map((n) => n.y + n.h));
	return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The graph of these flows, laid out; outbox and adapters are shared by every flow drawn. */
export function graphOf(input: Lane[], outbox: Outbox): Graph {
	const lanes = [...input].sort((a, b) => a.kind.localeCompare(b.kind));
	const laid = lanes.map((lane) => ({ lane, cols: columns(lane) }));
	const x = columnsX(Math.max(0, ...laid.map((l) => frameW(l.cols))));
	const nodes: FlowNode[] = [];
	const edges: FlowEdge[] = [];
	const opCentre = new Map<string, number>();
	let y = 0;
	for (const { lane, cols } of laid) {
		const band = laneNodes(lane, cols, x, y);
		nodes.push(...band.nodes);
		edges.push(...laneEdges(lane));
		opCentre.set(lane.kind, y + band.band / 2);
		y += band.band + GAP.lane;
	}
	const rest = shared(lanes, outbox, x, Math.max(0, y - GAP.lane), opCentre);
	nodes.push(...rest.nodes);
	edges.push(...rest.edges);
	return { nodes, edges, bounds: boundsOf(nodes) };
}

/** Stable between loads: the drawing does not depend on the order the flows come in. */
export const layoutStable = (lanes: Lane[], outbox: Outbox) =>
	JSON.stringify(graphOf(lanes, outbox)) === JSON.stringify(graphOf([...lanes].reverse(), outbox));

/**
 * Where an edge leaves and arrives: the source's right side, the target's left side. A message
 * arrives at its actor's frame level with the trigger where it can, so the edges run flat.
 */
export function anchors(
	nodes: Map<string, FlowNode>,
	e: FlowEdge
): [number, number, number, number] {
	const s = nodes.get(e.from)!;
	const t = nodes.get(e.to)!;
	if (e.loop) return [s.x + s.w / 2, s.y + s.h, t.x + t.w / 2, t.y + t.h];
	const sy = s.y + s.h / 2;
	const ty =
		t.type === 'actor'
			? Math.min(Math.max(sy, t.y + FRAME.head), t.y + t.h - FRAME.pad)
			: t.y + t.h / 2;
	return [s.x + s.w, sy, t.x, ty];
}
