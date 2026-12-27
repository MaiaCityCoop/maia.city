// Holds what is drawn in a tile against what stops a walker there. Drawn and not solid is a ghost,
// solid and not drawn an invisible wall. Each fault is one patch with its place and its size.
import type { Space } from '../../engine/move/space';
import { around, isPost, type Named } from '../../engine/body';
import { SIDE } from './slab';

export type Fault = {
	kind: 'ghost' | 'wall';
	x: number;
	z: number;
	/** Metres east to west and north to south, square metres, and metres over the ground. */
	wide: number;
	deep: number;
	area: number;
	high: number;
	of: string;
	/** Its points, while its part is looked for. */
	cells?: number[];
};
type Near = { body: Named; x: number; z: number; r: number };
type Asked = {
	drawn: Float32Array;
	x: number;
	z: number;
	size: number;
	space: Space;
	near: readonly Near[];
};

/** Half a slim body, and how high it is; what is drawn within this of a wall belongs to it. */
const [BODY, TALL, CLOSE] = [0.16, 1.7, 0.45];
/** Metres between two questions along a side, and the least patch that counts. */
const ASK = 0.25;
const [LEAST_GHOST, LEAST_WALL] = [0.012, 3];

/** Patches of marked cells that touch, corners included. */
function patches(marked: Uint8Array, side: number, reach: number): number[][] {
	const out: number[][] = [];
	for (let start = 0; start < marked.length; start++) {
		if (marked[start] !== 1) continue;
		const list = [start];
		marked[start] = 2;
		for (let k = 0; k < list.length; k++) {
			const [c, r] = [list[k]! % side, Math.floor(list[k]! / side)];
			for (let j = Math.max(r - reach, 0); j <= Math.min(r + reach, side - 1); j++)
				for (let i = Math.max(c - reach, 0); i <= Math.min(c + reach, side - 1); i++)
					if (marked[j * side + i] === 1) {
						marked[j * side + i] = 2;
						list.push(j * side + i);
					}
		}
		out.push(list);
	}
	return out;
}

function faultOf(kind: Fault['kind'], cells: number[], side: number, a: Asked): Fault {
	const step = a.size / side;
	let [c0, r0, c1, r1] = [Infinity, Infinity, -Infinity, -Infinity];
	for (const c of cells) {
		const [i, j] = [c % side, Math.floor(c / side)];
		[c0, r0, c1, r1] = [Math.min(c0, i), Math.min(r0, j), Math.max(c1, i), Math.max(r1, j)];
	}
	const round = (v: number) => Math.round(v * 100) / 100;
	return {
		kind,
		x: round(a.x - a.size / 2 + ((c0 + c1 + 1) / 2) * step),
		z: round(a.z - a.size / 2 + ((r0 + r1 + 1) / 2) * step),
		wide: round((c1 - c0 + 1) * step),
		deep: round((r1 - r0 + 1) * step),
		area: round(cells.length * step * step),
		high: kind === 'ghost' ? round(cells.reduce((m, c) => Math.max(m, a.drawn[c]!), 0)) : 0,
		of: ''
	};
}

function ghosts(a: Asked): Fault[] {
	const { drawn, space, size } = a;
	const step = size / SIDE;
	const marked = new Uint8Array(SIDE * SIDE);
	for (let c = 0; c < drawn.length; c++) {
		if (!drawn[c]) continue;
		const x = a.x - size / 2 + ((c % SIDE) + 0.5) * step;
		const z = a.z - size / 2 + (Math.floor(c / SIDE) + 0.5) * step;
		if (space.free(x, space.floor(x, space.height(x, z), z), z, BODY, TALL)) marked[c] = 1;
	}
	return patches(marked, SIDE, 2)
		.filter((cells) => cells.length * step * step >= LEAST_GHOST)
		.map((cells) => ({ ...faultOf('ghost', cells, SIDE, a), cells }));
}

/** The body nearest to a place, or the rule of a room. */
function whose(near: readonly Near[], x: number, z: number): string {
	let [best, who] = [0.6, 'a rule of its own (Indoors)'];
	for (const { body, ...b } of near) {
		if (Math.hypot(b.x - x, b.z - z) > b.r + best) continue;
		let d = Infinity;
		if (isPost(body)) d = Math.hypot(b.x - x, b.z - z) - b.r;
		else
			for (const ring of body.rings)
				ring.forEach(([ax, az], k) => {
					const [bx, bz] = ring[(k + 1) % ring.length]!;
					const [ex, ez] = [bx - ax, bz - az];
					const t = ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1);
					const f = Math.min(Math.max(t, 0), 1);
					d = Math.min(d, Math.hypot(x - ax - ex * f, z - az - ez * f));
				});
		if (d < best) [best, who] = [d, `${body.of}: ${body.what}`];
	}
	return who;
}

function walls(a: Asked): Fault[] {
	const { drawn, space, size } = a;
	const side = Math.round(size / ASK);
	const [fine, step] = [SIDE / side, size / SIDE];
	const at = (c: number, r: number) =>
		[a.x - size / 2 + (c + 0.5) * ASK, a.z - size / 2 + (r + 0.5) * ASK] as const;
	const shut = new Uint8Array(side * side);
	for (let r = 0; r < side; r++)
		for (let c = 0; c < side; c++) {
			const [x, z] = at(c, r);
			const y = space.floor(x, space.height(x, z), z);
			shut[r * side + c] = space.free(x, y, z, 0.03, TALL) ? 0 : 1;
		}
	const reach = Math.ceil(CLOSE / step);
	const seen = (c: number, r: number): boolean => {
		const [i, j] = [Math.floor((c + 0.5) * fine), Math.floor((r + 0.5) * fine)];
		for (let q = Math.max(j - reach, 0); q <= Math.min(j + reach, SIDE - 1); q++)
			for (let p = Math.max(i - reach, 0); p <= Math.min(i + reach, SIDE - 1); p++)
				if (drawn[q * SIDE + p]) return true;
		return false;
	};
	const marked = new Uint8Array(side * side);
	// The rim of a tile is left to its neighbour: what is drawn beyond it cannot be seen from here.
	for (let r = 2; r < side - 2; r++)
		for (let c = 2; c < side - 2; c++) {
			const k = r * side + c;
			const rim = !shut[k - 1] || !shut[k + 1] || !shut[k - side] || !shut[k + side];
			if (shut[k] && rim && !seen(c, r)) marked[k] = 1;
		}
	return patches(marked, side, 1)
		.filter((cells) => cells.length >= LEAST_WALL)
		.map((cells) => {
			const c = cells[cells.length >> 1]!;
			const [x, z] = at(c % side, Math.floor(c / side));
			return { ...faultOf('wall', cells, side, a), of: whose(a.near, x, z) };
		});
}

export const compare = (a: Asked): Fault[] => [...ghosts(a), ...walls(a)];
export { around };
