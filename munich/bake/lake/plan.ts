// The lake's ground as a picture, one point a metre: how far the bank is, how far the edge of the
// nearest way, how much crown hangs over it, and what the way is made of. The shaders of ground,
// grass and water read it, so all three agree where one ends and the next begins.
import type { Pt } from '../../city/geo';
import { smooth } from '../../engine/lake/shore/land';
import { BANK, HOLD, PLAN, STEP_UP, WAY } from '../../engine/lake/shore/plan';
import {
	BENCHES,
	BOX,
	groundAt,
	LEVEL,
	PATHS,
	toBank,
	TREES,
	YARDS
} from '../../engine/lake/place';

const byte = (v: number) => Math.min(Math.max(Math.round(v), 0), 255);

/** How hard a way is: 0 fine gravel, 0.5 trodden earth, 1 tar or stone. */
const HARD: Record<string, number> = {
	paved: 1,
	paving_stones: 1,
	gravel: 0,
	unpaved: 0,
	dirt: 0.5
};

type Ways = { near: Float32Array; hard: Float32Array };

/** Metres from the edge of the nearest way, negative on it; every stroke writes around itself. */
function waysOver(cols: number, rows: number): Ways {
	const near = new Float32Array(cols * rows).fill(99);
	const hard = new Float32Array(cols * rows);
	for (const path of PATHS) {
		const under = path.levels.some(([level]) => level! < 0);
		if (under) continue;
		for (let i = 1; i < path.line.length; i++)
			stroke(path.line[i - 1]!, path.line[i]!, path.width / 2, HARD[path.surface] ?? 0);
	}
	// In front of every bench the grass is gone, and all over the yards.
	for (const { x, z, turn } of BENCHES) {
		const [ux, uz] = [Math.sin(turn), -Math.cos(turn)];
		stroke(
			[x - uz * 0.6 + ux * 0.4, z + ux * 0.6 + uz * 0.4],
			[x + uz * 0.6 + ux * 0.4, z - ux * 0.6 + uz * 0.4],
			0.35,
			0.5
		);
	}
	for (const ring of YARDS) yard(ring);
	function yard(ring: readonly Pt[]): void {
		for (let k = 0; k < near.length; k++) {
			const [x, z] = [BOX.minX + (k % cols) + 0.5, BOX.minZ + Math.floor(k / cols) + 0.5];
			if (Math.hypot(x - ring[0]![0], z - ring[0]![1]) > 130) continue;
			const off = toRing(ring, x, z);
			if (off >= near[k]!) continue;
			near[k] = Math.max(off, -HOLD);
			hard[k] = 0;
		}
	}
	function stroke(a: Pt, b: Pt, half: number, kind: number): void {
		const reach = half + HOLD;
		const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
		const long = ux * ux + uz * uz || 1;
		const from = (v: number, low: number) => Math.max(Math.floor(v - low - reach), 0);
		const c1 = Math.min(Math.ceil(Math.max(a[0], b[0]) - BOX.minX + reach), cols - 1);
		const r1 = Math.min(Math.ceil(Math.max(a[1], b[1]) - BOX.minZ + reach), rows - 1);
		for (let r = from(Math.min(a[1], b[1]), BOX.minZ); r <= r1; r++)
			for (let c = from(Math.min(a[0], b[0]), BOX.minX); c <= c1; c++) {
				const [x, z] = [BOX.minX + c + 0.5, BOX.minZ + r + 0.5];
				const t = Math.min(Math.max(((x - a[0]) * ux + (z - a[1]) * uz) / long, 0), 1);
				const off = Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t) - half;
				const k = r * cols + c;
				if (off >= near[k]!) continue;
				near[k] = off;
				hard[k] = kind;
			}
	}
	return { near, hard };
}

/** Metres to the edge of a ring, negative inside. */
function toRing(ring: readonly Pt[], x: number, z: number): number {
	let odd = false;
	let least = 99;
	ring.forEach((a, i) => {
		const b = ring[(i + 1) % ring.length]!;
		const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
		if (a[1] > z !== b[1] > z && x < (ux * (z - a[1])) / uz + a[0]) odd = !odd;
		const t = Math.min(Math.max(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz), 0), 1);
		least = Math.min(least, Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t));
	});
	return odd ? -least : least;
}

/** Crowns over the ground, 0 open sky to 1 closed wood. */
function crowns(cols: number, rows: number): Float32Array {
	const open = new Float32Array(cols * rows).fill(1);
	for (const tree of TREES) {
		if (tree.kind === 'bush') continue;
		const reach = tree.wide * 0.62;
		const [cx, cz] = [tree.x - BOX.minX - 0.5, tree.z - BOX.minZ - 0.5];
		for (let r = Math.max(Math.ceil(cz - reach), 0); r <= Math.min(cz + reach, rows - 1); r++)
			for (let c = Math.max(Math.ceil(cx - reach), 0); c <= Math.min(cx + reach, cols - 1); c++)
				open[r * cols + c]! *= 1 - 0.75 * smooth(1, 0.35, Math.hypot(c - cx, r - cz) / reach);
	}
	return open.map((v) => 1 - v);
}

export function drawPlan(): Uint8Array {
	const { cols, rows } = PLAN;
	const { near, hard } = waysOver(cols, rows);
	const shade = crowns(cols, rows);
	const out = new Uint8Array(cols * rows * 4);
	for (let r = 0; r < rows; r++)
		for (let c = 0; c < cols; c++) {
			const k = r * cols + c;
			const bank = toBank(BOX.minX + c + 0.5, BOX.minZ + r + 0.5);
			out[k * 4] = byte(128 + bank * BANK);
			out[k * 4 + 1] = byte(128 + near[k]! * WAY);
			out[k * 4 + 2] = byte(shade[k]! * 255);
			out[k * 4 + 3] = byte(hard[k]! * 255);
		}
	return out;
}

/** The ground at every whole metre, in steps of 4 mm over the calm water, each row as the change
 * from point to point: small numbers that pack to a third. */
export function drawHeights(): Int16Array {
	const wide = PLAN.cols + 1;
	const out = new Int16Array(wide * (PLAN.rows + 1));
	for (let r = 0; r <= PLAN.rows; r++) {
		let last = 0;
		for (let c = 0; c < wide; c++) {
			const h = Math.round((groundAt(BOX.minX + c, BOX.minZ + r) - LEVEL) / STEP_UP);
			out[r * wide + c] = h - last;
			last = h;
		}
	}
	return out;
}
