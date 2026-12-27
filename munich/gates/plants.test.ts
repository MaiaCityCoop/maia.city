// Trees and plants held against the real ones: how tall and wide each kind grows, where the map puts
// them, what the seasons do to their leaves, and what a frame with them may cost.
import { describe, expect, test, setDefaultTimeout } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { PerspectiveCamera } from 'three';
import type { Pt } from '../city/geo';
import { Walls } from '../city/outlines';
import type { Season } from '../film/types';
import { growAll, standing } from '../engine/plants';
import { planted, readPlots, tuftsOf } from '../engine/plants/beds';
import { SIDE } from '../engine/plants/leaves';
import { dropped } from '../engine/plants/litter';
import { BARKS, dress, leafArea } from '../engine/plants/model';
import { sheetBytes } from '../engine/plants/pictures';
import { plants } from '../engine/plants/shade';
import { SPECIES, type Species } from '../engine/plants/species';
import { attributesOf, Stand } from '../engine/plants/stand';
import { TILES } from '../engine/plants/tiles';
import type { Frame } from '../engine/part';
import { asset, ground, outlines } from './read';

/**
 * Metres a tree of the kind reaches in a German city, from a young street tree to an old one in a
 * park: height and crown. From tree nurseries' tables, not from the code. Clipped limes are kept at
 * the height a ladder reaches.
 */
const REAL: Record<Species, { tall: [number, number]; wide: [number, number] }> = {
	lime: { tall: [6, 32], wide: [2.5, 20] },
	maple: { tall: [6, 28], wide: [2.5, 18] },
	plane: { tall: [8, 35], wide: [3, 25] },
	chestnut: { tall: [6, 28], wide: [3, 20] },
	robinia: { tall: [6, 25], wide: [2.5, 15] },
	hornbeam: { tall: [5, 25], wide: [2, 15] },
	poplar: { tall: [10, 35], wide: [1.5, 8] },
	spruce: { tall: [6, 40], wide: [2, 11] },
	birch: { tall: [6, 26], wide: [2, 12] },
	cherry: { tall: [3.5, 12], wide: [2, 11] },
	clipped: { tall: [4, 9], wide: [2, 8] },
	bush: { tall: [0.6, 5], wide: [0.6, 5.5] }
};
const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const HOFGARTEN: Pt = [335.5, -616.5];

const height = ground();
const props = asset<{ mappedTrees: number }>('props');
const { trees, at, bushes, bushAt } = props.arrays as Record<string, Uint16Array> & {
	at: Int32Array;
};
const { models, first } = growAll();
const stands = standing(props.arrays, height, first);
const list = Array.from({ length: trees!.length / 3 }, (_, i) => ({
	species: SPECIES[trees![i * 3]!]!,
	tall: trees![i * 3 + 1]! / 10,
	wide: trees![i * 3 + 2]! / 10,
	at: [at[i * 3 + 1]! / 100, at[i * 3 + 2]! / 100] as Pt
}));
const far = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Growing every tree takes a second on a calm machine and far longer on a crowded one.
setDefaultTimeout(120_000);

describe('the trees of the map', () => {
	test('there are as many as the map and its rows of trees say, of many kinds', () => {
		expect(props.meta.mappedTrees).toBeGreaterThan(10_000);
		expect(list.length).toBeGreaterThan(props.meta.mappedTrees);
		const count = Map.groupBy(list, (t) => t.species);
		for (const species of SPECIES)
			if (species !== 'bush') expect(count.get(species)?.length ?? 0).toBeGreaterThan(50);
		// Limes and maples lead in Munich's streets, but no kind is half of the town.
		for (const [, same] of count) expect(same.length / list.length).toBeLessThan(0.4);
	});

	test('every tree has a height and a crown its kind really reaches', () => {
		const odd = list.filter(({ species, tall, wide }) => {
			const real = REAL[species];
			return (
				tall < real.tall[0] || tall > real.tall[1] || wide < real.wide[0] || wide > real.wide[1]
			);
		});
		expect(odd.slice(0, 5)).toEqual([]);
		for (let i = 0; i < bushes!.length; i += 3) {
			expect(bushes![i + 1]! / 10).toBeWithin(REAL.bush.tall[0], REAL.bush.tall[1]);
			expect(bushes![i + 2]! / 10).toBeWithin(REAL.bush.wide[0], REAL.bush.wide[1]);
		}
	});

	test('no two neighbours of a kind are twins', () => {
		const sizes = new Set(list.map((t) => `${t.species}${t.tall}${t.wide}`));
		expect(sizes.size).toBeGreaterThan(8000);
	});

	test('no trunk and no shrub stands in a house', () => {
		const walls = new Walls(outlines().list);
		expect(list.filter((t) => walls.roof(...t.at) !== null).map((t) => t.at)).toEqual([]);
		const shrubs = Array.from(
			{ length: bushAt!.length / 2 },
			(_, i): Pt => [bushAt![i * 2]! / 100, bushAt![i * 2 + 1]! / 100]
		);
		expect(shrubs.filter((p) => walls.roof(...p) !== null)).toEqual([]);
	});

	test('no trunk stands on a carriageway', () => {
		const roads = carriageways();
		expect(roads.length).toBeGreaterThan(1000);
		const wrong = list.filter((t) => onRoad(roads, t.at));
		expect(wrong.slice(0, 5).map((t) => t.at)).toEqual([]);
	});

	test('the Hofgarten keeps its clipped limes, the beer garden its chestnuts', () => {
		const clipped = list.filter((t) => t.species === 'clipped');
		expect(clipped.length).toBeGreaterThan(80);
		for (const t of clipped) expect(far(t.at, HOFGARTEN)).toBeLessThan(150);
		const beer = list.filter((t) => far(t.at, [62, 250]) < 40);
		const chestnuts = beer.filter((t) => t.species === 'chestnut');
		expect(chestnuts.length / beer.length).toBeGreaterThan(0.6);
	});
});

