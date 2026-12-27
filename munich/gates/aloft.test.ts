// Whoever flies is stopped by what hangs over the street: the crowns of trees and the lines of the
// trams. The drone glances off, slips out of a crown it was started in, and is never caught.
import { expect, test } from 'bun:test';
import { Walls } from '../city/outlines';
import { lakeCrowns } from '../engine/lake/life/ways/crowns';
import { SWALLOWS } from '../engine/lake/life/ways/residents';
import { swoop } from '../engine/lake/life/ways/swoop';
import { LOOP, newHere, whereIs } from '../engine/lake/life/ways/track';
import { LEVEL, toBank } from '../engine/lake/place';
import { airFor } from '../engine/air';
import { openPassages } from '../engine/landmarks/passages';
import { newTouch } from '../engine/move/solids';
import { bringDown, type Drone, flyDrone, launch, REACH } from '../engine/move/drone';
import { Space } from '../engine/move/space';
import { newWish } from '../engine/move/wish';
import { Aloft } from '../engine/mould/aloft';
import { crownsOf, overhead } from '../engine/plants/crowns';
import { HABIT, SPECIES } from '../engine/plants/species';
import { standing } from '../engine/plants/index';
import type { Baked } from '../engine/parts';
import { DAY, sunAt } from '../engine/sun';
import { buildPlan } from '../engine/traffic/network/plan';
import { readStreets } from '../engine/traffic/network/streets';
import { allTracks } from '../engine/traffic/network/tracks';
import { layWires } from '../engine/traffic/wires';
import { yardTrees } from '../engine/yards/court/trees';
import { asset, ground, outlines } from './read';

const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
const calm = { ...air, wind: 0 };
const touch = newTouch();
const HZ = 60;

/** Lets one fly on for some seconds; the deepest it was in anything that hangs there. */
function fly(d: Drone, space: Space, hung: Aloft, wish = newWish(), seconds = 6): number {
	let deepest = 0;
	for (let i = 0; i < seconds * HZ; i++) {
		flyDrone(d, wish, 1 / HZ, space, calm, i / HZ);
		if (hung.holds(d.x, d.y, d.z, REACH, touch)) deepest = Math.max(deepest, touch.depth);
	}
	return deepest;
}
/** Hovering at a place, looking along `yaw`. */
const hover = (x: number, y: number, z: number, yaw: number, space: Space) =>
	launch(x, y, z, yaw, 0, space, false);

const lime = { x: 0, z: 0, low: 3, high: 15, wide: 4.5, outline: HABIT.lime.outline };
const street = [
	[30, 5.5, -40],
	[30, 5.4, 0],
	[30, 5.5, 40]
] as const;
const hung = new Aloft([lime], [street]);
const flat = () => new Space(() => 0, [], undefined, []);
const wooded = flat();
wooded.rooms.push(overhead(() => hung));

test('without crowns and cables a drone flies through both, with them through neither', () => {
	for (const fast of [0, 1]) {
		const wish = { ...newWish(), ahead: 1, fast };
		const free = hover(-20, 8, 0.4, Math.PI / 2, flat());
		expect(fly(free, flat(), hung, wish)).toBeGreaterThan(1.5);
		const stopped = hover(-20, 8, 0.4, Math.PI / 2, wooded);
		expect(fly(stopped, wooded, hung, wish), `fast ${fast}`).toBeLessThan(0.3);
		const line = hover(18, 5.45, 3, Math.PI / 2, wooded);
		fly(line, wooded, hung, wish, 0.2);
		expect(fly(line, wooded, hung, { ...newWish(), ahead: 1 }, 3)).toBeLessThan(0.2);
	}
});

test('one that starts in a crown slips out of it, and one called home comes down through it', () => {
	const inside = hover(1, 8, 1, 0, wooded);
	fly(inside, wooded, hung, newWish(), 8);
	expect(hung.holds(inside.x, inside.y, inside.z, REACH / 2, touch)).toBe(false);
	const home = hover(1, 22, 1, 0, wooded);
	bringDown(home, 1, 1, 1.7);
	fly(home, wooded, hung, newWish(), 15);
	expect(Math.hypot(home.x - 1, home.z - 1)).toBeLessThan(0.6);
	expect(home.y).toBeLessThan(2.4);
});

