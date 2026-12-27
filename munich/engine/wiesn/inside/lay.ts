// Lays out one hall: aisles first, then the balcony with its stairs, the bandstand, bars and
// kitchens, and tables in every row that is left. Nothing in here is drawn.
import { type Tent, TENTS } from '../site';
import { doorsOf, ribsOf } from './hull';
import { hang } from './hang';
import { type Look, LOOKS } from './looks';
import {
	AISLE,
	type Area,
	type Band,
	type Box,
	COUNTER,
	type Counter,
	FLOOR,
	GALLERY,
	type Hall,
	KITCHEN,
	type Kitchen,
	LINING,
	NAVE,
	PORCH,
	RUN,
	STAIR,
	type Stair
} from './measure';
import { solidsOf } from './solids';
import { across, crossings, type Frame, MIDDLE, tablesOf } from './tables';

const frameOf = (t: Tent, look: Look): Frame => {
	const half = t.wide / 2 - LINING;
	return {
		...{ half, look, nave: (t.wide / 2) * NAVE, edge: half - look.balcony, ribs: ribsOf(t) },
		room: { x0: -half, x1: half, z0: KITCHEN - t.deep, z1: -PORCH }
	};
};

function bandOf({ room, look }: Frame): Band {
	const { at, r, y, sides } = look.band;
	const pit = r + 1.9;
	const [from, to] = [room.z1 - AISLE.front - pit, room.z0 + AISLE.back + pit - 1];
	const z = from + (to - from) * at;
	// Steps of eighteen centimetres up at the back, half inside the round of the floor.
	const run = Math.round(y / 0.18) * 0.27;
	const back = z - r + 0.35;
	return {
		...{ x: 0, z, r, y: FLOOR + y, sides, pit, over: look.band.over },
		steps: { x0: -0.6, x1: 0.6, foot: back - run, head: back, y0: FLOOR, y1: FLOOR + y }
	};
}

/** Two flights at the front, straight up onto the ends of the balconies, and two behind the wall
 * beside the kitchens, up onto the gallery over them. */
function stairsOf({ room, edge, nave }: Frame): Stair[] {
	const [front, back] = [room.z1 - 1.7, room.z0 - 0.1];
	return [-1, 1].flatMap((side) => {
		const up = { y0: FLOOR, y1: GALLERY.y };
		return [
			{
				...across(side, edge + 0.25, edge + 0.25 + STAIR.wide),
				...up,
				foot: front,
				head: front - RUN
			},
			{ ...across(side, nave + 0.6, nave + 0.6 + STAIR.wide), ...up, foot: back, head: back - RUN }
		];
	});
}

/** The balconies on both sides, and the gallery over the kitchens round its two stairwells. */
function balconiesOf(t: Tent, { half, edge, room }: Frame, stairs: readonly Stair[]): Area[] {
	const [front, back] = [stairs[0]!, stairs[3]!];
	const side = { z0: room.z0, z1: front.head };
	const strip = { z0: back.head, z1: room.z0 };
	return [
		{ x0: -half, x1: -edge, ...side },
		{ x0: edge, x1: half, ...side },
		{ x0: -half, x1: half, z0: -t.deep + 0.2, z1: back.head },
		{ x0: -half, x1: -back.x1, ...strip },
		{ x0: -back.x0, x1: back.x0, ...strip },
		{ x0: back.x1, x1: half, ...strip }
	];
}

/** Bars on both sides under the balcony, as near to the band as the ribs allow. */
function countersOf({ ribs, edge, half, look, room }: Frame, band: Band): Counter[] {
	const own = ribs.filter((z) => z < room.z1 - RUN - 2.5 && z > room.z0 + 2.5);
	const wish = own.length / 2 - look.bar / 2;
	const near = own.findIndex((z) => z < band.z) - look.bar / 2;
	const first = Math.max(Math.min(Math.round((wish + near) / 2), own.length - 1 - look.bar), 0);
	const [z1, z0] = [own[first]!, own[first + look.bar]!];
	return ([-1, 1] as const).map((side) => {
		const front = edge + 1.3;
		const taps = Array.from({ length: look.bar * 2 }, (_, i): [number, number] => [
			side * (front + COUNTER.deep / 2),
			z1 - ((i + 0.5) / (look.bar * 2)) * (z1 - z0)
		]);
		return {
			...across(side, front, front + COUNTER.deep),
			...{ z0: z0 + 0.3, z1: z1 - 0.3, y: FLOOR, face: (-side * Math.PI) / 2, taps },
			crew: { ...across(side, front + COUNTER.deep, half - 1.6), z0: z0 + 0.3, z1: z1 - 0.3 }
		};
	});
}

