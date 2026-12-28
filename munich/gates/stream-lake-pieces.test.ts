// In which pieces the lake comes: none of them more than a phone bears at once, and each takes the
// place of what the city has there only once it stands itself.
import { expect, test } from 'bun:test';
import { Object3D } from 'three';
import { awayFrom } from '../city/tile';
import { BOX, isWater } from '../engine/lake/place';
import { lakeSites } from '../engine/lake/sites';
import type { Kit } from '../engine/parts';
import { POT } from '../engine/stream/budget';
import type { Parcel } from '../engine/parcel';
import { type Around, ParcelSite } from '../engine/stream/parcel';
import { hiring } from '../engine/guest/kinds/water/hire';

const pieces = lakeSites('lake.bin', hiring);
const named = (name: string): Parcel => pieces.find((it) => it.name === name)!;

test('no piece of the lake is more than a phone bears, and all of them fit under the lid', () => {
	expect(pieces.map(({ name }) => name)).toEqual([
		'lake',
		'Seehaus',
		'lake boats',
		'lake garden',
		'lake life'
	]);
	for (const { weight } of pieces) {
		expect(weight.card).toBeLessThanOrEqual(20e6);
		expect(weight.page).toBeLessThanOrEqual(12e6);
	}
	const sum = (of: 'card' | 'page') => pieces.reduce((n, { weight }) => n + weight[of], 0);
	expect(sum('card')).toBeLessThan(POT.card);
	expect(sum('page')).toBeLessThan(POT.page);
});

/** Shows a piece and lets it go, and tells what the city heard of it. */
async function told(name: string): Promise<string[]> {
	const heard: string[] = [];
	const say = (what: string) => (it: string, there: boolean, only?: string) =>
		void heard.push([what, it, there ? 'there' : 'gone', only].filter(Boolean).join(' '));
	const road = {
		turn: async (work: Generator) => void [...work],
		ready: async () => {}
	};
	const stage = {
		...{ road, frame: () => undefined, come: () => {}, go: () => {}, leave: () => {} },
		owned: { now: () => 0, take: () => new Set(), give: () => {} },
		replace: say('replaced'),
		bodies: (it: string) => void heard.push(`bodies ${it}`)
	} as unknown as Around;
	const plain = {
		...named(name),
		fetch: undefined,
		there: undefined,
		*build() {
			return { layer: 'map', object: new Object3D(), update() {}, dispose() {} };
		}
	} as Parcel;
	const site = new ParcelSite(plain, {} as Kit, stage);
	const object = await site.build(name, 'place', () => true);
	site.shown(name, 'place', object);
	site.gone(name, 'place', object, true);
	return heard;
}

test('the plain house by the lake stands until the Seehaus does, whatever the shore does', async () => {
	const lake = 'lake and Seehaus';
	expect(await told('lake')).toEqual([
		`bodies ${lake}`,
		`replaced ${lake} there rest`,
		`replaced ${lake} gone rest`
	]);
	expect(await told('Seehaus')).toEqual([
		`replaced ${lake} there houses`,
		`replaced ${lake} gone houses`
	]);
});

test('the Seehaus is there from every bank of the lake', () => {
	const { box, reach } = named('Seehaus');
	let banks = 0;
	for (let x = BOX.minX; x <= BOX.maxX; x += 16)
		for (let z = BOX.minZ; z <= BOX.maxZ; z += 16) {
			if (!isWater(x, z)) continue;
			banks++;
			expect(awayFrom(box, x, z)).toBeLessThan(
				reach({ x, z, above: 1.7, ahead: [0, -1], speed: [0, 0] })
			);
		}
	expect(banks).toBeGreaterThan(100);
});
