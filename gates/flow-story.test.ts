// G (I-369) Flows explain the round trip. Every flow is drawn as a swim-lane story, end to end:
//   - every actor kind that runs declares its story next to its states: the parties that act (lanes),
//     the steps in time order, each one plain sentence with at most five words of detail, what starts
//     each step (a person, an event, the schedule), the loops back; every declared state stands in a
//     step, so each step carries its live numbers, and a step names its adapter only as `via`;
//   - the story graph (src/lib/flow/story.ts) puts one band per lane, the steps left to right in time
//     order inside their lane's band, no two boxes overlapping; the operation, the outbox and the
//     adapter are notes on the step that uses them (with the adapter's budget), never boxes; a loop
//     is a back edge; the first step is a start and the last an end; the drawing is stable;
//   - a picked subject lights the steps its states went through and rests on the step it is in;
//   - subjects are named (platform and story title for a post), not by a hash;
//   - the canvas never fits a story so small that its text reads under 11 px, and no view's global
//     style leaks into a flow node (the Waitlist's .mark pulled the icon over the text).
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readdirSync, readFileSync } from 'node:fs';
import type { User } from '../api/identity';
import type { Lane, Outbox } from '../src/lib/flow/graph';
import { litOf } from '../src/lib/flow/route';
import { READABLE, storyGraph } from '../src/lib/flow/story';