type Road = { a: Pt; b: Pt; half: number };
/** Streets cars drive on, cut into pieces and sorted by where they are. */
function carriageways(): Road[] {
	const { meta, arrays } = asset<{ kinds: string[] }>('streets');
	const { info, points } = arrays as { info: Uint16Array; points: Int32Array };
	const out: Road[] = [];
	let from = 0;
	for (let i = 0; i < info.length; i += 5) {
		const n = info[i + 4]!;
		if (/^(trunk|primary|secondary|tertiary|residential|unclassified)$/.test(meta.kinds[info[i]!]!))
			for (let k = 1; k < n; k++) {
				const [a, b] = [k - 1, k].map(
					(j): Pt => [points[(from + j) * 2]! / 100, points[(from + j) * 2 + 1]! / 100]
				);
				out.push({ a: a!, b: b!, half: info[i + 2]! / 20 });
			}
		from += n;
	}
	return out.sort((p, q) => Math.min(p.a[0], p.b[0]) - Math.min(q.a[0], q.b[0]));
}

const cells = new Map<string, Road[]>();
function onRoad(roads: Road[], [x, z]: Pt): boolean {
	if (!cells.size)
		for (const road of roads) {
			const n = Math.ceil(far(road.a, road.b) / 8) + 1;
			const keys = Array.from({ length: n + 1 }, (_, i) =>
				[0, 1]
					.map((k) => Math.floor((road.a[k]! + ((road.b[k]! - road.a[k]!) * i) / n) / 16))
					.join()
			);
			for (const key of new Set(keys)) cells.set(key, [...(cells.get(key) ?? []), road]);
		}
	return [-1, 0, 1].some((i) =>
		[-1, 0, 1].some((j) =>
			(cells.get(`${Math.floor(x / 16) + i},${Math.floor(z / 16) + j}`) ?? []).some(
				({ a, b, half }) => {
					const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
					const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
					const s = Math.min(Math.max(t, 0), 1);
					return far([x, z], [a[0] + dx * s, a[1] + dz * s]) < half;
				}
			)
		)
	);
}

describe('the grown models', () => {
	test('each kind has a model with a trunk that reaches the ground and a crown over it', () => {
		for (const model of models) {
			const { position } = model.arrays;
			const real = REAL[model.species];
			let [low, high] = [Infinity, -Infinity];
			for (let i = 1; i < position.length; i += 3) {
				low = Math.min(low, position[i]!);
				high = Math.max(high, position[i]!);
			}
			expect(low).toBeWithin(-1.5, 0.1);
			expect(high).toBeWithin(real.tall[0], real.tall[1]);
			expect(model.radius * 2).toBeWithin(real.wide[0], real.wide[1] * 1.15);
			expect(position.every(Number.isFinite)).toBe(true);
		}
	});

	test('leaves come in spring, are most in summer, fall in autumn and are gone in winter', () => {
		for (const model of models) {
			const area = Object.fromEntries(
				SEASONS.map((season) => {
					dress(model, season);
					return [season, leafArea(model)];
				})
			) as Record<Season, number>;
			if (model.species === 'spruce') {
				expect(area.winter).toBe(area.summer);
				continue;
			}
			expect(area.winter).toBe(0);
			expect(area.autumn).toBeGreaterThan(area.summer * 0.35);
			expect(area.autumn).toBeLessThan(area.summer * 0.9);
			expect(area.spring).toBeLessThan(area.summer);
			// A crown carries several times the leaf area of the ground it covers; as pictures of
			// whole sprays it needs more than twice its own shadow to look closed.
			expect(area.summer).toBeGreaterThan(2 * Math.PI * model.radius ** 2);
		}
	});

	test('what a tree has lost lies under it, and only then', () => {
		for (const species of SPECIES) {
			expect(dropped(species, 'summer')).toBe(0);
			expect(dropped(species, 'winter')).toBe(0);
		}
		expect(dropped('lime', 'autumn')).toBeGreaterThan(0);
		expect(dropped('spruce', 'autumn')).toBe(0);
		expect(dropped('cherry', 'spring')).toBeGreaterThan(0);
	});
});