test('nobody flies through a tree or a tram wire of the city', () => {
	const height = ground();
	const names = ['props', 'streets', 'lines', 'buildings'] as const;
	const baked = Object.fromEntries(names.map((n) => [n, asset(n)])) as unknown as Baked;
	const walls = new Walls(outlines().list);
	openPassages(walls.list);
	const first = SPECIES.map((_, i) => i * 8);
	const trees = [
		...standing(baked.props.arrays, height, first),
		...yardTrees(baked.buildings.arrays, height, first)
	];
	const began = performance.now();
	const crowns = crownsOf(trees, (m) => SPECIES[m >> 3]);
	const took = performance.now() - began;
	const plan = buildPlan(baked, height, (x, z, r) => walls.blocks(x, z, r));
	const { wires } = layWires(plan, allTracks(readStreets(baked)), height, walls);
	const cables = new Aloft([], wires);
	const space = new Space(height, walls.list, baked);
	space.rooms.push(
		overhead(() => crowns),
		overhead(() => cables)
	);
	const wish = { ...newWish(), ahead: 1 };
	let [flights, deep, through] = [0, 0, 0];
	const tall = trees.filter(({ tall }) => tall > 6);
	for (let k = 0; k < 240; k++) {
		const t = tall[Math.floor((k / 240) * tall.length)]!;
		const yaw = k * 2.4;
		const far = t.wide / 2 + 5;
		const at = [t.x - Math.sin(yaw) * far, t.y + t.tall * 0.6, t.z + Math.cos(yaw) * far] as const;
		// Next to it stands another tree or a house.
		const open =
			!crowns.holds(...at, 0.6, touch) &&
			!space.nearest({ x: at[0], y: at[1], z: at[2] }, 0.6, touch);
		if (!open) continue;
		flights++;
		const depth = fly(hover(...at, yaw, space), space, crowns, wish, 3);
		if (depth > 0.3) deep++;
		through += depth;
	}
	let [crossed, aimed] = [0, 0];
	const spans = wires.filter((w) => w.length > 8);
	for (let k = 0; k < 60; k++) {
		const w = spans[Math.floor((k / 60) * spans.length)]!;
		const [a, b] = [w[4]!, w[5]!];
		const yaw = Math.atan2(b[0] - a[0], -(b[2] - a[2])) + Math.PI / 2;
		const at = [a[0] - Math.sin(yaw) * 2.5, a[1], a[2] + Math.cos(yaw) * 2.5] as const;
		// Where two lines meet it would begin in the other one.
		if (cables.holds(...at, 0.5, touch)) continue;
		aimed++;
		const d = hover(...at, yaw, space);
		if (fly(d, space, cables, wish, 2.5) > 0.15) crossed++;
	}
	console.log(
		`${trees.length} crowns in ${took.toFixed(0)} ms; ${flights} flights at a tree, ${deep} deeper than 0.3 m, mean ${(through / flights).toFixed(2)} m; ${aimed} at a wire, ${crossed} through`
	);
	expect(Math.min(flights, aimed * 3)).toBeGreaterThan(100);
	expect([deep, crossed]).toEqual([0, 0]);
}, 60000);

test('the swallows over the lake fly round its trees', () => {
	const crowns = lakeCrowns();
	const cut = (hung?: Aloft): number => {
		let seconds = 0;
		const at = newHere();
		for (const s of SWALLOWS) {
			const track = swoop(s, LEVEL, toBank, hung);
			for (let t = 0; t < LOOP; t += 0.1) {
				whereIs(track, t, at);
				if (crowns.holds(at.x, at.y, at.z, 0.15, touch)) seconds += 0.1;
			}
		}
		return seconds;
	};
	const [before, after] = [cut(), cut(crowns)];
	const said = `${SWALLOWS.length} swallows, eight minutes: ${before.toFixed(0)} s in crowns before`;
	console.log(`${said}, ${after.toFixed(1)} s now`);
	expect(before).toBeGreaterThan(20);
	expect(after).toBeLessThan(before / 50);
});
