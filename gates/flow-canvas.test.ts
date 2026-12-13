// G (I-317) Flows are a node canvas, drawn from what runs, on our own small canvas. The flow view of
// I-263 drew one lane per actor kind and mail apart; now every flow is one graph of typed nodes:
//   - triggers (the messages a kind accepts: a schedule tick, an adapter's answer, or a message from
//     a person's op or another actor), the actor framed with its states, its operation (the
//     handler and the effects it emits), the outbox (where effects wait, under each adapter's
//     budget) and the adapters (the outside systems), laid out left to right by our own layered
//     layout, stable between loads; every declared kind, message and adapter is a node of its type;
//   - edges carry the live numbers: transitions taken, effects waiting in the outbox;
//   - the canvas math is pure and tested here: Svelte Flow's bezier, fit view and zoom around a point;
//   - one subject's route lights the triggers, states and transitions it went through, and the node
//     where it rests waits with its reason;
//   - the view takes the idea, not the library: no canvas dependency, its parts read only
//     actor.flows, actor.route and mail.flows, take no input, and MailLane and FlowLane are gone.
import { expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { bezier, fitView, visible, ZOOM, zoomAt } from '../src/lib/flow/geometry';
import { graphOf, layoutStable, type Lane, type Outbox } from '../src/lib/flow/graph';
import { litOf } from '../src/lib/flow/route';

const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(root + path, 'utf8');

const numbers = (states: string[]) => ({
	states: states.map((state) => ({
		state,
		instances: state === 'busy' ? 2 : 0,
		handled: 1,
		failed: state === 'idle' ? 1 : 0,
		waiting: 0,
		last: null
	})),
	edges: [{ from: 'idle', to: 'busy', taken: 3 }]
});
const relay: Lane = {
	kind: 'relay',
	description: 'A test relay',
	initial: 'idle',
	states: ['idle', 'busy', 'done', 'lost'],
	transitions: [
		['idle', 'busy'],
		['busy', 'done'],
		['done', 'idle']
	],
	messages: ['start', 'tick', 'github'],
	effects: ['github'],
	tick: { every_s: 600, deploy: false },
	numbers: numbers(['idle', 'busy', 'done', 'lost']),
	subjects: [{ subject: 'relay:a', key: 'a', state: 'busy', at: '2026-12-10T10:00:00.000Z' }]
};
const mail: Lane = {
	kind: 'mail.invite',
	description: 'Mail flow invite',
	initial: 'idle',
	states: ['idle', 'sending', 'sent'],
	transitions: [
		['idle', 'sending'],
		['sending', 'sent']
	],
	messages: ['request', 'postmark'],
	effects: ['postmark'],
	tick: null,
	numbers: { states: [], edges: [] },
	subjects: []
};
const outbox: Outbox = {
	waiting: 4,
	adapters: [
		{ adapter: 'github', writes: ['check', 'dispatch'], perMinute: 60, perHour: 400, waiting: 4 },
		{ adapter: 'postmark', writes: ['mail'], perMinute: 120, perHour: 2000, waiting: 0 }
	]
};

test('every declared kind, message and adapter is a node of its type, laid out left to right', () => {
	const g = graphOf([relay, mail], outbox);
	const of = (type: string) => g.nodes.filter((n) => n.type === type).map((n) => n.id);
	expect(of('actor').sort()).toEqual(['actor:mail.invite', 'actor:relay']);
	expect(of('state')).toHaveLength(7);
	expect(of('trigger').sort()).toEqual(
		[
			'trigger:mail.invite:postmark',
			'trigger:mail.invite:request',
			'trigger:relay:github',
			'trigger:relay:start',
			'trigger:relay:tick'
		].sort()
	);
	expect(of('operation').sort()).toEqual(['operation:mail.invite', 'operation:relay']);
	expect(of('outbox')).toEqual(['outbox']);
	expect(of('adapter').sort()).toEqual(['adapter:github', 'adapter:postmark']);

	const node = (id: string) => g.nodes.find((n) => n.id === id)!;
	// What starts a message: a schedule tick, an adapter's answer, or a message.
	expect(node('trigger:relay:tick').source).toBe('schedule');
	expect(node('trigger:relay:github').source).toBe('answer');
	expect(node('trigger:relay:start').source).toBe('message');
	expect(node('trigger:relay:tick').sub).toMatch(/10 min/);
	// Left to right: triggers, actor, operation, outbox, adapters.
	const x = (id: string) => node(id).x;
	expect(x('trigger:relay:start')).toBeLessThan(x('actor:relay'));
	expect(x('actor:relay') + node('actor:relay').w).toBeLessThan(x('operation:relay'));
	expect(x('operation:relay')).toBeLessThan(x('outbox'));
	expect(x('outbox')).toBeLessThan(x('adapter:github'));
	// States sit inside their frame, by depth from the initial state; an unreachable one last.
	const frame = node('actor:relay');
	for (const s of ['idle', 'busy', 'done', 'lost']) {
		const n = node(`state:relay:${s}`);
		expect(n.parent).toBe('actor:relay');
		expect(n.x).toBeGreaterThanOrEqual(frame.x);
		expect(n.x + n.w).toBeLessThanOrEqual(frame.x + frame.w);
		expect(n.y + n.h).toBeLessThanOrEqual(frame.y + frame.h);
	}
	expect(x('state:relay:idle')).toBeLessThan(x('state:relay:busy'));
	expect(x('state:relay:busy')).toBeLessThan(x('state:relay:done'));
	expect(x('state:relay:done')).toBeLessThan(x('state:relay:lost'));
	// No two nodes outside a frame overlap.
	const free = g.nodes.filter((n) => n.type !== 'state');
	for (const a of free)
		for (const b of free)
			if (a !== b)
				expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(
					true
				);
	// The bounds hold every node.
	for (const n of g.nodes) {
		expect(n.x).toBeGreaterThanOrEqual(g.bounds.x);
		expect(n.y + n.h).toBeLessThanOrEqual(g.bounds.y + g.bounds.h);
	}

	// Edges: messages in, transitions with how often each was taken, effects out with what waits,
	// and an adapter's answer back to its trigger.
	const edge = (id: string) => g.edges.find((e) => e.id === id)!;
	expect(edge('in:relay:start')).toMatchObject({ from: 'trigger:relay:start', to: 'actor:relay' });
	expect(edge('move:relay:idle>busy')).toMatchObject({ count: 3, label: '3 taken' });
	expect(edge('move:relay:busy>done')).toMatchObject({ count: 0 });
	expect(edge('emit:relay')).toMatchObject({ from: 'actor:relay', to: 'operation:relay' });
	expect(edge('wait:relay')).toMatchObject({ from: 'operation:relay', to: 'outbox' });
	expect(edge('send:github')).toMatchObject({ to: 'adapter:github', count: 4, active: true });
	expect(edge('send:postmark')).toMatchObject({ count: 0, active: false });
	expect(edge('answer:relay:github')).toMatchObject({
		from: 'adapter:github',
		to: 'trigger:relay:github',
		back: true
	});
	expect(edge('answer:mail.invite:postmark')).toBeDefined();
	for (const e of g.edges) {
		expect(g.nodes.some((n) => n.id === e.from)).toBe(true);
		expect(g.nodes.some((n) => n.id === e.to)).toBe(true);
	}

	// One flow alone keeps only the adapters it goes through.
	const one = graphOf([mail], outbox);
	expect(one.nodes.filter((n) => n.type === 'adapter').map((n) => n.id)).toEqual([
		'adapter:postmark'
	]);
	// Stable between loads: the same declarations give the same drawing.
	expect(layoutStable([relay, mail], outbox)).toBe(true);
	expect(JSON.stringify(graphOf([relay, mail], outbox))).toBe(
		JSON.stringify(graphOf([relay, mail], outbox))
	);
});

test("Svelte Flow's math, kept: a bezier between handles, fit view, zoom around a point", () => {
	// Forward: the control points pull half the distance out of each handle; the label sits mid-way.
	const b = bezier(0, 0, 100, 50);
	expect(b.path).toBe('M0,0 C50,0 50,50 100,50');
	expect(b.mid).toEqual([50, 25]);
	// Backward: it loops out of the source and into the target instead of cutting through.
	const back = bezier(100, 0, 0, 0);
	const [, c1] = back.path.match(/C(-?[\d.]+),/)!;
	expect(Number(c1)).toBeGreaterThan(100);

	// Fit: the whole graph fits the screen with padding, centred, clamped to the zoom range.
	const v = fitView({ x: 0, y: 0, w: 1000, h: 500 }, 500, 500, 0);
	expect(v.zoom).toBe(0.5);
	expect(v.x).toBe(0);
	expect(v.y).toBe(125);
	expect(fitView({ x: 0, y: 0, w: 10, h: 10 }, 500, 500, 0).zoom).toBe(ZOOM.max);
	expect(fitView({ x: 0, y: 0, w: 1e6, h: 10 }, 500, 500, 0).zoom).toBe(ZOOM.min);
	const padded = fitView({ x: 0, y: 0, w: 400, h: 400 }, 500, 500, 50);
	expect(padded.zoom).toBe(1);
	expect(padded.x).toBe(50);

	// Zoom around the pointer: the graph point under it stays under it.
	const from = { x: 30, y: -20, zoom: 1 };
	const to = zoomAt(from, 200, 100, 2);
	expect(to.zoom).toBe(2);
	const under = (w: typeof from, px: number) => (px - w.x) / w.zoom;
	expect(under(to, 200)).toBeCloseTo(under(from, 200));
	expect(zoomAt(from, 0, 0, 1000).zoom).toBe(ZOOM.max);

	// The minimap's viewport: what of the graph the screen shows.
	expect(visible({ x: -100, y: -50, zoom: 2 }, 400, 300)).toEqual({ x: 50, y: 25, w: 200, h: 150 });
});

test("a subject's route lights what it went through and waits where it rests, with why", () => {
	const g = graphOf([relay, mail], outbox);
	const lit = litOf(g, {
		subject: 'relay:a',
		state: 'busy',
		steps: [
			{ subject: 'relay:a', type: 'start', from: 'idle', to: 'busy', outcome: 'ok' },
			{ subject: 'mail.invite:x', type: 'request', from: 'idle', to: 'sending', outcome: 'ok' }
		],
		waiting: [{ subject: 'relay:a', type: 'tick', why: 'timer', deliver_at: '2026-12-10T11:00Z' }]
	});
	expect([...lit.nodes].sort()).toEqual(
		[
			'trigger:relay:start',
			'state:relay:idle',
			'state:relay:busy',
			'trigger:mail.invite:request',
			'state:mail.invite:idle',
			'state:mail.invite:sending',
			'trigger:relay:tick'
		].sort()
	);
	expect([...lit.edges].sort()).toEqual(
		[
			'in:relay:start',
			'move:relay:idle>busy',
			'in:mail.invite:request',
			'move:mail.invite:idle>sending'
		].sort()
	);
	expect(lit.here).toBe('state:relay:busy');
	expect(lit.waits.get('trigger:relay:tick')).toMatch(/timer/);
	expect(lit.waits.get('state:relay:busy')).toMatch(/tick/);
	// Nothing picked lights nothing.
	expect(litOf(g, null).nodes.size).toBe(0);
});

test('one drawing for every flow, on our own canvas: no dependency, read-only, lanes gone', () => {
	const pkg = JSON.parse(read('package.json'));
	const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
	expect(deps.filter((d) => /xyflow|svelte-flow|cytoscape|dagre|elkjs|d3/.test(d))).toEqual([]);
	expect(existsSync(root + 'src/lib/FlowLane.svelte')).toBe(false);
	expect(existsSync(root + 'src/lib/MailLane.svelte')).toBe(false);

	const parts = [
		'src/lib/Flows.svelte',
		...readdirSync(root + 'src/lib/flow').map((f) => `src/lib/flow/${f}`)
	];
	expect(parts).toContain('src/lib/flow/Canvas.svelte');
	const ops = new Set<string>();
	for (const p of parts) {
		const src = read(p);
		for (const m of src.matchAll(/op<[^>]*>\(\s*'([a-z_.]+)'/g)) ops.add(m[1]!);
		expect(src).not.toMatch(/<(input|textarea|select|form)\b|contenteditable|\{@html/);
		// Only our own code and Svelte: no canvas library behind it.
		for (const m of src.matchAll(/from '([^']+)'/g))
			expect(m[1]!).toMatch(/^(\.{1,2}\/|svelte(\/|$))/);
	}
	expect([...ops].sort()).toEqual(['actor.flows', 'actor.route', 'mail.flows']);
	// The canvas pans and zooms by pointer and wheel, and draws a minimap.
	const canvas = read('src/lib/flow/Canvas.svelte');
	for (const handler of ['onpointerdown', 'onpointermove', 'onwheel'])
		expect(canvas).toContain(handler);
	expect(canvas).toMatch(/class="minimap radius-sm"/);
});
