// The city from above, every one of its twenty-two thousand houses by numbers: no roof, dormer or
// chimney far from its house, no hut as high as a tower, no tall blind wall in a loud colour, and
// roofs in the colours and shares an aerial photograph of the old town shows.
import { expect, test } from 'bun:test';
import { inBox, WORLD } from '../city/geo';
import { EDGE, GREEN } from '../engine/facades/beyond';
import { crown } from '../engine/facades/dormers';
import { chimneysOn, decksOn } from '../engine/facades/furniture';
import { type Baked, type House, readHouses } from '../engine/facades/houses';
import { frontsOf } from '../engine/facades/layout';
import { relief } from '../engine/facades/relief';
import { roofs } from '../engine/facades/roofs';
import { shedsOf } from '../engine/facades/roofscape';
import { Rooftop } from '../engine/facades/rooftop';
import { Soup, STUFF } from '../engine/facades/soup';
import { STYLES } from '../engine/facades/styles';
import { suburbs } from '../engine/facades/suburbs';
import { replaced } from '../engine/landmarks/replaced';
import { asset, outlines } from './read';

const { arrays } = asset('buildings');
const baked = arrays as unknown as Baked;
const houses = readHouses(arrays);
const gone = replaced(outlines().list);

/** Metres from a point to a house on the plan, 0 inside its outline. */
function beside(h: House, x: number, z: number): number {
	let best = Infinity;
	let inside = false;
	for (const { ax, az, bx, bz } of h.rings[0]!) {
		if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
		const l = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
		const t = Math.min(Math.max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l, 0), 1);
		best = Math.min(best, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z));
	}
	return inside ? 0 : best;
}

/** Whether a place lies in a house; the yard inside a ring of walls does not. */
function housesAt(): (x: number, z: number) => boolean {
	const cells = new Map<string, House[]>();
	const cell = (v: number) => Math.floor(v / 40);
	for (const h of houses) {
		if (h.bottom > 2) continue;
		const keys = new Set(h.rings[0]!.map(({ ax, az }) => `${cell(ax)},${cell(az)}`));
		// A long wall also crosses cells in which it has no corner.
		for (const { ax, az, bx, bz } of h.rings[0]!)
			for (let t = 0; t <= 1; t += 0.1)
				for (const i of [-1, 0, 1])
					for (const j of [-1, 0, 1])
						keys.add(`${cell(ax + (bx - ax) * t) + i},${cell(az + (bz - az) * t) + j}`);
		for (const key of keys) cells.set(key, [...(cells.get(key) ?? []), h]);
	}
	const crossed = (ring: House['rings'][number], x: number, z: number) =>
		ring.filter(
			({ ax, az, bx, bz }) => az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax
		).length;
	return (x, z) =>
		(cells.get(`${cell(x)},${cell(z)}`) ?? []).some(
			(h) => h.rings.reduce((n, ring) => n + crossed(ring, x, z), 0) % 2 === 1
		);
}

/** The farthest and the highest corner of a pile, seen from its house. */
function reachOf(h: House, soup: Soup): { off: number; up: number } {
	if (!soup.corners) return { off: 0, up: 0 };
	const at = soup.geometry().attributes.position!;
	let [off, up] = [0, 0];
	for (let i = 0; i < at.count; i++) {
		const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
		if (!Number.isFinite(x + y + z)) return { off: Infinity, up: Infinity };
		off = Math.max(off, beside(h, x, z));
		up = Math.max(up, y - h.base - h.top);
	}
	return { off, up };
}

test('no roof reaches farther than two metres over its house or higher than its height', () => {
	const wrong: string[] = [];
	for (const h of houses) {
		const soup = new Soup();
		roofs(soup, h, baked);
		const { off, up } = reachOf(h, soup);
		if (off > 2 || up > 0.1)
			wrong.push(`house ${h.i}: ${off.toFixed(1)} m out, ${up.toFixed(1)} up`);
	}
	// Every house of the bake, and the bake holds the whole map.
	expect(houses.length).toBeGreaterThan(20_000);
	expect(wrong).toEqual([]);
}, 60_000);

