// How stones are laid: courses of stones of uneven length, each a crooked four-sided thing with
// worn corners. A texel learns which stone it belongs to and how far inside its edge it lies.
import { clamp, dice, type Field, lean, type Loom, wrap } from './field';

export type Laid = {
	/** The number of the stone a texel belongs to; the joint round a stone counts to it. */
	id: Int32Array;
	/** Metres inside the edge of the stone, below 0 in the joint. */
	edge: Field;
	/** Where on the stone: -1 to 1 across and down. */
	u: Field;
	v: Field;
	count: number;
};
export type Lay = {
	/** How many courses one repeat holds, and the shortest and the longest stone in metres. */
	courses: number;
	long: readonly number[];
	/** Metres of joint that lie and that stand. */
	joint: readonly number[];
	/** Metres by which corners are worn round, stray from their place, and edges are chipped. */
	round: number;
	crooked: number;
	ragged: number;
};

type Stone = { left: number; right: number; top: number; low: number; id: number };

/** The standing joints of one course as metres from the left: long and short stones by turns, and
 * of a few throws the one whose joints meet those of the course below least. */
function course(loom: Loom, lay: Lay, row: number, seed: number, last: number[]): number[] {
	const [short, long] = lay.long as [number, number];
	if (short === long) {
		// Equal stones are laid half over half, the same in every repeat.
		const count = Math.round(loom.metres / long);
		return Array.from(
			{ length: count },
			(_, n) => ((n + (row % 2 ? 0 : 0.5)) / count) * loom.metres
		);
	}
	let [best, worst] = [[0], 1e9];
	for (let turn = 0; turn < 6; turn++) {
		const cuts: number[] = [];
		// Every other course takes more long stones, as masons bind a wall.
		const often = row % 2 ? 0.22 : 0.7;
		let at = 0;
		for (let i = 0; at < loom.metres - short * 0.6; i++) {
			cuts.push(at);
			const t = dice(i, row * 31 + turn, seed) < often ? 0 : 1;
			at += short + (long - short) * clamp(t + lean(i, row * 31 + turn, seed + 1) * 0.3);
		}
		const by = loom.metres / at;
		const start = dice(row, turn, seed + 2) * loom.metres;
		const laid = cuts.map((c) => wrap(c * by + start, loom.metres)).sort((a, b) => a - b);
		const near = (x: number) =>
			Math.min(
				1e9,
				...last.map((l) => Math.abs(wrap(l - x + loom.metres / 2, loom.metres) - loom.metres / 2))
			);
		const bad = laid.reduce((sum, x) => sum + Math.max(0, short * 0.35 - near(x)) ** 2, 0);
		if (bad < worst) [best, worst] = [laid, bad];
	}
	return best;
}

/** Four lines round a stone, each as a direction inwards and a distance: seen from its middle. */
function sides(s: Stone, lay: Lay, seed: number): number[] {
	const [w, h] = [(s.right - s.left - lay.joint[1]!) / 2, (s.low - s.top - lay.joint[0]!) / 2];
	const stray = (n: number) => lean(s.id, n, seed) * lay.crooked;
	const corner = [-1, 1, 1, -1].map((x, i) => [
		x * w + stray(i),
		[-1, -1, 1, 1][i]! * h + stray(i + 4)
	]);
	return corner.flatMap(([ax, ay], i) => {
		const [bx, by] = corner[(i + 1) % 4]!;
		const [dx, dy] = [bx! - ax!, by! - ay!];
		const long = Math.hypot(dx, dy) || 1;
		const [nx, ny] = [-dy / long, dx / long];
		return [nx, ny, -(ax! * nx + ay! * ny)];
	});
}

/** The distance to four lines at once. Each corner is worn round by its own measure. */
function inside(line: Float32Array, id: number, x: number, y: number, round: number): number {
	const at = id * 12;
	const top = line[at]! * x + line[at + 1]! * y + line[at + 2]!;
	const right = line[at + 3]! * x + line[at + 4]! * y + line[at + 5]!;
	const low = line[at + 6]! * x + line[at + 7]! * y + line[at + 8]!;
	const left = line[at + 9]! * x + line[at + 10]! * y + line[at + 11]!;
	const [across, down] = [Math.min(left, right), Math.min(top, low)];
	const least = Math.min(across, down);
	const worn = round * (0.3 + 1.5 * dice(id, left < right ? 1 : 2, top < low ? 1 : 2));
	const meet = Math.abs(across - down) / worn;
	return meet > 6 ? least : least - worn * Math.log(1 + Math.exp(-meet));
}

/** Small strays that make straight edges uneven: slow ones bend whole courses, middling ones the
 * sides of a stone, and quick ones chip its edges, here more and there less. */
function strays(loom: Loom, lay: Lay, size: number): [Field, Field] {
	const chipped = loom.noise(size * 1.5, { octaves: 2 });
	const one = (long: number) => {
		const course = loom.noise(size * 5, { octaves: 2, long });
		const slow = loom.noise(size * 0.55, { octaves: 2 });
		const quick = loom.noise(size * 0.22, { octaves: 3, gain: 0.5 });
		return slow.map((s, i) => {
			const chips = quick[i]! * clamp(0.6 + chipped[i]! * 1.2, 0.1, 1.6);
			return course[i]! * lay.crooked * 1.2 + (s * 0.8 + chips * 0.8) * lay.ragged;
		});
	};
	return [one(1), one(0.5)];
}