const admin: User = { id: 'u-story', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(root + path, 'utf8');
/** Every file under dir (relative to the root) ending in ext. */
const files = (dir: string, ext: string): string[] =>
	readdirSync(root + dir, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory()
			? files(`${dir}/${e.name}`, ext)
			: e.name.endsWith(ext)
				? [`${dir}/${e.name}`]
				: []
	);

const { sql } = useLocal('gate-story');
let declarations: typeof import('../api/actors').declarations;
let storyFaults: typeof import('../api/actors/story').storyFaults;
let run: (name: string, input?: object) => Promise<any>;

beforeAll(async () => {
	const ops = await import('../api/ops');
	run = (name, input = {}) => ops.runOp(name, input, admin);
	declarations = (await import('../api/actors')).declarations;
	storyFaults = (await import('../api/actors/story')).storyFaults;
});

const KINDS = ['billing', 'post', 'mail.invite'];

test('every actor kind that runs tells its story, and the story holds against its declaration', () => {
	const ds = declarations();
	for (const k of KINDS) expect(ds.map((d) => d.kind)).toContain(k);
	// The kinds that run: every kind an api/ file registers (mail's from its flows), whatever other
	// gates register in the same process.
	const sources = files('api', '.ts')
		.map(read)
		.filter((t) => t.includes('registerActor('));
	const running = ds.filter(
		(d) => d.kind.startsWith('mail.') || sources.some((t) => t.includes(`kind: '${d.kind}'`))
	);
	expect(running.length).toBeGreaterThanOrEqual(KINDS.length);
	for (const d of running) {
		expect(d.story, `${d.kind} has a story`).not.toBeNull();
		expect(storyFaults(d, d.story!)).toEqual([]);
		for (const s of d.story!.steps) expect(s.title.length).toBeLessThanOrEqual(60);
	}
	expect(ds.some((d) => d.kind === 'intent')).toBe(false);
	const post = ds.find((d) => d.kind === 'post')!.story!;
	expect(post.lanes).toEqual(['You', 'Live', 'Zernio']);
	expect(post.steps.at(-1)!.title).toMatch(/records the failure/);
	expect((post.loops ?? []).map((l) => l.from)).toEqual(['failed', 'hold']);
	// A story that names an undeclared state, lane or adapter, or loops forward, is refused.
	const bad = storyFaults(
		{ kind: 'x', states: ['a', 'b'], effects: ['github'] },
		{
			summary: 'x',
			lanes: ['Live'],
			steps: [
				{ id: 'one', lane: 'Live', title: 'One', when: { event: 'e' }, states: ['a', 'z'] },
				{ id: 'two', lane: 'You', title: 'Two', when: { schedule: true }, via: 'postmark' }
			],
			loops: [{ from: 'one', to: 'two', label: 'forward' }]
		}
	);
	expect(bad.join('\n')).toMatch(/state z is not declared/);
	expect(bad.join('\n')).toMatch(/lane You is not declared/);
	expect(bad.join('\n')).toMatch(/postmark/);
	expect(bad.join('\n')).toMatch(/never ticks/);
	expect(bad.join('\n')).toMatch(/state b is in no step/);
	expect(bad.join('\n')).toMatch(/goes forward/);
});

const outbox: Outbox = {
	waiting: 2,
	adapters: [{ adapter: 'zernio', writes: ['publish'], perMinute: 2, perHour: 90, waiting: 2 }]
};
async function postLane(): Promise<Lane> {
	const { flows } = await run('actor.flows', { limit: 100 });
	const lane = flows.find((l: Lane) => l.kind === 'post') as Lane;
	lane.numbers.states = lane.numbers.states.map((s) => ({
		...s,
		instances:
			s.state === 'publishing' ? 3 : s.state === 'scheduled' ? 2 : s.state === 'approved' ? 1 : 0
	}));
	return lane;
}

test('the story graph: one band per lane, steps in time order inside their band, plumbing as notes', async () => {
	const lane = await postLane();
	expect(lane.story?.steps.length).toBe(6);
	const g = storyGraph([lane], outbox);
	const bands = g.nodes.filter((n) => n.type === 'lane');
	const steps = g.nodes.filter((n) => n.type === 'step');
	expect(bands.map((b) => b.name)).toEqual(['You', 'Live', 'Zernio']);
	expect(steps.map((s) => s.name)).toEqual(lane.story!.steps.map((s) => s.title));
	// No operation, outbox or adapter box: the plumbing is a note on the step that uses it.
	expect(
		g.nodes.filter((n) => ['operation', 'outbox', 'adapter', 'trigger'].includes(n.type))
	).toEqual([]);
	const start = steps.find((s) => s.id === 'step:post:send')!;
	expect(start.note).toMatch(/zernio/);
	expect(start.note).toMatch(/90\/h/);
	expect(start.note).toMatch(/2 waiting/);
	// Live numbers: a step counts the subjects in its states.
	expect(start.stats?.instances).toBe(3);
	expect(steps.find((s) => s.id === 'step:post:hold')!.stats?.instances).toBe(2);
	// A step with no state behind it says it is read from the trace.
	expect(steps.find((s) => s.id === 'step:post:publish')!.traced).toBe(true);
	// Time runs left to right: every step stands right of the steps it follows.
	for (const e of g.edges.filter((e) => !e.back)) {
		const [a, b] = [g.nodes.find((n) => n.id === e.from)!, g.nodes.find((n) => n.id === e.to)!];
		expect(b.x).toBeGreaterThan(a.x + a.w - 1);
		expect(e.label).toBeTruthy();
	}
	// Each step inside its lane's band; no two boxes overlap.
	for (const s of steps) {
		const band = bands.find((b) => b.id === s.parent)!;
		expect(s.y).toBeGreaterThanOrEqual(band.y);
		expect(s.y + s.h).toBeLessThanOrEqual(band.y + band.h);
	}
	for (const a of steps)
		for (const b of steps)
			if (a !== b)
				expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(
					true
				);
	// Loops back are back edges; the first step starts it, the last ends it.
	const loops = g.edges.filter((e) => e.back);
	expect(loops.map((e) => e.label)).toEqual(['tried again', 'cancelled']);
	expect(steps[0]!.start).toMatch(/You approve/);
	expect(steps.at(-1)!.end).toBe(true);
	// Stable whatever the order the flows come in.
	const billing = (await run('actor.flows', { limit: 100 })).flows.find(
		(l: Lane) => l.kind === 'billing'
	);
	expect(JSON.stringify(storyGraph([lane, billing], outbox))).toBe(
		JSON.stringify(storyGraph([billing, lane], outbox))
	);
	const starts = storyGraph([billing], outbox).nodes.map((n) => n.start ?? '');
	expect(
		starts.some((s) => /every 1 h/.test(s)),
		starts.join(' | ')
	).toBe(true);
});

test('one story step aggregates subjects across its states', async () => {
	const { flows } = await run('actor.flows', { limit: 100 });
	const mail = (flows as Lane[]).find((l) => l.kind === 'mail.invite')!;
	mail.numbers.states = mail.numbers.states.map((s) => ({
		...s,
		instances: s.state === 'sent' ? 1 : s.state === 'delivered' ? 2 : 0
	}));
	const step = storyGraph([mail], outbox).nodes.find((n) => n.id === 'step:mail.invite:deliver');
	expect(step?.stats?.instances).toBe(3);
});

test('a picked subject lights the steps it went through and rests on the step it is in', async () => {
	const lane = await postLane();
	const g = storyGraph([lane], outbox);
	const lit = litOf(g, {
		subject: 'post:abc',
		state: 'publishing',
		steps: [
			{ subject: 'post:abc', type: 'publish', from: 'approved', to: 'approved', outcome: 'ok' },
			{ subject: 'post:abc', type: 'answer', from: 'approved', to: 'scheduled', outcome: 'ok' },
			{ subject: 'post:abc', type: 'event', from: 'scheduled', to: 'publishing', outcome: 'ok' }
		],
		waiting: []
	});
	expect([...lit.nodes].sort()).toEqual(
		['step:post:hold', 'step:post:approve', 'step:post:send'].sort()
	);
	expect(lit.here).toBe('step:post:send');
});

test('subjects are named, the text stays readable, and no global style leaks into a flow node', async () => {
	const { id: story } = await run('stories.create_story', { title: 'A flow subject' });
	const { id: post } = await run('stories.draft', {
		story,
		platform: 'x',
		type: 'text',
		content: { text: 'A flow subject' }
	});
	await sql("INSERT INTO actor (kind,key,state) VALUES ('post',$1,'approved')", [post]);
	const { flows } = await run('actor.flows', { limit: 100 });
	for (const l of flows as Lane[]) for (const s of l.subjects) expect(s).toHaveProperty('label');
	expect((flows as Lane[]).find((l) => l.kind === 'post')!.subjects).toContainEqual(
		expect.objectContaining({ subject: 'post:' + post, label: 'x: A flow subject' })
	);
	expect(READABLE).toBeGreaterThanOrEqual(1);
	expect(read('src/lib/flow/Canvas.svelte')).toMatch(/READABLE/);
	// A bare :global(.class) in any view reaches every node of the canvas.
	for (const f of files('src/lib', '.svelte'))
		expect(read(f), f).not.toMatch(/^\t:global\(\.(mark|head|type|sub|why|note)\)/m);
	expect(read('src/lib/Flows.svelte')).toMatch(/storyGraph/);
	expect(read('src/lib/Flows.svelte')).not.toMatch(/s\.key\.slice\(0, 8\)/);
});
