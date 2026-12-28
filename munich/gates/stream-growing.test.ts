// Trees and furniture stand by themselves in a city that comes as one goes. So nobody else may build
// them there as well, in the picture or in the way; and everybody else's city has them as before.
import { afterAll, expect, setDefaultTimeout, test } from 'bun:test';
import { Mesh, type Object3D, Scene, WebGLRenderer } from 'three';
import { readGreen } from '../bake/tiles/green/map';
import { GREEN } from '../bake/tiles/green';
import { STREET } from '../bake/tiles/street';
import { Walls } from '../city/outlines';
import { Space } from '../engine/move/space';
import { standsOf } from '../engine/move/stands';
import { atOnce } from '../engine/part';
import type { Kit } from '../engine/parts';
import { buildPeople } from '../engine/people';
import type { Pass } from '../engine/render/pipeline';
import { bodiesOf, type PartName } from '../engine/solid/register';
import { Stream } from '../engine/stream';
import { coming, PIECED, SITES } from '../engine/stream/budget';
import { openGrowing } from '../engine/stream/growing';
import type { NotesMeta } from '../engine/stream/green/gardener';
import { paperCanvas, paperPage } from '../film/weight/paper';
import { asset } from './read';

setDefaultTimeout(200_000);
const back = paperPage();
afterAll(back);
const renderer = new WebGLRenderer({ canvas: paperCanvas(402, 714) });
const { baked, height, outlines } = readGreen();
const street = `file://${STREET}things.bin`;
const ids = ['trees', 'plots', ...asset<NotesMeta>('green/plots').meta.tiles.map(({ id }) => id)];
const green = Object.fromEntries(ids.map((id) => [id, `file://${GREEN}${id}.bin`]));
const YARDS: PartName = 'gateways and yards';

test('only a city whose files bring the trees leaves them out of its list', () => {
	const tiles = { houses: {}, green: {} };
	const names = (which: Parameters<typeof coming>[0]): string[] => [...coming(which)].sort();
	const sites = [...Object.keys(SITES), ...PIECED].sort();
	expect(names({ rung: 'pocket', tiles })).toEqual([...sites, 'trees'].sort());
	expect(names({ rung: 'pocket', tiles: { houses: {} } })).toEqual(sites);
	// The smallest city is the same one in smaller numbers: its places come as one goes there too.
	expect(names({ rung: 'bare', tiles })).toEqual([...sites, 'trees'].sort());
	expect(names({ tiles })).toEqual([]);
});

/** The steps that parts put into the picture, and what notes them. */
function steps(): [Pass[], Kit['pass']] {
	const list: Pass[] = [];
	return [list, (it) => (list.push(it), () => {})];
}

/** How many lamps the people of a city bring, and the steps they put into the picture. */
function furnitureOf(more: Partial<Kit>) {
	const [passes, pass] = steps();
	const kit = { baked, height, renderer, walls: new Walls(outlines), scene: new Scene() };
	const small = { rung: 'pocket', x: 0, z: 40 } as const;
	const left = new Set([YARDS]);
	const part = buildPeople({ ...kit, small, left, pass, ...more } as Kit) as {
		object: Object3D;
		dispose(): void;
	};
	const lamps = part.object
		.getObjectByName('furniture')!
		.children.filter((it): it is Mesh => it instanceof Mesh)
		.map((it) => it.geometry.getAttribute('how').count);
	part.dispose();
	return { lamps, passes: passes.length };
}

test('people bring no lamp where the lamps stand already, and all of them where not', () => {
	const [with_, without] = [furnitureOf({}), furnitureOf({ furnished: true })];
	expect(with_.lamps[0]!).toBeGreaterThan(1000);
	expect(without.lamps).toEqual([0]);
	expect(with_.passes - without.passes).toBe(1);
});

test('what stands by itself says whose bodies the register leaves out', async () => {
	const stream = new Stream(renderer);
	const [passes, pass] = steps();
	const kit = { height, renderer, pass } as unknown as Kit;
	const grown = await openGrowing(kit, stream, { houses: {}, street }, { turn: atOnce, there: [] });
	expect(grown.solid).toEqual(['people']);
	expect(passes.length).toBe(1);
	const ground = { height, list: outlines, baked };
	const of = (left: PartName[]) =>
		new Set(bodiesOf(ground, false, new Set(left)).map((body) => body.of));
	expect(of([]).has('people')).toBeTrue();
	expect(of(grown.solid).has('people')).toBeFalse();
	const bare = { ...kit, small: { rung: 'bare', x: 0, z: 0 } } as Kit;
	const none = await openGrowing(bare, stream, { houses: {}, street }, { turn: atOnce, there: [] });
	expect([none.parts.length, none.solid]).toEqual([0, []]);
	for (const part of grown.parts) part.dispose();
	stream.dispose();
});

test('whoever asks for room far from the eye meets trunks and furniture there too', async () => {
	// All bicycles of the city are put down once, wherever the eye is: none may stand in a bench or a
	// tree, and none be missing because others took its place.
	const stream = new Stream(renderer);
	const kit = { height, renderer, pass: steps()[1] } as unknown as Kit;
	const files = { houses: {}, street, green };
	const grown = await openGrowing(kit, stream, files, { turn: atOnce, there: [] });
	const ground = { height, list: outlines, baked };
	const waiting = (left: PartName[], rooms: Space['rooms'] = []) => {
		const space = new Space(height, outlines, baked, bodiesOf(ground, false, new Set(left)));
		space.rooms.push(...rooms);
		return standsOf(space, baked).map(
			({ kind, x, z }) => `${kind} ${x.toFixed(2)} ${z.toFixed(2)}`
		);
	};
	const all = waiting([]);
	const rooms = grown.parts.map((it) => (it as unknown as { indoors: Space['rooms'][0] }).indoors);
	const own = waiting(grown.solid, rooms);
	const missing = all.filter((it) => !own.includes(it));
	const wrong = own.filter((it) => !all.includes(it));
	// Places are kept to the centimetre, so one that only just fits may be judged otherwise.
	expect([missing.length, wrong.length].map((n) => n > 4)).toEqual([false, false]);
	for (const part of grown.parts) part.dispose();
	stream.dispose();
});
