// The stand-alone page: a folder that holds everything the city asks for, wherever it is put.
import { afterAll, expect, test } from 'bun:test';
import { Glob } from 'bun';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from '../page/build';
import { files } from '../page/files';
import { WISHES } from '../engine/guest/spots';
import { modeOf, TIPS } from '../ui/move/tips';
import { idle, RIDES, type Told, words } from '../ui/move/words';

const out = mkdtempSync(join(tmpdir(), 'munich-page-'));
afterAll(() => rmSync(out, { recursive: true }));

test('the page brings river, lake and grown surfaces along, and names them beside itself', async () => {
	await buildPage(out);
	const { kept, stations, tiles, ...own } = files;
	const near = { ...tiles.houses, worker: tiles.worker };
	for (const file of [own, kept, stations, near].flatMap((list) => Object.values<string>(list))) {
		expect(file.startsWith('assets/')).toBe(true);
		expect(existsSync(join(out, file))).toBe(true);
	}
	expect(Object.keys(own)).toEqual(expect.arrayContaining(['water', 'lake', 'buildings']));
	// Whoever goes down the stairs finds every floor of the stations lit.
	const lit = [...new Glob('under-*.bin').scanSync(`${import.meta.dir}/../assets`)];
	const floors = Object.values(stations).map((file) => file.replace('assets/', ''));
	expect(floors.sort()).toEqual(lit.sort());
	// And whoever walks on finds every tile of the houses.
	const cut = [...new Glob('*.bin').scanSync(`${import.meta.dir}/../assets/tiles`)];
	expect(Object.keys(tiles.houses).sort()).toEqual(cut.map((f) => f.replace('.bin', '')).sort());
	for (const size of ['grown', 'grown-small'])
		expect(existsSync(join(out, `assets/materials/${size}.bin`))).toBe(true);
	expect(existsSync(join(out, 'assets/people-maker.js'))).toBe(true);
	// The photographs the surfaces were measured against stay at home.
	expect(existsSync(join(out, 'assets/materials/photos.bin'))).toBe(false);
	const scripts = [...new Glob('munich*.js').scanSync(out)];
	const script = scripts.map((file) => readFileSync(join(out, file), 'utf8')).join('');
	expect(script).not.toContain('../../assets/');
	expect(script).toContain('"assets/materials/grown.bin"');
	expect(script).toContain('"assets/materials/grown-small.bin"');
}, 60_000);

/** Everything that takes somebody along, as it comes to the screen. */
const KINDS = [
	...['tram', 'bus', 'ubahn', 'sbahn', 'car', 'taxi', 'van', 'motorcycle', 'rickshaw'],
	...['bicycle', 'rowboat', 'pedalo', 'surfboard']
];
const tell = (does: string, kind = '', more: Partial<Told> = {}): Told => ({
	...{ does, kind, line: '', to: '', stop: '' },
	...more
});

test('one plain line offers every ride, and says how to get off again', () => {
	const said = new Map<string, string>();
	for (const kind of KINDS) {
		const bahn = kind.endsWith('bahn');
		const line = kind === 'tram' ? { line: '19', to: 'Ostbahnhof' } : bahn ? { line: 'U3' } : {};
		for (const does of ['board', 'leave', 'stop'])
			if (kind !== 'surfboard' || does !== 'stop')
				said.set(`${kind} ${does}`, words(tell(does, kind, line)));
	}
	for (const does of ['fly', 'land', 'sit', 'stand', 'drive', 'cycle', 'out', 'hail', 'wait'])
		said.set(does, words(tell(does)));
	for (const kind of ['bike', 'compact'])
		for (const does of ['out', 'brake']) said.set(`${kind} ${does}`, words(tell(does, kind)));
	for (const does of ['wait', 'jump', 'let go'])
		said.set(`surfboard ${does}`, words(tell(does, 'surfboard')));
	const odd = [...said].filter(([, text]) => !/^[A-Z][\w ,.]{4,44}$/.test(text));
	expect(odd).toEqual([]);
	expect(said.get('tram board')).toBe('Get on tram 19 to Ostbahnhof');
	expect(words(tell('leave', 'tram', { stop: 'Sendlinger Tor' }))).toBe(
		'Get off at Sendlinger Tor'
	);
	expect(words(tell('board', 'taxi'))).toBe('Get into the taxi');
	// Nobody gets out of a bicycle.
	expect(said.get('bike out')).toBe('Get off');
	expect(said.get('compact out')).toBe('Get out');
	expect(words(tell(''))).toBe('');
	// No key is named where pressing it would do nothing.
	expect(idle(tell('asked', 'car'))).toBe(true);
	expect(idle(tell('board', 'car'))).toBe(false);
	expect(idle(tell('brake', 'bike'))).toBe(true);
	// Under the board there is nothing to lean, and everything can be asked for by a button.
	const none = {} as Parameters<typeof modeOf>[0];
	expect(modeOf(none, true, 'ride')).toBe('wave');
	for (const phase of ['fall', 'under', 'swim'] as const)
		expect(modeOf(none, true, phase)).toBe('fall');
	expect(RIDES.map(({ wish }) => wish)).toEqual([...WISHES]);
	// Whoever has only fingers never reads the name of a key.
	for (const [keys, fingers] of Object.values(TIPS)) {
		expect(Math.max(keys.length, fingers.length)).toBeLessThan(70);
		expect(fingers).not.toMatch(/\b([WASDF]|Space|[Kk]eys?|[Ss]croll|mouse)\b/);
	}
});
