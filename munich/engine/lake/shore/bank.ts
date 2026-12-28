// The strip where land becomes water, close up: the row of rough stones, the reeds, and the roots
// of old trees that show where the earth between them was washed and trodden away.
import { type BufferGeometry, Group } from 'three';
import type { Season } from '../../../film/types';
import { material as photographed } from '../../materials';
import type { Frame, Part } from '../../part';
import { chance } from '../../plants/species';
import { made, pause } from '../../render/queue';
import type { LakeKit } from '../parts';
import { groundAt, toBank, TREES } from '../place';
import { reed, reedMaterial, REEDS, reeding, reedSeason } from './reeds';
import { Scatter, type Spot } from './scatter';
import { taper } from './solid';
import { SHAPES, stone, stoneMaterial, strewing } from './stones';

/** Six or seven roots that run out from a trunk, dive and come up again. */
function roots(seed: number): BufferGeometry {
	const lines: [at: [number, number, number][], thick: number][] = [];
	const n = 6 + (seed % 2);
	for (let i = 0; i < n; i++) {
		const dice = (k: number) => chance(seed * 7 + i, k);
		let turn = (i / n) * 6.283 + dice(1) * 0.7;
		const long = 0.7 + dice(2) ** 2 * 1.7;
		const at: [number, number, number][] = [];
		let [x, z] = [Math.cos(turn) * 0.16, Math.sin(turn) * 0.16];
		for (let s = 0; s <= 7; s++) {
			const t = s / 7;
			const wave = 0.035 * Math.sin(t * 9 + dice(3) * 6) * (1 - t);
			// Only the back of a root shows, except right at the trunk.
			at.push([x, 0.2 * (1 - t) ** 6 - 0.012 + wave - 0.12 * t ** 1.8, z]);
			turn += (dice(s + 5) - 0.5) * 0.7;
			x += (Math.cos(turn) * long) / 7;
			z += (Math.sin(turn) * long) / 7;
		}
		lines.push([at, 0.055 + dice(4) * 0.045]);
	}
	return taper(lines);
}

const rootSpots = (): Spot[] =>
	TREES.filter(
		(t) => t.kind !== 'bush' && t.tall > 11 && toBank(t.x, t.z) < 45 && chance(t.x, t.z * 3) < 0.8
	).map(({ x, z, tall }) => ({
		...{ x, y: groundAt(x, z) - 0.02, z, turn: chance(z, x) * 6.283 },
		...{ size: 0.7 + tall / 26, tall: 0.9, shape: Math.floor(chance(x, z) * 1.99) }
	}));

export const buildBank = (_: LakeKit): Part => made(bank());

/** One kind of thing after the other. */
export function* bank(): Generator<void, Part> {
	const object = new Group();
	object.name = 'bank';
	const [rock, green] = [stoneMaterial(), reedMaterial()];
	const wood = photographed('bark', { size: 0.8, colour: 0x5d5144, bumps: 1.2 });
	const stones = (detail: number) => Array.from({ length: SHAPES }, (_, i) => stone(i + 1, detail));
	const reeds = (fine: boolean) => Array.from({ length: REEDS }, (_, i) => reed(i, fine));
	const sets: Scatter[] = [];
	const lies = yield* pause(yield* strewing());
	const [fine, plain] = [yield* pause(stones(2)), yield* pause(stones(1))];
	sets.push(
		new Scatter(lies, fine, rock, 85, {
			most: 700,
			name: 'stones',
			plain: { from: 16, shapes: plain }
		})
	);
	const grows = yield* pause(yield* reeding());
	const [near, far] = [yield* pause(reeds(true)), yield* pause(reeds(false))];
	sets.push(
		new Scatter(grows, near, green, 110, {
			most: 420,
			name: 'reeds',
			plain: { from: 20, shapes: far }
		})
	);
	const shows = yield* pause(rootSpots());
	sets.push(
		new Scatter(shows, [roots(1), roots(2)], wood, 32, { most: 40, casts: false, name: 'roots' })
	);
	object.add(...sets.map((s) => s.group));
	let now: Season | null = null;
	return {
		layer: 'trees',
		object,
		update(frame: Frame) {
			if (now !== frame.air.season) reedSeason((now = frame.air.season));
			for (const set of sets) set.update(frame);
		},
		dispose() {
			for (const set of sets) set.dispose();
			for (const m of [rock, green, wood]) m.dispose();
		}
	};
}
