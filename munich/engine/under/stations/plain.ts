// A station as the map and a builder's plain finish give it: true outlines, floors, stairs and
// tracks, slabs on the floor, panels on the walls, tubes over the platforms. Whoever makes a
// station real starts from these pieces and replaces what he builds himself.
import { type Material, Mesh } from 'three';
import { within } from '../../../city/outlines';
import type { Room, RoomKit, Surface, V2, V3 } from '../../rooms/contract';
import { joined, Sheet } from '../../rooms/shapes';
import type { Ways } from '../data';
import { spot } from '../line';
import { EDGE, RISE } from '../places';
import type { Cell, Floor, Plan, Rail, Well } from '../plan';
import {
	offSteps,
	flat,
	shaft,
	sidesOf,
	type Side,
	type Turn,
	turnOf,
	upright,
	wellFrame
} from './shape';
import { furnish } from './furniture';
import { CEILING, ENAMEL, GRANITE, PANELS, STEPS, streaks } from './finish.glsl';
import { lampsOf, type Rows, type Tube, tubesOf } from './lamps';
import { openAir, openingsOf } from './opening';
import { parapets } from './parapets';
import { posters } from './posters';
import { signs } from './signs';
import { stairs } from './stairs';

/** Rails to the bed of the track, and the free height of a tunnel over the platform. */
export const BED = 0.34;
const PORTAL = { u: 3.05, s: 3.9 } as const;

export type Look = {
	/** Linear colours: the panels behind the tracks, those of passages, the band with the name. */
	wall: V3;
	way: V3;
	floor: V3;
	ceiling: V3;
	/** Panels: metres wide, and how smooth. */
	panel: number;
	rough: number;
	lamp?: V3;
	/** What a station's own builder makes of its surfaces; the plain finish stands where he says nothing. */
	skins?: Partial<Record<'floor' | 'ceiling' | 'way' | 'track', Partial<Surface>>>;
	/** Lamps flush with the ceiling in straight rows, instead of tubes over the ways people take. */
	rows?: Rows;
	/** What else stands and hangs there: shops, machines, boards. */
	more?: (kit: RoomKit, b: Built, ways: Ways) => void;
};
export const PLAIN: Look = {
	wall: [0.42, 0.43, 0.42],
	way: [0.55, 0.54, 0.5],
	floor: [0.21, 0.205, 0.195],
	ceiling: [0.7, 0.7, 0.68],
	panel: 1.2,
	rough: 0.35
};
const TUBES: V3 = [1, 0.95, 0.86];

export type Built = {
	floor: Floor;
	turn: Turn;
	/** The tracks through it with their side of the platform. */
	rails: Rail[];
	wells: { up: Well[]; down: Well[] };
	/** Lines along the platforms' edges in the room, `off` metres from the track. */
	edge(rail: Rail, side: 'left' | 'right', off: number, step?: number): V2[];
};

export function frameOf(floor: Floor, ways: Ways): Built {
	const plan = ways.plans.find((p) => p.folder === floor.folder);
	const rails = floor.halls.flatMap((k) => ways.halls.find((h) => h.place === k)!.rails);
	const all = floor.cells.flatMap((c) => c.area.ring);
	const heading = headingOf(ways, rails[0], plan);
	const rough = turnOf([0, 0], heading);
	const local = all.map(rough.at);
	const [xs, zs] = [local.map((p) => p[0]), local.map((p) => p[1])];
	const middle: V2 = [
		(Math.min(...xs) + Math.max(...xs)) / 2,
		(Math.min(...zs) + Math.max(...zs)) / 2
	];
	const turn = turnOf(rough.back(middle), heading);
	const wells = {
		up: (plan?.wells ?? []).filter((w) => w.from === floor.name),
		down: (plan?.wells ?? []).filter((w) => w.to === floor.name)
	};
	const at = spot();
	return {
		...{ floor, turn, rails, wells },
		edge({ track, from, to }, side, off, step = 2) {
			const { line } = ways.tracks.find((t) => t.name === track)!;
			const n = Math.max(1, Math.round((to - from) / step));
			return Array.from({ length: n + 1 }, (_, i) => {
				const { x, z, dx, dz } = line.read(from + ((to - from) * i) / n, at);
				const k = (side === 'right' ? off : -off) / Math.hypot(dx, dz);
				return turn.at([x - dz * k, z + dx * k]);
			});
		}
	};
}

