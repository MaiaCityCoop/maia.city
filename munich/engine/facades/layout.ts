// Where the windows go. Stretches of wall that run on straight are one front, and a front gets a
// whole number of windows with wall left at both ends, so none is ever cut by a corner. The shader
// draws exactly these numbers.
import { footOf, liftOf, type Piece, whole } from './foot';
import { pick, type Facing, type House, type Stretch } from './houses';
import { type Rhythm, rhythmOf } from './rhythm';
import { LOOKS, type Look } from './styles';

export type Front = {
	stretches: Stretch[];
	length: number;
	facing: Facing;
	/** What a lower neighbour hides, from the ground up; no window below or, on a fire wall, above. */
	cover: number;
	grid: Grid;
	/** Its ground floor, piece by piece as the pavement rises and gateways open it. */
	foot: Piece[];
};

/** Metres. Heights count from the floor the house stands on. */
export type Grid = {
	margin: number;
	bay: number;
	columns: number;
	ground: number;
	storey: number;
	/** Storeys above the ground floor. */
	storeys: number;
	window: [halfWidth: number, halfHeight: number];
	sill: number;
	depth: number;
	/** The lowest storey with windows; 0 is the ground floor. */
	first: number;
	shops: boolean;
	/** What sets its rows and columns apart from the neighbours'. */
	rhythm: Rhythm;
};

/** Wall over the last window, where the cornice sits. */
export const CROWN = 0.5;
const STRAIGHT = Math.cos((7 * Math.PI) / 180);

const goesOn = (a: Stretch, b: Stretch) =>
	a.facing !== 'joined' &&
	b.facing !== 'joined' &&
	((a.bx - a.ax) * (b.bx - b.ax) + (a.bz - a.az) * (b.bz - b.az)) / (a.length * b.length) >
		STRAIGHT;

function chains(ring: Stretch[]): Stretch[][] {
	const n = ring.length;
	let start = ring.findIndex((s, i) => !goesOn(ring[(i + n - 1) % n]!, s));
	if (start < 0) start = 0;
	const out: Stretch[][] = [];
	for (let k = 0; k < n; k++) {
		const s = ring[(start + k) % n]!;
		const last = out.at(-1);
		if (k && last && goesOn(last.at(-1)!, s)) last.push(s);
		else out.push([s]);
	}
	return out;
}

/** The rooms' heights: as the style has them, stretched so that whole storeys fill the wall. */
function storeysOf(height: number, look: Look): Pick<Grid, 'ground' | 'storey' | 'storeys'> {
	const free = height - CROWN;
	// As many storeys as fit when each may be an eighth lower than its builder would like.
	const storeys = Math.max(Math.floor((free / 0.88 - look.ground) / look.storey), 0);
	const k = free / (look.ground + storeys * look.storey);
	return { ground: look.ground * k, storey: look.storey * k, storeys };
}

/** A house's own look: no two builders used the same measure. */
function lookOf(h: House): Look {
	const look = LOOKS[h.style];
	const wide = 0.88 + pick(h.seed, 1) * 0.26;
	const high = (h.style === 'rich' ? 0.93 : 0.96) + pick(h.seed, 2) * 0.11;
	return {
		...look,
		bay: look.bay * wide * (0.97 + pick(h.seed, 3) * 0.2),
		window: [look.window[0] * wide, look.window[1] * high],
		storey: look.storey * high
	};
}

/** `lift` is how much of the wall's height a slope before it takes; the ground floor covers it. */
export function gridOf(h: House, length: number, facing: Facing, cover: number, lift = 0): Grid {
	const look = lookOf(h);
	const level = storeysOf(h.eaves - h.bottom - lift, look);
	const rooms = { ...level, ground: level.ground + lift };
	const free = length - 2 * look.end;
	const need = look.window[0] + 0.35;
	let columns = free < need ? 0 : Math.max(Math.round(free / look.bay), 1);
	while (columns > 1 && free / columns < need) columns--;
	// Windows keep their distance: what is left over goes to the ends of the wall.
	const bay = columns ? Math.min(free / columns, look.bay * 1.3) : look.bay;
	const high = Math.min(look.window[1], rooms.storey - look.sill - 0.35);
	// Over a lower neighbour's roof a wall is a fire wall, but one may look out over a mere shed.
	const over =
		cover < 0.5 ? 0 : cover < 5.5 ? Math.ceil((cover + 0.6 - rooms.ground) / rooms.storey) + 1 : 99;
	// Most huts in the old town are market stalls, whatever they stand next to.
	const sells = facing === 'shops' || (facing === 'street' && h.core && h.style === 'shed');
	const blind = facing === 'joined' && (cover > 5.5 || pick(h.seed, 4) < 0.4);
	const n = blind || high < 0.5 || over > rooms.storeys ? 0 : columns;
	return {
		margin: (length - columns * bay) / 2,
		bay,
		columns: n,
		...rooms,
		rhythm: rhythmOf(h.style, h.seed, n, rooms.storeys, rooms.storey),
		window: [look.window[0] / 2, Math.max(high, 0.5) / 2],
		sill: look.sill,
		depth: look.depth,
		first: Math.max(over, 0),
		shops: sells && level.ground > 2.9 && h.style !== 'solemn' && h.bottom < 1
	};
}

export function frontsOf(h: House): Front[] {
	let n = 0;
	return h.rings.flatMap((ring) =>
		chains(ring).map((stretches): Front => {
			const length = stretches.reduce((n, s) => n + s.length, 0);
			const best = stretches.reduce((a, b) => (b.length > a.length ? b : a));
			const facing = stretches.some((s) => s.facing === 'shops') ? 'shops' : best.facing;
			const { cover } = best;
			// A tile's houses bring their ground floors along (stream/houses/data.ts).
			const own = h.feet?.(n++);
			const lift = own?.lift ?? (facing === 'joined' ? 0 : liftOf(h, stretches, length));
			const grid = gridOf(h, length, facing, cover, lift);
			const front = { stretches, length, facing, cover, grid };
			return { ...front, foot: own ? (own.foot(front) ?? [whole(front)]) : footOf(h, front) };
		})
	);
}