/** What the near part of the trees costs from one place: the picture and two of the sun's maps. */
function costAt(stand: Stand, eye: Pt, turn: number): { calls: number; triangles: number } {
	const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 6000);
	const y = height(...eye) + 1.7;
	camera.position.set(eye[0], y, eye[1]);
	camera.lookAt(eye[0] + Math.cos(turn), y + 0.1, eye[1] + Math.sin(turn));
	stand.update({ camera, quality: 'high', above: 1.7 } as unknown as Frame);
	let [calls, triangles] = [0, 0];
	for (const mesh of stand.group.children as unknown as {
		visible: boolean;
		castShadow: boolean;
		geometry: { instanceCount: number; drawRange: { count: number } };
		onBeforeShadow: (...a: unknown[]) => void;
		onAfterShadow: (...a: unknown[]) => void;
	}[]) {
		if (!mesh.visible) continue;
		const add = (times: number) => {
			const { instanceCount, drawRange } = mesh.geometry;
			if (!instanceCount) return;
			calls += times;
			triangles += (drawRange.count / 3) * instanceCount * times;
		};
		add(1);
		if (!mesh.castShadow) continue;
		mesh.onBeforeShadow();
		add(2);
		mesh.onAfterShadow();
	}
	return { calls, triangles };
}

describe('what a frame costs', () => {
	const stand = new Stand(stands, models, models.map(attributesOf), false);
	const PLACES: Pt[] = [
		...([
			[0, 0],
			[280, -690],
			[203, -576],
			[-394, -438],
			[-614, 327],
			[840, -960],
			[254, 926]
		] as Pt[]),
		...list.filter((_, i) => i % 700 === 0).map((t): Pt => [t.at[0] + 6, t.at[1] + 6])
	];

	test('the living trees stay under 0.55 million triangles and 45 calls at any place', () => {
		let [calls, triangles] = [0, 0];
		for (const place of PLACES)
			for (let k = 0; k < 4; k++) {
				const cost = costAt(stand, place, (k * Math.PI) / 2);
				calls = Math.max(calls, cost.calls);
				triangles = Math.max(triangles, cost.triangles);
			}
		// The rest of the 0.7 million and 60 calls is for the cards, the beds and the fallen leaves.
		expect(triangles).toBeGreaterThan(50_000);
		expect(triangles).toBeLessThan(550_000);
		expect(calls).toBeLessThan(45);
	});

	test('nothing pops: the reach of the models glides while you walk', () => {
		const from = plants.uReach.value.clone();
		for (const [x, z] of [
			[-394, -438],
			[840, -960]
		] as Pt[]) {
			costAt(stand, [x, z], 0);
			from.copy(plants.uReach.value);
			// Twenty steps of ten centimetres are two seconds on foot.
			for (let i = 1; i <= 20; i++) {
				costAt(stand, [x + i * 0.1, z], 0);
				const { x: a, y: b, z: c, w: d } = plants.uReach.value;
				expect(Math.abs(b - from.y)).toBeLessThan(0.6);
				expect(Math.abs(d - from.w)).toBeLessThan(1.2);
				expect(a).toBeLessThan(b);
				expect(b).toBeLessThan(c);
				expect(c).toBeLessThan(d);
				from.copy(plants.uReach.value);
			}
		}
	});

	test('the pictures fit into 40 MB', () => {
		const leaves = SIDE * SIDE * 2 * (SPECIES.length + BARKS.length + TILES.length) * (4 / 3);
		expect(sheetBytes(models.length) + leaves).toBeLessThan(40e6);
	});
});

describe('hedges and flower beds', () => {
	const plots = readPlots(props.arrays);
	const tufts = tuftsOf(plots, height);

	test('the Hofgarten has its flower ribbons and the town its hedges', () => {
		const ribbons = plots.filter((p) => p.kind === 'parterre');
		expect(ribbons.length).toBeGreaterThanOrEqual(16);
		for (const p of ribbons) expect(far(p.rings[0]![0]!, HOFGARTEN)).toBeLessThan(130);
		expect(plots.filter((p) => p.kind === 'hedge').length).toBeGreaterThan(300);
		for (const p of plots) if (p.kind === 'hedge') expect(p.tall).toBeWithin(0.4, 3.01);
	});

	test('a ribbon lies inside its lawn, a metre wide', () => {
		for (const plot of plots.filter((p) => p.kind === 'parterre')) {
			const [outer, inner] = planted(plot);
			outer!.forEach((p, i) => expect(far(p, inner![i]!)).toBeWithin(0.9, 2.5));
		}
	});

	test('flowers stand close, on the ground', () => {
		const flowers = tufts.filter((t) => t.kind === 1);
		expect(flowers.length).toBeGreaterThan(20_000);
		for (const t of flowers.filter((_, i) => i % 97 === 0))
			expect(Math.abs(t.y - height(t.x, t.z))).toBeLessThan(0.2);
	});
});

test('a film that replays a second sees the same leaves', () => {
	const folder = new URL('../engine/plants/', import.meta.url);
	for (const file of readdirSync(folder)) {
		const code = readFileSync(new URL(file, folder), 'utf8');
		expect(`${file} ${/Math\.random|Date\.now|performance\.now/.test(code)}`).toBe(`${file} false`);
	}
});
