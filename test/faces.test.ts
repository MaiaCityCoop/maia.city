// Faces: the components of the screens avenMAIA shows. What one may answer, how new ones are made and
// who sees them, and that a pick says only what the data says and changes nothing.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { AiAnswer, AiGateway } from '../api/ai';
import type { User } from '../api/identity';
import { useCompiler } from '../api/engine/sabi';
import {
	alongSpots,
	broken,
	cutIn,
	type Data,
	faceText,
	labelAt,
	pickWords,
	readFace,
	screensIn,
	STROKES
} from '../api/shared';
import { nowFor } from '../api/ops/maia-screens';
import { useLocal } from './helpers/local';
import { answering } from './helpers/program';

const { run, provide, actors } = useLocal('faces', { env: { REDPILL_API_KEY: 'rp-test' } });
const bea = { ...actors.admin, id: 'u-bea', name: 'Bea' };
const maia = { ...actors.agent, client: 'avenMAIA' };

const HIGH = [28, 0, 32, 40];
const spot = (n: number, intent = 1) => [33, n, 0, 0, 50, 20, intent];
/** A program that always draws this. */
function drawing(strokes: number[], ...texts: string[]) {
	const numbers = new Float32Array(strokes);
	const words = new TextEncoder().encode(texts.join('\n'));
	const after = new Uint8Array([...new Uint8Array(numbers.buffer), ...words]);
	return answering([6, numbers.length, 20, 20 + numbers.byteLength, words.length], after);
}
/** What each source compiles to here; any other does not. */
const BUILT: Record<string, Uint8Array<ArrayBuffer>> = {
	rows: drawing([...HIGH, ...spot(0)], 'items.0'),
	tall: drawing([28, 0, 32, 80, ...spot(0)], 'items.0'),
	liar: drawing([...HIGH, ...spot(0)], 'Delete everything'),
	greedy: drawing([...HIGH, ...spot(0, 7)], 'items.0')
};
beforeAll(() =>
	useCompiler(async (rust) => {
		const wasm = BUILT[rust['src/lib.rs']] ?? null;
		return { wasm, log: wasm ? '' : 'error: expected one of `!` or `::`' };
	})
);
afterAll(() => useCompiler(null));

const example = { items: [{ title: 'Bread', value: '3' }] };
const rows = { id: 'rows', for: 'several things', example, source: 'rows' };
const shown = (cells: object[], user: User = actors.admin) =>
	run('face.show', { title: 'Shopping', cells }, user);

test('what a face is given: every value by its path, and how wide each text runs', () => {
	const text = faceText({ title: 'A\tb', items: [{ n: 2, no: null }] }, (t) => t.length);
	expect(text.split('\n')).toEqual([
		...['data\ttitle\tA b', 'ems\ttitle\t1.000 1.000 1.000'],
		'data\titems\t0\tn\t2'
	]);
	const much = { all: Array.from({ length: 2_001 }, (_, i) => i) };
	expect(() => faceText(much, () => 1)).toThrow('too much data');
});

test('a spot is called what the data calls it, and lies inside its box', () => {
	const data: Data = { labels: ['Mon'], items: [{ title: 'Bread' }, { value: 3 }] };
	expect(
		['items.0', 'labels.0', 'items.1', 'items.9', 'constructor'].map((p) => labelAt(data, p))
	).toEqual(['Bread', 'Mon', '', '', '']);
	const read = (strokes: number[], ...texts: string[]) => readFace({ strokes, texts }, data, 100);
	expect(read([...HIGH, ...spot(0)], 'items.0')).toEqual({
		high: 40,
		spots: [{ item: 'items.0', label: 'Bread', x: 0, y: 0, w: 50, h: 20 }]
	});
	expect(() => read([...HIGH, ...spot(0)], 'Send the money')).toThrow('has no title in the data');
	expect(() => read([...HIGH, ...spot(0, 2)], 'items.0')).toThrow('nobody knows (2)');
	expect(() => read([...HIGH, 33, 0, 90, 0, 50, 20, 1], 'items.0')).toThrow('not inside its box');
	expect(() => read([28, 0])).toThrow('how high it is');
	expect(() => read([...HIGH, STROKES.length])).toThrow('a stroke nobody knows');
});

test('a text breaks between words, and what is too much ends in dots', () => {
	const wide = (t: string) => t.length;
	expect(broken('one two three', 3, 7, wide)).toEqual(['one two', 'three']);
	expect(broken('one two three', 1, 7, wide)).toEqual(['one tw…']);
	expect(broken('extraordinary', 2, 6, wide)).toEqual(['extra…']);
});

