// A plain hall that stands in no city: pillars, windows to the south and north, a round window of
// coloured glass, a gilded ball. The frame is proved with it before anyone builds a real room.
import { type BufferGeometry, type Material, Mesh, SphereGeometry } from 'three';
import type { Room, RoomKit, V2, V3, Window } from '../contract';
import { barrel, block, joined, level, pierced, post, turned } from '../shapes';

const [HALF, LONG, WALL, TOP] = [8, 30, 8, 12.5];
const DEEP = 0.7;
const ROWS = [-6, -12, -18, -24];

const tall = (x: number, z: number, out: V2, lights: number): Window => ({
	at: [x, 3, z],
	out,
	w: 1.8,
	h: 4.4,
	head: 'round',
	tint: [0.62, 0.62, 0.56],
	lights
});
const AISLE = [-3, -9, -15, -21, -27];
const windows: Window[] = [
	...AISLE.map((z) => tall(HALF + DEEP, z, [1, 0], 2)),
	...AISLE.map((z) => tall(-HALF - DEEP, z, [-1, 0], 2)),
	{
		at: [0, 2.6, -LONG - DEEP],
		out: [0, -1],
		w: 3.4,
		h: 7,
		head: 'point',
		tint: [0.3, 0.26, 0.3],
		glass: 'stained',
		veil: 0.25,
		lights: 3
	}
];
const pillars = ROWS.flatMap((z) =>
	[-4.4, 4.4].map((x) => ({ at: [x, z] as V2, r: 0.45, top: WALL }))
);
const pews: V3[] = [-8.6, -10, -11.4, -12.8, -14.2, -15.6].flatMap((z) =>
	[-2.1, 2.1].map((x): V3 => [x, 0, z])
);
const kitMesh = (g: BufferGeometry, m: Material) => new Mesh(g, m);
const BALL: V3 = [0, 1.75, -21.5];

function shell(kit: RoomKit): void {
	const stone = kit.surface({
		colour: [1, 1, 1],
		rough: 0.32,
		coat: 0.35,
		map: kit.draw(256, 256, (u, v) => {
			const [i, j] = [Math.floor(u * 4), Math.floor(v * 4)];
			const [x, y] = [u * 4 - i, v * 4 - j];
			const seam = Math.min(x, y, 1 - x, 1 - y) < 0.02 ? 0.55 : 1;
			const tone = ((i + j) % 2 ? 0.42 : 0.16) * seam * (0.94 + 0.12 * Math.sin(i * 7 + j * 13));
			return [tone, tone * 0.94, tone * 0.86];
		}),
		mean: [0.28, 0.265, 0.24]
	});
	stone.map?.repeat.set(0.5, 0.5);
	const plaster = kit.surface({ colour: [0.74, 0.7, 0.62], rough: 0.92 });
	const ring: V2[] = [
		[-HALF, 0.1],
		[HALF, 0.1],
		[HALF, -LONG],
		[-HALF, -LONG]
	];
	kit.add(kitMesh(level(ring, 0), stone));
	const holes = (x: number) => windows.filter((w) => Math.sign(w.at[0]) === x);
	const walls = [
		pierced([HALF, -LONG], [HALF, 0], [0, WALL], holes(1), DEEP),
		pierced([-HALF, 0], [-HALF, -LONG], [0, WALL], holes(-1), DEEP),
		pierced([-HALF, -LONG], [HALF, -LONG], [0, TOP + 0.2], holes(0), DEEP),
		pierced([HALF, -0.6], [-HALF, -0.6], [0, TOP + 0.2], room.doors, 0.6),
		barrel([-HALF - 0.02, HALF + 0.02], [-LONG - 0.02, 0], WALL - 0.03, TOP - WALL + 0.03)
	];
	kit.add(kitMesh(joined(walls), plaster));
}