test('no dormer, chimney or panel leaves the roof it stands on', () => {
	const wrong: string[] = [];
	for (const h of houses) {
		const roof = new Rooftop(h, baked);
		if (h.core) {
			const soup = new Soup();
			crown(soup, h, roof, true);
			const { off, up } = reachOf(h, soup);
			if (off > 0.5 || up > 3.4) wrong.push(`house ${h.i}: ${off.toFixed(1)} out, ${up} up`);
			continue;
		}
		for (const t of h.cover === 'deck' ? decksOn(h, roof, 400) : chimneysOn(h, roof, 400)) {
			const up = t.at[1] + t.high - h.base - h.top;
			if (beside(h, t.at[0], t.at[2]) > 0.3 || up > 3.4) wrong.push(`house ${h.i}: ${t.matter}`);
		}
	}
	expect(wrong).toEqual([]);
}, 60_000);

/** Square metres inside a house's outer walls. */
const sizeOf = (h: House) =>
	Math.abs(h.rings[0]!.reduce((n, s) => n + s.ax * s.bz - s.bx * s.az, 0) / 2);

test('hardly a pitched roof of the old town is without a dormer or a roof window', () => {
	const [pane, dormer] = [STUFF.skylight, STYLES.indexOf('rebuilt')];
	let [all, empty] = [0, 0];
	for (const h of houses) {
		if (!h.core || h.cover === 'deck' || h.bottom > 0 || sizeOf(h) < 60) continue;
		const roof = new Rooftop(h, baked);
		if (roof.rise < 2.5 || h.style === 'solemn' || h.style === 'shed') continue;
		const soup = new Soup();
		crown(soup, h, roof, true);
		const kinds = soup.geometry().attributes.aKind!;
		let found = false;
		for (let i = 0; i < kinds.count && !found; i++)
			found = kinds.getX(i) === pane || kinds.getX(i) === dormer;
		all++;
		if (!found) empty++;
	}
	expect(all).toBeGreaterThan(2000);
	expect(empty / all).toBeLessThan(0.1);
});

test('chimneys are blocks at the ridge, no posts, and flat roofs are full of plant', () => {
	const chimneys: { long: number; high: number }[] = [];
	const over: string[] = [];
	let [things, area] = [0, 0];
	for (const h of houses) {
		if (!h.core || h.bottom > 0 || sizeOf(h) < 60) continue;
		const roof = new Rooftop(h, baked);
		if (h.cover === 'deck') {
			things += decksOn(h, roof, sizeOf(h)).length;
			area += sizeOf(h);
		} else if (roof.rise >= 2.5)
			for (const { at, half, high } of chimneysOn(h, roof, sizeOf(h))) {
				chimneys.push({ long: half[0] * 2, high });
				const up = at[1] + high - h.base - h.top;
				if (up > 2) over.push(`house ${h.i}: a chimney ${up} m over the ridge`);
			}
	}
	expect(over).toEqual([]);
	const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1]!;
	expect(middle(chimneys.map((c) => c.long))).toBeWithin(1.1, 2.5);
	expect(middle(chimneys.map((c) => c.high))).toBeLessThan(3.2);
	// Things on a thousand square metres; the photographs from St Peter's tower show a dozen.
	expect((things / area) * 1000).toBeWithin(8, 16);
});

test('about a third of the tiled roofs of the old town are dark brown or anthracite', () => {
	const tiled = houses.filter((h) => h.core && h.cover === 'tile' && !gone.has(h.i));
	const dark = tiled.filter(({ roof: [r, g, b] }) => 0.2126 * r + 0.7152 * g + 0.0722 * b < 80);
	expect(dark.length / tiled.length).toBeWithin(0.25, 0.38);
});

test('what is modelled on the walls around the eye stays on its house', () => {
	// A giant red triangle once stood in the sky over the tram stop at the first of these places.
	const eyes = [
		[676, -88],
		[-180, -35],
		[105, 45],
		[300, -300]
	] as const;
	const wrong: string[] = [];
	for (const [x, z] of eyes)
		for (const h of houses) {
			const { ax, az } = h.rings[0]![0]!;
			if (!h.core || Math.hypot(ax - x, az - z) > 90) continue;
			const soup = new Soup();
			relief(soup, h, { x, z });
			const { off, up } = reachOf(h, soup);
			if (off > 3 || up > 0.5) wrong.push(`house ${h.i} from ${x}, ${z}: ${off} m out, ${up} up`);
		}
	expect(wrong).toEqual([]);
}, 60_000);