function headingOf(ways: Ways, rail: Rail | undefined, plan?: Plan): number {
	if (!rail) return plan?.heading ?? 0;
	const { dx, dz } = ways.tracks.find((t) => t.name === rail.track)!.line.read(rail.at, spot());
	return (Math.atan2(dx, -dz) * 180) / Math.PI;
}

/**
 * The inner width of the room as a box: the contract wants one ring, a floor may have many. With
 * the stairs to the street the light goes up to the top step, or the last ones would copy a
 * lower one's.
 */
function boxOf({ floor, turn, wells }: Built): V2[] {
	const all = floor.cells.flatMap((c) => c.area.ring.map(turn.at));
	for (const w of wells.up) if (w.to === 'street') all.push(turn.at([w.high[0], w.high[2]]));
	const [xs, zs] = [all.map((p) => p[0]), all.map((p) => p[1])];
	const [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
	return [
		[a, d],
		[b, d],
		[b, c],
		[a, c]
	];
}

type Portal = { x: number; z: number; dx: number; dz: number };
/** Both ends of every track through the floor: there the walls leave a hole for the tunnel. */
function portalsOf(ways: Ways, rails: readonly Rail[]): Portal[] {
	return rails.flatMap(({ track, from, to }) => {
		const { line } = ways.tracks.find((t) => t.name === track)!;
		return [from, to].map((s): Portal => {
			const { x, z, dx, dz } = line.read(s, spot());
			const flat = Math.hypot(dx, dz);
			return { x, z, dx: dx / flat, dz: dz / flat };
		});
	});
}
const inPortal = (portals: readonly Portal[], [x, z]: readonly [number, number]) =>
	portals.some((p) => {
		const [ox, oz] = [x - p.x, z - p.z];
		return Math.abs(ox * p.dx + oz * p.dz) < 0.45 && Math.abs(oz * p.dx - ox * p.dz) < 1.96;
	});

export function wallsOf(b: Built, ways: Ways, cell: Cell): { walls: Side[]; pits: Side[] } {
	const { floor, turn, rails, wells } = b;
	const system = ways.halls.find((h) => h.place === floor.halls[0])?.system ?? 'u';
	const bed = -RISE[system] - BED;
	const others = floor.cells.filter((c) => c !== cell);
	const portals = portalsOf(ways, rails);
	const walls = sidesOf(cell, others, turn).flatMap((s): Side[] => {
		const long = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
		const m: V2 = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
		if (inPortal(portals, turn.back(m)))
			return [{ ...s, low: Math.min(PORTAL[system], s.high - 0.1) }];
		// Into the room: right of the way from a to b.
		const near: V2 = [
			m[0] - ((s.b[1] - s.a[1]) / long) * 0.15,
			m[1] + ((s.b[0] - s.a[0]) / long) * 0.15
		];
		const over = cell.pits.some((p) => within(p.ring, ...turn.back(near)));
		return [over && !s.low ? { ...s, low: bed } : s];
	});
	const pits = cell.pits.flatMap((area) =>
		sidesOf({ ...cell, area, high: 0 }, [], turn).filter((s) => {
			const long = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
			const m: V2 = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
			const far: V2 = [
				m[0] + ((s.b[1] - s.a[1]) / long) * 0.2,
				m[1] - ((s.b[0] - s.a[0]) / long) * 0.2
			];
			return within(cell.area.ring, ...turn.back(far)) && !inPortal(portals, turn.back(m));
		})
	);
	return {
		walls: walls.flatMap((s) => offSteps(s, wells.up, turn, floor.y)),
		pits: pits.map((s) => ({ ...s, low: bed, high: -0.0 }))
	};
}

const sheetOf = (sides: readonly Side[]) => {
	const sheet = new Sheet();
	for (const s of sides) upright(sheet, s.a, s.b, [s.low, s.low], [s.high, s.high], s.along);
	return sheet;
};

/** A flat stripe along a line, `y` over the floor. */
export function stripe(sheet: Sheet, line: readonly V2[], wide: number, y: number): void {
	let along = 0;
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const [nx, nz] = [(-(b[1] - a[1]) / long) * (wide / 2), ((b[0] - a[0]) / long) * (wide / 2)];
		sheet.face(
			[
				[a[0] - nx, y, a[1] - nz],
				[a[0] + nx, y, a[1] + nz],
				[b[0] + nx, y, b[1] + nz],
				[b[0] - nx, y, b[1] - nz]
			],
			[
				[0, along],
				[wide, along],
				[wide, along + long],
				[0, along + long]
			]
		);
		along += long;
	}
}