export function laid(loom: Loom, lay: Lay): Laid {
	const { side, metres, texel } = loom;
	const seed = loom.next();
	const high = metres / lay.courses;
	const tops = Array.from(
		{ length: lay.courses },
		(_, r) => r * high + (r ? lean(r, 3, seed) * Math.min(lay.crooked, high * 0.1) : 0)
	);
	const rows: Stone[][] = [];
	let [count, last] = [0, [] as number[]];
	for (let r = 0; r < lay.courses; r++) {
		last = course(loom, lay, r, seed, last);
		const [top, low] = [tops[r]!, tops[r + 1] ?? metres];
		rows.push(
			last.map((left, i) => {
				const right = last[i + 1] ?? last[0]! + metres;
				return { left, right, top, low, id: count++ };
			})
		);
	}
	const lines = Float32Array.from(rows.flat().flatMap((s) => sides(s, lay, seed)));
	const [sx, sy] = strays(loom, lay, high);
	const out: Laid = {
		id: new Int32Array(side * side),
		edge: new Float32Array(side * side),
		u: new Float32Array(side * side),
		v: new Float32Array(side * side),
		count
	};
	for (let y = 0, i = 0; y < side; y++)
		for (let x = 0; x < side; x++, i++) {
			const px = wrap((x + 0.5) * texel + sx[i]!, metres);
			const py = wrap((y + 0.5) * texel + sy[i]!, metres);
			let r = Math.min(lay.courses - 1, Math.floor(py / high) + 1);
			while (tops[r]! > py) r--;
			const row = rows[r]!;
			let s = row.at(-1)!;
			for (const stone of row) if (stone.left <= px) s = stone;
			if (px < row[0]!.left) s = row.at(-1)!;
			const across = px < s.left ? px + metres : px;
			const dx = across - (s.left + s.right) / 2;
			const dy = py - (s.top + s.low) / 2;
			out.id[i] = s.id;
			out.edge[i] = inside(lines, s.id, dx, dy, lay.round);
			out.u[i] = (dx * 2) / (s.right - s.left);
			out.v[i] = (dy * 2) / (s.low - s.top);
		}
	return out;
}

/** Small setts in arcs: every row is the same arc, moved down by one stone. Towards the feet of
 * the arc the rows lie closer, and pavers take smaller stones there. Where two arcs meet, their rows
 * reach over the line by turns, like the teeth of a zip. */
export function fanned(loom: Loom, lay: Lay, arcs: number, steep: number): Laid {
	const { side, metres, texel } = loom;
	const seed = loom.next();
	const wide = metres / arcs;
	const radius = wide / 2 / Math.sin(steep);
	const high = metres / lay.courses;
	const per = Math.max(3, Math.round((4 * steep * radius) / (lay.long[0]! + lay.long[1]!)));
	const [sx, sy] = strays(loom, lay, high);
	const out: Laid = {
		id: new Int32Array(side * side),
		edge: new Float32Array(side * side),
		u: new Float32Array(side * side),
		v: new Float32Array(side * side),
		count: lay.courses * arcs * (per + 1)
	};
	const stone = (2 * steep * radius) / per;
	const lines = new Float32Array(out.count * 12);
	for (let id = 0; id < out.count; id++) {
		const angle = ((((id % (per + 1)) + 0.5) / (per + 1)) * 2 - 1) * steep;
		const box = { left: 0, right: stone, top: 0, low: high * Math.cos(angle), id };
		lines.set(sides(box, lay, seed), id * 12);
	}
	/** Lays the stone of one arc at a texel, if a row of it reaches there and lies there better. */
	const put = (i: number, arc: number, off: number, y: number) => {
		const drop = radius - Math.sqrt(radius * radius - off * off);
		const down = wrap(y - drop, metres) / high;
		const row = Math.min(lay.courses - 1, Math.floor(down));
		const long = (row + arc) % 2;
		// A long row has one stone more, so that the joints of two rows never meet.
		const count = per + long;
		const reach = long ? 0.25 : -0.25;
		const place = (Math.asin(off / radius) / (2 * steep) + 0.5) * per + reach;
		const even = (place / (per + 2 * reach)) * count;
		const k = Math.floor(even);
		if (k < 0 || k >= count) return;
		const line = row * arcs + wrap(arc, arcs);
		// No two stones of a row are equally long, but the row ends where it has to.
		const stray = (n: number) => (n === 0 || n === count ? 0 : lean(line, n, seed) * 0.3);
		const [from, to] = [k + stray(k), k + 1 + stray(k + 1)];
		const col = even < from ? k - 1 : even >= to ? k + 1 : k;
		const [left, right] = [col + stray(col), col + 1 + stray(col + 1)];
		const id = line * (per + 1) + col;
		const flat = Math.sqrt(1 - (off / radius) ** 2);
		const dx = ((even - left) / (right - left) - 0.5) * stone;
		const dy = (down - row - 0.5) * high * flat;
		const edge = inside(lines, id, dx, dy, lay.round);
		if (edge <= out.edge[i]!) return;
		out.id[i] = id;
		out.edge[i] = edge;
		out.u[i] = (dx * 2) / stone;
		out.v[i] = (dy * 2) / (high * flat);
	};
	out.edge.fill(-high / 4);
	for (let y = 0, i = 0; y < side; y++)
		for (let x = 0; x < side; x++, i++) {
			const [px, py] = [wrap((x + 0.5) * texel + sx[i]!, metres), (y + 0.5) * texel + sy[i]!];
			const arc = Math.min(arcs - 1, Math.floor(px / wide));
			const off = px - (arc + 0.5) * wide;
			put(i, arc, off, py);
			// Close to its foot the next arc may reach over.
			if (wide / 2 - Math.abs(off) < stone) {
				const next = Math.sign(off);
				put(i, arc + next, off - next * wide, py);
			}
		}
	return out;
}