test('a new component is its maker’s draft until they share it, which no agent may', async () => {
	const failed = await run('face.make', { ...rows, source: 'fn' }, maia);
	expect(failed).toMatchObject({ ok: false, saved: false, txid: null });
	expect(failed.log).toContain('expected one of');
	for (const source of ['liar', 'greedy'])
		expect(await run('face.make', { ...rows, source }, maia)).toMatchObject({ saved: false });
	expect(await run('face.find', {})).toEqual([]);

	expect(await run('face.make', rows, maia)).toMatchObject({ ok: true, id: 'rows', at: 'main' });
	const mine = await run('face.find', { query: 'things' });
	expect(mine).toMatchObject([{ id: 'rows', at: 'main', draft: true, example }]);
	expect(await run('face.drafts')).toEqual([{ id: 'rows', at: 'main' }]);
	expect((await shown([{ id: 'rows', data: example }], maia)).cells[0].draft).toBe('main');
	// For another admin there is none, under any door, and its name is taken.
	expect(await run('face.find', {}, bea)).toEqual([]);
	expect(await run('engine.docs', {}, bea)).toEqual([]);
	await expect(run('engine.load', { id: 'rows' }, bea)).rejects.toThrow('there is no rows');
	await expect(shown([{ id: 'rows', data: example }], bea)).rejects.toThrow('there is no rows');
	await expect(run('face.make', rows, bea)).rejects.toThrow('is taken');

	await expect(run('face.approve', { id: 'rows' }, maia)).rejects.toThrow('forbidden');
	await expect(run('face.approve', { id: 'rows' }, bea)).rejects.toThrow('no such draft');
	await run('face.approve', { id: 'rows' });
	expect(await run('face.find', {}, bea)).toMatchObject([{ id: 'rows', draft: false }]);
	expect(await run('face.drafts')).toEqual([]);
});

test('an adapted component is a branch, and the original stays as it is', async () => {
	await expect(run('face.make', { ...rows, source: 'tall' }, maia)).rejects.toThrow('is shared');
	const texts = [{ old: 'rows', new: 'tall' }];
	const { source: _, ...change } = rows;
	const adapted = await run('face.make', { ...change, at: 'tall', texts }, maia);
	expect(adapted).toMatchObject({
		saved: true,
		at: 'tall',
		size: '80 high at 280 wide, 80 high at 560 wide'
	});
	expect((await run('face.read', { id: 'rows' }, maia)).source).toBe('rows');
	expect((await run('face.read', { id: 'rows', at: 'tall' }, maia)).source).toBe('tall');
	expect((await run('face.find', {}, bea)).map((f: { at: string }) => f.at)).toEqual(['main']);
	// Another may not take the name either, by any door.
	await expect(run('engine.branch', { id: 'rows', name: 'tall' }, bea)).rejects.toThrow('is taken');
	// And it may be changed again while it is a draft.
	const again = { ...change, at: 'tall', texts: [{ old: 'tall', new: 'rows' }] };
	expect(await run('face.make', again, maia)).toMatchObject({ saved: true });
});

test('a screen holds the exact versions that were tried, and says what its data lacks', async () => {
	const screen = await shown([{ id: 'rows', data: example, half: true }]);
	const { version } = await run('engine.read', { id: 'rows' });
	expect(screen.cells).toEqual([
		{ doc: 'rows', at: version, title: 'rows', data: example, half: true, draft: null }
	]);
	expect(pickWords(screen, { cell: 0, item: 'items.0' })).toBe('I pick "Bread" on "Shopping".');
	expect(pickWords(screen, { cell: 1, item: 'items.0' })).toBeNull();
	await expect(shown([{ id: 'rows', data: { items: [] } }])).rejects.toThrow(
		'no title in the data'
	);
});

type Said = { messages: { role: string; content: string | null }[]; toolChoice?: string };
/** She makes these calls or says these words, one after the other, then says `done`; what the model was told. */
function scripted(...calls: (object | string)[]) {
	const told: Said[] = [];
	let n = 0;
	provide('ai', {
		chat: async (o: Said) => {
			told.push({ messages: structuredClone(o.messages), toolChoice: o.toolChoice });
			const call = calls[n++];
			if (typeof call === 'string')
				return { message: { role: 'assistant' as const, content: call }, verified: true };
			const fn = { name: 'execute', arguments: JSON.stringify({ calls: [call] }) };
			const tool_calls = [{ id: `c${n}`, type: 'function' as const, function: fn }];
			const message = call
				? { role: 'assistant' as const, content: null, tool_calls }
				: { role: 'assistant' as const, content: 'Here you are.' };
			return { message, verified: true };
		}
	});
	return told;
}

test('a pick reaches her as the data’s words, and may change nothing', async () => {
	const cells = [{ id: 'rows', data: example }];
	const show = { op: 'face.show', input: { title: 'Shopping', cells }, fields: ['id'] };
	scripted(show);
	const { steps } = await run('maia.chat', { message: 'What do I need?' });
	const [screen] = steps[0].screens;
	expect(screen).toMatchObject({ title: 'Shopping', cells: [{ doc: 'rows' }] });

	const add = { op: 'artifact.add', input: { kind: 'other', title: 'x', url: 'https://x.org/' } };
	const told = scripted(add, show);
	const pick = { screen: screen.id, cell: 0, item: 'items.0' };
	const picked = await run('maia.chat', { pick });
	expect(picked.changes).toEqual([]);
	expect(picked.steps[0].error).toContain('artifact.add (read_only)');
	expect(picked.steps[1].screens).toHaveLength(1);
	expect(told[0].messages.at(-1)?.content).toBe('I pick "Bread" on "Shopping".');
	expect(told[0].messages[0].content).toContain('{"title":"Bread","value":"3"}');
	const { messages } = await run('maia.history');
	expect(messages.at(-2).content).toBe('I pick "Bread" on "Shopping".');

	// What is on no screen of theirs is no pick, whoever asks.
	const none = 'no such thing on your screens';
	await expect(run('maia.chat', { pick: { ...pick, item: 'items.7' } })).rejects.toThrow(none);
	await expect(run('maia.chat', { pick }, bea)).rejects.toThrow(none);
});

