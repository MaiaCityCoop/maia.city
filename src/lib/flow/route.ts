// One subject's route on the flow canvas: what it lights (the triggers, states and
// transitions its steps went through, in every actor its round trips reached), the node where it
// rests, and what waits where, with why. Pure, tested by gates/flow-canvas.test.ts.
import { stamp } from '../format';
import type { Graph } from './graph';

/** One subject's route as actor.route answers it (the fields the canvas reads). */
export type Route = {
	subject: string;
	state: string;
	steps: { subject: string; type: string; from: string; to: string; outcome: string }[];
	waiting: {
		subject: string;
		type: string;
		why: 'timer' | 'retry' | 'due';
		deliver_at: string;
		retry_at?: string | null;
		error?: string | null;
	}[];
};
export type Lit = {
	nodes: Set<string>;
	edges: Set<string>;
	here: string | null;
	waits: Map<string, string>;
};

const WHY = {
	timer: 'a timer, due',
	retry: 'a retry after an error, at',
	due: 'due now, for the next pass, since'
} as const;
const kindOf = (subject: string) => subject.slice(0, Math.max(0, subject.indexOf(':')));

/**
 * What a route lights: the triggers, states and transitions its steps went through (in every actor
 * its round trips reached), the node where its subject rests, and what waits where, with why.
 */
export function litOf(g: Graph, route: Route | null): Lit {
	const lit: Lit = { nodes: new Set(), edges: new Set(), here: null, waits: new Map() };
	if (!route) return lit;
	const has = new Set([...g.nodes.map((n) => n.id), ...g.edges.map((e) => e.id)]);
	const add = (set: Set<string>, id: string) => has.has(id) && set.add(id);
	for (const s of route.steps) {
		const k = kindOf(s.subject);
		add(lit.nodes, `trigger:${k}:${s.type}`);
		add(lit.nodes, `state:${k}:${s.from}`);
		add(lit.nodes, `state:${k}:${s.to}`);
		add(lit.edges, `in:${k}:${s.type}`);
		if (s.from !== s.to) add(lit.edges, `move:${k}:${s.from}>${s.to}`);
	}
	// A story's steps light by the states they stand for; an arrow lights between two lit steps.
	const steps = g.nodes.filter((n) => n.type === 'step' && n.states?.length);
	const stepOf = (kind: string, state: string) =>
		steps.find((n) => n.kind === kind && n.states!.includes(state));
	for (const s of route.steps) {
		const k = kindOf(s.subject);
		for (const st of [s.from, s.to]) {
			const n = stepOf(k, st);
			if (n) lit.nodes.add(n.id);
		}
	}
	for (const e of g.edges)
		if (e.id.startsWith('next:') && lit.nodes.has(e.from) && lit.nodes.has(e.to))
			lit.edges.add(e.id);
	const rest = stepOf(kindOf(route.subject), route.state);
	const here = rest?.id ?? `state:${kindOf(route.subject)}:${route.state}`;
	if (has.has(here)) {
		lit.here = here;
		lit.nodes.add(here);
	}
	for (const w of route.waiting) {
		const at = stamp(w.why === 'retry' && w.retry_at ? w.retry_at : w.deliver_at);
		const why = `${w.type} waits for ${WHY[w.why]} ${at}${w.error ? ` (${w.error})` : ''}`;
		const trigger = `trigger:${kindOf(w.subject)}:${w.type}`;
		if (add(lit.nodes, trigger)) lit.waits.set(trigger, why);
		if (w.subject === route.subject && lit.here && !lit.waits.has(lit.here))
			lit.waits.set(lit.here, why);
	}
	return lit;
}