/** The tubes over the platform, and the shade each hangs in. */
function lit(kit: RoomKit, tubes: Tube[], look: Look): void {
	kit.add(
		new Mesh(tubesOf(tubes, 'shade'), kit.surface({ colour: [0.6, 0.6, 0.58], rough: 0.5 })),
		{ bakes: false }
	);
	kit.add(new Mesh(tubesOf(tubes, 'tube'), kit.glow('candles', look.lamp ?? TUBES, 5200)), {
		bakes: false
	});
}

/** Lamps flush in rows are mirrored one by one; along the trains they are one line anyway. */
const rowsOf = ({ rails }: Built, look: Look) => look.rows ?? (rails.length ? undefined : ROWS);
function paving(b: Built, look: Look): Surface {
	const stone = { colour: look.floor, rough: 0.24, ...GRANITE, ...look.skins?.floor };
	const rows = rowsOf(b, look);
	if (!rows) return stone;
	const { head, paint } = streaks(rows, Math.max(...b.floor.cells.map((c) => c.high)));
	return { ...stone, head: head + (stone.head ?? ''), paint: (stone.paint ?? '') + paint };
}

/** The rough edge of a platform and the white line behind it, `at` metres from the rails. */
function edged(kit: RoomKit, b: Built, white: Material, at: number): void {
	const [lines, edges] = [new Sheet(), new Sheet()];
	for (const rail of b.rails)
		for (const side of ['left', 'right'] as const) {
			if (!rail[side]) continue;
			stripe(edges, b.edge(rail, side, at + 0.16), 0.32, 0.003);
			stripe(lines, b.edge(rail, side, at + 0.86), 0.12, 0.003);
		}
	kit.add(new Mesh(lines.geometry(), white), { bakes: false });
	kit.add(
		new Mesh(edges.geometry(), kit.surface({ colour: [0.3, 0.295, 0.28], rough: 0.75, ...STEPS })),
		{
			bakes: false
		}
	);
}

function* build(b: Built, ways: Ways, look: Look, tubes: Tube[], own: RoomKit): Generator<void> {
	const kit = openAir(own, openingsOf(b));
	const { floor, turn, wells, rails } = b;
	const system = ways.halls.find((h) => h.place === floor.halls[0])?.system ?? 'u';
	const { skins = {} } = look;
	const stone = kit.surface(paving(b, look));
	const white = kit.surface({ colour: [0.7, 0.7, 0.66], rough: 0.7 });
	const roof = kit.surface({ colour: look.ceiling, rough: 0.6, ...CEILING, ...skins.ceiling });
	const panels = (colour: V3, own?: Partial<Surface>) =>
		kit.surface({ colour, rough: look.rough, ...PANELS(look.panel), ...own });
	const raw = kit.surface({ colour: [0.16, 0.155, 0.145], rough: 0.95 });
	const [floors, ceilings, bed] = [new Sheet(), new Sheet(), new Sheet()];
	const sides: Record<Cell['kind'] | 'track', Side[]> = { hall: [], way: [], track: [] };
	const pits: Side[] = [];
	for (const cell of floor.cells) {
		flat(floors, cell.floor, turn, 0);
		flat(ceilings, cell.ceiling, turn, cell.high, false);
		flat(bed, cell.pits, turn, -RISE[system] - BED);
		const own = wallsOf(b, ways, cell);
		// Whatever stands in the tracks' bed is the wall the trains run along.
		for (const s of own.walls) sides[s.low < -0.5 ? 'track' : cell.kind].push(s);
		pits.push(...own.pits);
	}
	kit.add(new Mesh(floors.geometry(), stone));
	kit.add(new Mesh(ceilings.geometry(), roof));
	yield;
	const lining = panels(look.way, skins.way);
	for (const kind of ['hall', 'way', 'track'] as const)
		if (sides[kind].length)
			kit.add(
				new Mesh(
					sheetOf(sides[kind]).geometry(),
					kind === 'way'
						? lining
						: panels(look.wall, kind === 'track' ? { ...ENAMEL, ...skins.track } : undefined)
				)
			);
	if (pits.length) kit.add(new Mesh(joined([sheetOf(pits).geometry(), bed.geometry()]), raw));
	yield;
	if (rails.length) edged(kit, b, white, EDGE[system]);
	if (tubes.length) lit(kit, tubes, look);
	yield;
	const tall = (w: Well) => {
		const hit = floor.cells.find((c) => within(c.area.ring, w.low[0], w.low[2]));
		return (hit ?? floor.cells[0]!).high;
	};
	const inHall = (p: V2) => {
		const at = turn.back(p);
		return floor.cells.some(
			({ area }) => within(area.ring, ...at) && !area.holes.some((h) => within(h, ...at))
		);
	};
	const shafts = wells.up.map((w) => shaft(w, turn, floor.y, tall(w), inHall));
	if (shafts.length) kit.add(new Mesh(joined(shafts), lining));
	parapets(kit, b, lining);
	const plan = ways.plans.find((p) => p.folder === floor.folder);
	if (plan) stairs(kit, wells.up, plan, turn, floor.y);
	yield;
	signs(kit, b, ways);
	look.more?.(kit, b, ways);
	if (!rails.length) return;
	furnish(kit, b, ways);
	posters(kit, b, ways);
}