test('a hut is as low as a hut: stair towers and turrets wear the style of their house', () => {
	const tall = houses.filter((h) => h.style === 'shed' && h.eaves - h.bottom > 8);
	expect(tall.map((h) => h.i)).toEqual([]);
});

test('a wall of more than fifteen metres without a window is plaster, stone or steel, never paint', () => {
	const loud = houses.filter((h) => {
		if (gone.has(h.i) || /glass|solemn|brick/.test(h.style)) return false;
		const fronts = frontsOf(h);
		// What a house next door hides does not count.
		const bare = h.eaves - Math.max(h.bottom, Math.min(...fronts.map((f) => f.cover)));
		if (bare < 15 || fronts.some((f) => f.grid.columns)) return false;
		const [most, least] = [Math.max(...h.wall), Math.min(...h.wall)];
		const strong = (most - least) / most;
		// Plaster in Munich's yellow reaches 0.35; the stall green was 0.5, and dark besides.
		return strong > 0.38 || (most < 150 && strong > 0.12);
	});
	expect(loud.map((h) => `${h.i} at ${h.rings[0]![0]!.ax}, ${h.rings[0]![0]!.az}`)).toEqual([]);
});

test('sheds and trees fill the yards and stand in no house', () => {
	const { yardTrees, sheds } = arrays as Record<string, ArrayLike<number>>;
	const inHouse = housesAt();
	const wrong: string[] = [];
	for (let i = 0; i < yardTrees!.length; i += 2) {
		const [x, z] = [yardTrees![i]! / 100, yardTrees![i + 1]! / 100];
		if (inHouse(x, z)) wrong.push(`a tree in a house at ${x}, ${z}`);
	}
	const boxes = shedsOf(sheds!);
	for (const { at, high } of boxes) {
		if (inHouse(at[0], at[2])) wrong.push(`a shed in a house at ${at}`);
		if (high > 3.2) wrong.push(`a shed ${high} m high at ${at}`);
	}
	expect(wrong).toEqual([]);
	expect(yardTrees!.length / 2).toBeGreaterThan(5000);
	expect(boxes.length).toBeGreaterThan(2500);
});

test('the far suburbs begin where the map ends and leave the parks free', () => {
	const bodies = suburbs();
	const wrong = bodies.filter(({ x, z }) => {
		if (inBox(x, z, WORLD) || Math.hypot(x, z) > EDGE) return true;
		return GREEN.some(([ax, az, bx, bz, wide]) => {
			const middle = Math.hypot((ax + bx) / 2 - x, (az + bz) / 2 - z);
			return Math.min(middle, Math.hypot(ax - x, az - z), Math.hypot(bx - x, bz - z)) < wide;
		});
	});
	expect(wrong).toEqual([]);
	expect(bodies.length).toBeWithin(8_000, 18_000);
});

test('the roofs of the old town are clay, sheet, copper and gravel in the shares of the photograph', () => {
	const area = { deck: 0, tile: 0, slate: 0, copper: 0 };
	const clay: number[] = [];
	for (const h of houses) {
		if (!h.core || gone.has(h.i)) continue;
		area[h.cover] += Math.abs(h.rings[0]!.reduce((n, s) => n + s.ax * s.bz - s.bx * s.az, 0) / 2);
		if (h.cover === 'tile') clay.push(h.roof[0] / h.roof[1]);
	}
	const all = area.deck + area.tile + area.slate + area.copper;
	expect(area.tile / all).toBeWithin(0.35, 0.6);
	expect(area.copper / all).toBeWithin(0.03, 0.12);
	expect(area.deck / all).toBeWithin(0.12, 0.4);
	// Red over green, 1.27 on the photograph once the blue of the air is taken off; never one red.
	clay.sort((a, b) => a - b);
	expect(clay[clay.length >> 1]!).toBeWithin(1.2, 1.45);
	expect(
		clay.at(Math.floor(clay.length * 0.9))! - clay[Math.floor(clay.length * 0.1)]!
	).toBeGreaterThan(0.08);
});