function* things(kit: RoomKit): Generator<void, void, void> {
	const marble = kit.surface({ colour: [0.42, 0.24, 0.18], rough: 0.4, coat: 0.6 });
	const wood = kit.surface({ colour: [0.16, 0.085, 0.045], rough: 0.5, coat: 0.2 });
	const gold = kit.surface({ colour: [1, 0.72, 0.32], rough: 0.22, metal: 1 });
	const pale = kit.surface({ colour: [0.72, 0.68, 0.6], rough: 0.85 });
	const heads = pillars.flatMap(({ at: [x, z] }) => [
		turned(
			[
				[0.7, 0],
				[0.7, 0.25],
				[0.55, 0.4],
				[0.47, 0.5]
			],
			[x, 0, z]
		),
		turned(
			[
				[0.45, 0],
				[0.5, 0.15],
				[0.8, 0.6],
				[0.8, 0.8]
			],
			[x, WALL - 0.8, z]
		),
		block([x, WALL, z], [1.7, 0.5, 1.7])
	]);
	kit.add(kitMesh(joined(pillars.map(({ at: [x, z], r }) => post([x, 0, z], r, WALL))), marble));
	kit.add(kitMesh(joined(heads), pale), { casts: true });
	yield;
	const seats = pews.flatMap(([x, , z]) => [
		block([x, 0.42, z], [3.2, 0.05, 0.42]),
		block([x, 0.42, z + 0.24], [3.2, 0.5, 0.04]),
		...[-1.58, 1.58].map((d) => block([x + d, 0, z], [0.06, 0.92, 0.5]))
	]);
	kit.add(kitMesh(joined(seats), wood), { casts: true });
	kit.add(kitMesh(block([BALL[0], 0, BALL[2]], [0.9, 0.95, 0.9]), pale), { casts: true });
	kit.add(kitMesh(new SphereGeometry(0.8, 64, 40).translate(...BALL), gold), { casts: true });
	yield;
	const wax = candles.map(({ at: [x, y, z] }) => post([x, y - 0.32, z], 0.02, 0.28, 8));
	kit.add(kitMesh(joined(wax), pale), { bakes: false });
	const flames = candles.map(({ at }) =>
		new SphereGeometry(0.013, 8, 6).scale(1, 2, 1).translate(...at)
	);
	kit.add(kitMesh(joined(flames), kit.glow('candles', [1, 0.55, 0.2], 12000)));
	const bulbs = lights.map(({ at }) => new SphereGeometry(0.09, 16, 10).translate(...at));
	kit.add(kitMesh(joined(bulbs), kit.glow('lamps', [1, 0.72, 0.42], 9000)));
}

const candles = Array.from({ length: 12 }, (_, i) => ({
	at: [
		-7.2 + (i % 6) * 0.16,
		1.2 + Math.floor(i / 6) * 0.12,
		-28.6 - Math.floor(i / 6) * 0.2
	] as V3,
	power: 1.2,
	colour: [1, 0.55, 0.2] as V3,
	group: 'candles' as const
}));
const lights = ROWS.map((z) => ({
	at: [0, 6, z + 1] as V3,
	power: 900,
	colour: [1, 0.72, 0.42] as V3,
	group: 'lamps' as const
}));

export const room: Room = {
	name: 'test',
	title: 'A plain hall',
	place: { door: [0, 0], heading: 90, rise: 0 },
	cell: 0.64,
	outline: [
		[-HALF, -0.6],
		[HALF, -0.6],
		[HALF, -LONG],
		[-HALF, -LONG]
	],
	height: TOP,
	pillars,
	blocks: [
		...pews.map(([x, , z]): V2[] => [
			[x - 1.65, z - 0.3],
			[x + 1.65, z - 0.3],
			[x + 1.65, z + 0.3],
			[x - 1.65, z + 0.3]
		]),
		[
			[-0.5, -22],
			[0.5, -22],
			[0.5, -21],
			[-0.5, -21]
		]
	],
	doors: [{ at: [0, 0, 0], out: [0, 1], w: 2.4, h: 4, head: 'round', deep: 0.6, porch: 2 }],
	windows,
	lamps: [...candles, ...lights],
	*build(kit) {
		shell(kit);
		yield;
		yield* things(kit);
	}
};
