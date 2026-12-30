// A timeline made of timelines: a shot is a leaf, or another timeline that stands in its place.
import { expect, test } from 'bun:test';
import { linkKey, type Manifest } from '../api/shared';
import { checkKind } from '../api/engine/kinds';
import { unfolded } from '../src/lib/engine/composite';

const shot = (id: string, seconds: number) => ({ id, title: id, seconds, from: 0, scene: 'maia' });
const captions = { id: 'captions', program: { doc: 'captions', at: 'main' }, params: {} };
const outro = {
	voices: { maia: { name: 'Maia', color: '#ffffff' } },
	draws: [captions, { id: 'stars', program: { doc: 'stars', at: 'main' }, params: {} }],
	shots: [shot('walk', 4), shot('dome', 3)],
	lines: [
		{ id: 'l1', at: 1, seconds: 1, voice: 'maia', text: 'Or nominate' },
		{ id: 'l2', at: 0.5, to: { shot: 'dome' }, seconds: 1, voice: 'maia', text: 'Submit now' }
	],
	clips: [{ id: 'maia', to: { shot: 'walk' }, seconds: 4 }],
	pills: [{ id: 'link', at: 5, text: 'www.maia.city' }]
};
const short = {
	draws: [captions],
	shots: [shot('one', 10), { id: 'outro', timeline: { doc: 'short-outro', at: 'main' } }],
	lines: [{ id: 'l1', at: 2, seconds: 1, voice: 'me', text: 'Hello' }],
	voices: { me: { name: 'Me', color: '#000000' } }
};
const manifest = (docs: Record<string, object>, root: string) =>
	({
		hash: 'h',
		root: linkKey({ doc: root, at: 'main' }),
		docs: Object.fromEntries(
			Object.entries(docs).map(([id, data]) => [
				linkKey({ doc: id, at: 'main' }),
				{ id, title: id, kind: 'timeline', data }
			])
		)
	}) as unknown as Manifest;
const film = (m: Manifest) => m.docs[m.root].data as Record<string, any>;

test('another timeline stands where a shot would, with all it holds', () => {
	const f = film(unfolded(manifest({ short, 'short-outro': outro }, 'short')));
	expect(f.shots.map((s: any) => s.id)).toEqual(['one', 'outro-walk', 'outro-dome']);
	// What counted from its beginning counts from where it stands; what goes with something still does.
	expect(f.lines.map((l: any) => [l.id, l.at, l.to])).toEqual([
		['l1', 2, undefined],
		['outro-l1', 11, undefined],
		['outro-l2', 0.5, { shot: 'outro-dome' }]
	]);
	expect(f.clips[0]).toMatchObject({ id: 'outro-maia', to: { shot: 'outro-walk' } });
	expect(f.pills[0]).toMatchObject({ id: 'outro-link', at: 15 });
	expect(Object.keys(f.voices).sort()).toEqual(['maia', 'me']);
	// A program that both use draws once.
	expect(f.draws.map((d: any) => d.program.doc)).toEqual(['captions', 'stars']);
});

test('what a film leaves open the timeline in it says, but not how that one is shown by itself', () => {
	const table = { ...outro, form: 'snippet', cover: { from: 0 }, board: 'Ada', founder: 'Example' };
	const f = film(
		unfolded(manifest({ short: { ...short, founder: 'Tommi' }, 'short-outro': table }, 'short'))
	);
	expect([f.board, f.founder, f.form, f.cover]).toEqual(['Ada', 'Tommi', undefined, undefined]);
});

test('it stands as long as the film says: its last shot takes what is left', () => {
	const at = (seconds: number) => ({
		...short,
		shots: [{ id: 'outro', timeline: { doc: 'short-outro', at: 'main' }, seconds }, shot('end', 1)]
	});
	const stands = (seconds: number) =>
		film(unfolded(manifest({ short: at(seconds), 'short-outro': outro }, 'short')));
	expect(stands(9).shots.map((s: any) => s.seconds)).toEqual([4, 5, 1]);
	expect(() => stands(4)).toThrow('outro is over before its last shot');
	expect(() => checkKind('timeline', { data: at(9), files: {} })).not.toThrow();
});

test('a timeline without another one stays the very same', () => {
	const m = manifest({ 'short-outro': outro }, 'short-outro');
	expect(unfolded(m)).toBe(m);
});

test('composites hold composites, and one that holds itself is refused', () => {
	const held = { shots: [{ id: 'in', timeline: { doc: 'short', at: 'main' } }] };
	const f = film(unfolded(manifest({ held, short, 'short-outro': outro }, 'held')));
	expect(f.shots.map((s: any) => s.id)).toEqual(['in-one', 'in-outro-walk', 'in-outro-dome']);
	expect(f.pills[0].at).toBe(15);
	const ring = { shots: [{ id: 'me', timeline: { doc: 'ring', at: 'main' } }] };
	expect(() => unfolded(manifest({ ring }, 'ring'))).toThrow('holds itself');
});

test('settings are words, checked where they are said and where they are asked for', () => {
	const line = { id: 'l', at: 0, seconds: 1, voice: 'maia', text: 'x' };
	const check =
		(settings: Record<string, string | number>, when: Record<string, string | boolean>) => () =>
			checkKind('timeline', {
				data: { ...outro, clips: [], settings, lines: [{ ...line, when }] },
				files: {}
			});
	expect(check({ founders: 'one' }, { founders: 'one' })).not.toThrow();
	expect(check({ founders: 1 }, {})).toThrow('data.settings.founders');
	expect(check({}, { founders: true })).toThrow('data.lines.0.when');
});

test('a shot is checked as a leaf or as a composite', () => {
	expect(() => checkKind('timeline', { data: short, files: {} })).not.toThrow();
	const wrong = { ...short, shots: [{ ...shot('one', 10), seconds: 0 }] };
	expect(() => checkKind('timeline', { data: wrong, files: {} })).toThrow('data.shots.0.seconds');
});

test('one timeline has variants: what says `when` is there only with that setting', () => {
	const line = (id: string, when?: object) => ({
		id,
		at: 1,
		seconds: 1,
		voice: 'maia',
		text: id,
		when
	});
	const ending = {
		...outro,
		settings: { founders: 'many' },
		lines: [line('one', { founders: 'one' }), line('many', { founders: 'many' }), line('all')],
		sounds: [{ id: 'one', at: 0, seconds: 1, when: { founders: 'one' } }]
	};
	const said = (docs: Record<string, object>, root: string) => {
		const f = film(unfolded(manifest(docs, root)));
		return [f.lines, f.sounds ?? []].map((all: any[]) => all.map((l) => l.id.split('-').pop()));
	};
	// By itself it shows its own setting; in a film that says another, that one, however deep.
	expect(said({ ending }, 'ending')).toEqual([['many', 'all'], []]);
	const inside = (doc: string, more = {}) => ({
		...{ shots: [{ id: 'end', timeline: { doc, at: 'main' } }], voices: {} },
		...more
	});
	expect(said({ film: inside('ending'), ending }, 'film')).toEqual([['many', 'all'], []]);
	const one = inside('middle', { settings: { founders: 'one' } });
	const docs = { film: one, middle: inside('ending'), ending };
	expect(said(docs, 'film')).toEqual([['one', 'all'], ['one']]);
});

test('each setting left out is the one of the timeline that asks for it', () => {
	const ending = { ...outro, settings: { founders: 'many', mood: 'warm' } };
	const f = { ...short, settings: { founders: 'one' } };
	const data = film(unfolded(manifest({ f, 'short-outro': ending }, 'f')));
	expect(data.settings).toEqual({ founders: 'one', mood: 'warm' });
});
