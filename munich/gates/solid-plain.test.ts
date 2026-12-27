// Nothing invisible stops anybody: a house of the map that is not drawn is no wall either, and before
// a landmark its own shape stops people, not the outline the map has of it.
import { expect, test } from 'bun:test';
import { mouldsOf } from '../engine/landmarks/bodies';
import { MODELS } from '../engine/landmarks/models';
import { bodiesOf, middleOf } from '../engine/landmarks/replaced';
import { newTouch, solidsOf } from '../engine/move/solids';
import { bodiesOfMould } from '../engine/mould';
import { modelled } from '../engine/solid/plain';
import { housesOf } from '../engine/solid/register';
import { wiesnBodies } from '../engine/wiesn/seam';
import { round } from './solid/hollow';
import { height, space, walls } from './solid/town';

const [R, TALL] = [0.3, 1.75];

/** Goes straight from one place to another at five metres a second; metres left at the end. */
function left([ax, az]: readonly number[], [bx, bz]: readonly number[]): number {
	const town = space();
	town.season('summer');
	const at = { x: ax!, y: height(ax!, az!), z: az! };
	const n = Math.ceil(Math.hypot(bx! - ax!, bz! - az!) * 12);
	for (let k = 0; k < n; k++) {
		at.x += (bx! - ax!) / n;
		at.z += (bz! - az!) / n;
		at.y = height(at.x, at.z);
		town.push(at, R, TALL);
	}
	return Math.hypot(at.x - bx!, at.z - bz!);
}

test('the open Theresienwiese and the lawn before the Propylaeen let everybody through', () => {
	// Of the houses the map has there only the hall behind the Bavaria stands: a base and a storey.
	const there = wiesnBodies(housesOf(walls.list));
	expect(there.size).toBeGreaterThan(0);
	expect(there.size).toBeLessThan(3);
	const ways = [
		[-1908, 660, -1908, 560],
		[-1908, 660, -1925, 780],
		[-2061, 740, -2061, 640],
		[-2104, 520, -2104, 660],
		[-2074, 520, -2074, 640],
		[-790, -955, -812, -958]
	];
	const stopped = ways.filter(([a, b, c, d]) => left([a!, b!], [c!, d!]) > 1);
	expect(stopped).toEqual([]);
}, 60000);

/** Metres of outline that stop somebody who sees nothing within a metre, at the landmarks that keep
 * it: today's number, which may only go down; the goal is none. Square metres of a hollow model that
 * may be reached: a niche of a door. */
const [BARE, NICHE] = [142, 3];

test('before a landmark its own shape stops people, and nobody gets into the hollow model', () => {
	const until = new Map([...modelled(walls.list).values()].map((u) => [u.name, u.loose]));
	const cuts = mouldsOf(MODELS, height).map((mould) => ({
		...mould,
		bodies: bodiesOfMould(mould, height)
	}));
	const found = cuts.flatMap((mould) => {
		const own = bodiesOf(mould.name, walls.list);
		if (!own.length) return [];
		// The wings of a town hall are a model of their own, beside its tower.
		const beside = cuts.filter(
			({ at, reach }) => Math.hypot(at[0] - mould.at[0], at[1] - mould.at[1]) < reach + mould.reach
		);
		const shell = solidsOf(beside.flatMap(({ bodies }) => bodies));
		return [{ name: mould.name, ...round(shell, own, until.get(mould.name) ?? 0) }];
	});
	const say = (key: 'inside' | 'bare') =>
		found
			.filter((f) => f[key] > 0.5)
			.sort((a, b) => b[key] - a[key])
			.map((f) => `${f.name} ${f[key].toFixed(1)} at ${f.spots.join(' ')}`);
	console.log(
		[`${until.size} of ${found.length} landmarks stand by their own shape.`]
			.concat('Metres of outline that stop somebody and are not seen:', say('bare'))
			.concat('Square metres of hollow model that can be reached:', say('inside'))
			.join('\n   ')
	);
	// The gate on the Koenigsplatz is a hall one walks through, with every column and wall drawn.
	const whole = found.filter((f) => until.get(f.name) === Infinity && f.name !== 'Propyläen');
	expect(whole.filter((f) => f.inside > NICHE).map((f) => f.name)).toEqual([]);
	expect(Math.round(found.reduce((sum, f) => sum + f.bare, 0))).toBeLessThanOrEqual(BARE);
}, 200000);

test('once a landmark is moulded its outline stops nobody who stands, but whoever flies', () => {
	const town = space();
	const [i, { name }] = [...modelled(walls.list)].find(([, { loose }]) => loose > 9)!;
	const o = walls.list.find((all) => all.i === i)!;
	const [x, z] = middleOf(o.ring);
	const y = height(x, z);
	const moulded: string[] = [];
	town.rooms.push({ floor: () => null, free: () => null, moulded });
	const flying = () => town.nearest({ x, y: y + 2, z }, 0.3, newTouch());
	const was = [town.free(x, y, z, R, TALL), flying()];
	moulded.push(name);
	expect([was, [town.free(x, y, z, R, TALL), flying()]]).toEqual([
		[false, true],
		[true, true]
	]);
	town.rooms.pop();
}, 60000);