/** Two kitchens side by side at the far end; the chickens turn left of the middle. */
function kitchensOf(t: Tent, { nave, room }: Frame): Kitchen[] {
	const [z0, z1] = [-t.deep + 0.2, room.z0];
	return (['chicken', 'stove'] as const).map((kind, k) => {
		const [x0, x1] = k ? [0.6, nave] : [-nave, -0.6];
		const n = Math.floor((x1 - x0) / 3.2);
		const each = (x1 - x0) / n;
		const mid = (i: number) => x0 + (i + 0.5) * each;
		return {
			...{ x0, x1, z0, z1, kind },
			hatches: Array.from({ length: n }, (_, i) => ({
				...{ x0: mid(i) - 1.2, x1: mid(i) + 1.2, low: FLOOR + 1, high: FLOOR + 2.2 }
			})),
			fires: Array.from({ length: n }, (_, i) => ({
				...{ x0: mid(i) - 1.25, x1: mid(i) + 1.25, z0: z1 - 4, z1: z1 - 3.1 },
				...{ y0: FLOOR, y1: FLOOR + (k ? 0.92 : 2.1), what: 'grill' as const }
			}))
		};
	});
}

/** Boxes between the ribs under the balcony, wherever no bar and no stair is. */
function boxesOf({ ribs, edge, half, room }: Frame, counters: readonly Counter[]): Box[] {
	const out: Box[] = [];
	const [from, to] = [room.z1 - RUN - 1.7, room.z0 + 1.6];
	for (let i = 1; i < ribs.length; i++) {
		const [z1, z0] = [ribs[i - 1]!, ribs[i]!];
		if (z1 > from || z0 < to) continue;
		if (counters.some((c) => c.z0 < z1 && c.z1 > z0)) continue;
		out.push({ x0: -half, x1: -edge, z0, z1, side: -1 }, { x0: edge, x1: half, z0, z1, side: 1 });
	}
	return out;
}

function aislesOf(f: Frame, band: Band): Area[] {
	const { room, nave, edge } = f;
	const cuts = crossings(f, band);
	const long = { z0: room.z0, z1: room.z1 };
	const out: Area[] = [
		{ x0: -MIDDLE, x1: MIDDLE, ...long },
		{ x0: -f.half, x1: f.half, z0: room.z1 - AISLE.front, z1: room.z1 },
		{ x0: -edge, x1: edge, z0: room.z0, z1: room.z0 + AISLE.back }
	];
	for (const z of cuts.slice(1, -1))
		out.push({ x0: -edge, x1: edge, z0: z - AISLE.cross / 2, z1: z + AISLE.cross / 2 });
	for (const side of [-1, 1]) {
		out.push({ ...across(side, nave - 0.25 - AISLE.column, nave + 0.3), ...long });
		out.push({ ...across(side, edge - AISLE.side, edge), ...long });
	}
	return out;
}

const made = new Map<string, Hall>();
/** The hall of a tent; made once, in a few milliseconds. */
export function hallOf(tent: Tent): Hall {
	const known = made.get(tent.name);
	if (known) return known;
	const look = LOOKS[tent.name]!;
	const f = frameOf(tent, look);
	const band = bandOf(f);
	const stairs = stairsOf(f);
	const counters = countersOf(f, band);
	const boxes = boxesOf(f, counters);
	const balconies = balconiesOf(tent, f, stairs);
	const { tables, fences } = tablesOf(f, band, boxes, stairs);
	const hall: Hall = {
		...{ tent, n: TENTS.indexOf(tent), ...f, doors: doorsOf(tent), aisles: aislesOf(f, band) },
		...{ tables, fences, boxes, balconies, stairs, band, counters },
		...{ kitchens: kitchensOf(tent, f), hung: [], solids: [] }
	};
	hall.hung = hang(hall);
	hall.solids = solidsOf(hall);
	made.set(tent.name, hall);
	return hall;
}
