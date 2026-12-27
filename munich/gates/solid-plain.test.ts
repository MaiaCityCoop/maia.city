// Nothing invisible stops anybody: a house of the map that is not drawn is no wall either.
import { expect, test } from 'bun:test';
import { housesOf } from '../engine/solid/register';
import { wiesnBodies } from '../engine/wiesn/seam';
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
