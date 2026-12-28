// Whoever moves gathers what the parts of the city have to offer by its name (engine/move/offers.ts):
// a floor, a street full of cars, bodies. What stands all over a small city joins that list as well.
// A field of its own called like one of these is taken for an offer: with the lamps in place nobody
// on a phone could take a step, for a list of bodies was entered like a room.
import { afterAll, expect, setDefaultTimeout, test } from 'bun:test';
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { readGreen } from '../bake/tiles/green/map';
import { GREEN } from '../bake/tiles/green';
import { STREET } from '../bake/tiles/street';
import { Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import type { City } from '../engine/city';
import { Moving } from '../engine/move';
import type { Offers } from '../engine/move/offers';
import { atOnce } from '../engine/part';
import type { Kit } from '../engine/parts';
import type { PartName } from '../engine/solid/register';
import { Stream } from '../engine/stream';
import { openGrowing } from '../engine/stream/growing';
import type { NotesMeta } from '../engine/stream/green/gardener';
import { DAY, sunAt } from '../engine/sun';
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

const stream = new Stream(renderer);
const kit = { height, renderer, pass: () => () => {} } as unknown as Kit;
const grown = await openGrowing(
	kit,
	stream,
	{ houses: {}, street, green },
	{ turn: atOnce, there: [] }
);
afterAll(() => {
	for (const part of grown.parts) part.dispose();
	stream.dispose();
});

/** What a mover asks of a city, with trees and furniture in it and the traffic behind them. */
function cityWith(offers: Offers) {
	const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
	const left = new Set<PartName>(['houses', ...grown.solid]);
	return {
		...{ height, renderer, air, scene: new Scene(), camera: new PerspectiveCamera(55) },
		...{ walls: new Walls(outlines), kit: { height, baked, left }, parts: [...grown.parts, offers] }
	} as unknown as City;
}

test('one walks in a city whose trees and lamps stand all over it, and meets its traffic', () => {
	const cars = { warn() {}, count: 0 } as unknown as Offers['street'];
	const moving = new Moving(cityWith({ street: cars }), { x: 0, z: 40, zoom: 0, yaw: 0, tilt: 0 });
	const { space, street: found } = moving.town;
	expect(found).toBe(cars!);
	// Each brings its bodies once.
	expect(space.rooms.filter((room) => room.solids).length).toBe(2);
	const lamp = [...grown.street!.things.near(0, 40, 200, false)].find(
		({ kind }) => kind === 'candelabra' || kind === 'mast'
	)!;
	expect(space.free(lamp.x, lamp.y, lamp.z, 0.3, 1.8)).toBeFalse();
});