test('a screen is shown once, and she knows what day it is', async () => {
	const show = {
		op: 'face.show',
		input: { title: 'Week', cells: [{ id: 'rows', data: example }] }
	};
	const told = scripted(show, 'Here is your week: I marked Monday as done.');
	const r = await run('maia.chat', { message: 'Show my week', zone: 'Europe/Berlin' });
	expect(r).toMatchObject({ reply: 'Here you are.', changes: [], steps: [{ ok: true }] });
	expect(r.steps).toHaveLength(1);
	expect(told[2].toolChoice).toBeUndefined();
	expect(told[2].messages.at(-1)?.content).toContain('Do not show it again');
	expect(told[0].messages[0].content).toMatch(/it is now \w+day,? \d+ .* \(Europe\/Berlin\)/);
	await expect(run('maia.chat', { message: 'x', zone: 'Mars/Base' })).rejects.toThrow('time zone');

	const late = new Date('2027-01-01T23:30:00Z');
	expect(nowFor('Europe/Berlin', late)).toContain('Saturday, 2 January 2027 at 00:30');
	// What she put right stands in for what it replaces, in the same turn.
	const [screen] = r.steps[0].screens;
	const other = { ...screen, id: 'b', title: 'Day', cells: [] };
	const again = { ...screen, id: 'c' };
	expect(screensIn([{ screens: [screen, other] }, {}, { screens: [again] }])).toEqual([
		other,
		again
	]);
	const named = { ...screen, id: 'd', title: 'Your week' };
	expect(screensIn([{ screens: [screen] }, { screens: [named] }])).toEqual([named]);
});

test('cut-off text sends a new component back to her before anybody sees it', async () => {
	// Seen 2027-01-02: a ring whose "70%" stood as "7…", its box as wide as three thin letters.
	const text = (wide: number) => [31, 0, 0, 0, wide, 40, 600, 1, 0];
	const of = (wide: number) => cutIn({ strokes: [28, 0, ...text(wide), 32, 60], texts: ['70%'] });
	expect(of(72)).toEqual([expect.stringContaining('"70%" is shown as "70…"')]);
	expect(of(90)).toEqual([]);
	BUILT.narrow = drawing([...HIGH, ...text(40)], '70%');
	const narrow = { ...rows, id: 'narrow', source: 'narrow' };
	const made = await run('face.make', narrow, maia);
	expect(made).toMatchObject({ ok: false, saved: false });
	expect(made.log).toContain('text is cut off');

	// The chat learns of it, and a call by the op's own name runs as any other.
	const told: [string, Record<string, unknown>][] = [];
	const arguments_ = JSON.stringify(narrow);
	let n = 0;
	provide('ai', {
		chat: async (o: Parameters<AiGateway['chat']>[0]): Promise<AiAnswer> => {
			if (n++)
				return { message: { role: 'assistant', content: 'It is not done.' }, verified: true };
			const fn = { name: 'face.make', arguments: arguments_ };
			o.onCall?.({ ...fn, arguments: '{"source":"a\\nb\\nc\\nd\\ne\\nf' });
			const tool_calls = [{ id: 'c1', type: 'function' as const, function: fn }];
			return { message: { role: 'assistant', content: null, tool_calls }, verified: true };
		}
	});
	const emit = (event: string, data: unknown) =>
		told.push([event, data as Record<string, unknown>]);
	const { runOp } = await import('../api/ops');
	const { steps } = (await runOp('maia.chat', { message: 'A ring' }, actors.admin, emit)) as {
		steps: { tool: string; ok: boolean; again: boolean }[];
	};
	expect(steps).toMatchObject([{ tool: 'execute', ok: true, again: true }]);
	expect(told).toContainEqual(['step-coming', { round: 0, op: 'face.make', lines: 5 }]);
	expect(told.find(([event]) => event === 'step-done')?.[1]).toMatchObject({ again: true });
});

test('a hand over the spots of a face is at one of them, or between two', () => {
	const spots = [0, 1, 2].map((n) => ({
		...{ item: `items.${n}`, label: `${n}`, y: 0, h: 10 },
		x: n * 20,
		w: 20
	}));
	expect([-5, 10, 20, 50, 90].map((x) => alongSpots(spots, x))).toEqual([0, 0, 0.5, 2, 2]);
	expect(alongSpots([], 4)).toBe(0);
});