/** One floor of a station as a room of engine/rooms. Its heights count from the city's zero. */
const ROWS: Rows = { across: 3.6, along: 3.0, long: 1.5 };

export function plainRoom(floor: Floor, ways: Ways, look: Look = PLAIN): Room {
	const b = frameOf(floor, ways);
	// Passages have their lamps flush in rows; along the trains the tubes run on without an end.
	const rows = rowsOf(b, look);
	const { lamps, tubes } = lampsOf(b, ways, look.lamp ?? TUBES, rows);
	const centre = b.turn.back([0, 0]);
	const high = Math.max(...floor.cells.map((c) => c.high));
	const { dx, dz } = facing(b);
	return {
		name: floor.name as Room['name'],
		title: floor.title,
		place: { door: centre, heading: (Math.atan2(dx, -dz) * 180) / Math.PI, rise: floor.y },
		outline: boxOf(b),
		height: high,
		levels: floor.cells.flatMap((c) =>
			c.pits.map((p) => ({ ring: p.ring.map(b.turn.at), y: -1.3 }))
		),
		doors: [
			{ at: [0, 0, 0], out: [0, 1], w: 0.02, h: 0.02, head: 'flat', deep: 0.1, porch: 0 },
			...skylights(b)
		],
		windows: [],
		lamps,
		cell: cellOf(boxOf(b), high),
		// Under the ground the lamps never go out.
		burns: () => 1,
		mirror: mirrorOf(b),
		build: (kit) => build(b, ways, look, tubes, kit)
	};
}

/**
 * Where stairs reach the street, an upright opening at the top step stands for the open sky: the
 * light falls down through it as through a door. It is as high as a door never is, for whoever
 * stands on the steps also sees the sky over his head.
 */
const skylights = ({ wells, turn, floor }: Built): Room['doors'] =>
	wells.up
		.filter((w) => w.to === 'street')
		.map((w) => {
			const { at, up, run, high } = wellFrame(w, turn, floor.y);
			const [x, z] = at(run + 0.05, 0);
			return {
				...{ at: [x, high, z] as V3, out: up, w: w.wide, h: 6 },
				...{ head: 'flat' as const, deep: 0.1, porch: 0 }
			};
		});

/** Points of light at most a metre apart, or as close as sixty thousand of them allow. */
function cellOf(box: V2[], high: number): number {
	const [[a, d], , [b, c]] = box as [V2, V2, V2, V2];
	return Number(Math.max(0.9, Math.cbrt(((b - a) * (d - c) * high) / 60_000)).toFixed(2));
}

const facing = ({ turn }: Built) => {
	const [a, c] = [turn.back([0, 0]), turn.back([0, -1])];
	return { dx: c[0] - a[0], dz: c[1] - a[1] };
};

/** Somebody's eye on the first platform, or in the middle of the first passage. */
function mirrorOf(b: Built): V3 {
	const rail = b.rails[0];
	if (!rail) return [first(b)[0], 1.8, first(b)[1]];
	const line = b.edge(rail, rail.left ? 'left' : 'right', 3.2);
	const [x, z] = line[line.length >> 1]!;
	return [x, 1.8, z];
}
const first = ({ floor, turn }: Built): V2 => {
	const p = floor.paths[0]?.[0] ?? floor.cells[0]!.area.ring[0]!;
	return turn.at(p);
};
