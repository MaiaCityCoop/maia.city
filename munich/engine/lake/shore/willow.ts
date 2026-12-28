// The weeping willow, the tree every photograph of the lake has at its edge: a short thick trunk,
// limbs that rise and bend over, and long strands of leaves that hang almost to the water. The
// city's plants know no such tree, so it is grown here and handed to them like one of their own.
import type { DataArrayTexture } from 'three';
import type { Season } from '../../../film/types';
import { type Branch, type Skeleton, type Spray, unit } from '../../plants/grow';
import { SIDE } from '../../plants/leaves';
import { buildModel, CELLS, type Model, stored } from '../../plants/model';
import type { Pen } from '../../plants/shapes';
import { chance } from '../../plants/species';
import { type LakeTree, toBank } from '../place';

type V3 = [number, number, number];
const TALL = 13;
const HALF = SIDE / 2;

/** A line that rises, bends over and falls: from a place outwards along a turn. */
function arch(from: V3, turn: number, out: number, up: number, fall: number, n: number): V3[] {
	return Array.from({ length: n + 1 }, (_, i) => {
		const t = i / n;
		const y =
			from[1] +
			up * Math.sin(Math.min(t * 1.25, 1) * 1.5708) -
			fall * Math.max(t - 0.55, 0) ** 2 * 4.9;
		const wide = out * t ** 0.85;
		const bend = Math.sin(t * 3 + turn * 5) * 0.12 * out;
		return [
			from[0] + Math.cos(turn) * wide - Math.sin(turn) * bend * t,
			y,
			from[2] + Math.sin(turn) * wide + Math.cos(turn) * bend * t
		];
	});
}

const branchOf = (
	level: 0 | 1 | 2,
	at: V3[],
	thick: number,
	thin: number,
	phase: number
): Branch => ({
	...{ level, at, phase },
	radius: at.map((_, i) => thick + (thin - thick) * (i / (at.length - 1)) ** 0.8)
});

/** Half as thick as the trunk is at a height, in a tree of the height it is grown at. */
const foot = (y: number) => 0.4 * (1 - y * 0.07) + 0.2 * Math.exp(-y * 2.6);

/** Not in the map: in photographs every fourth tree or so at the water is a weeping willow. */
export const weeps = ({ x, z, kind, tall }: LakeTree): boolean => {
	const off = kind === 'bush' || tall < 9 ? 99 : toBank(x, z);
	return off < 7 && chance(x * 1.7, z * 1.3) < 0.3;
};

/** Half as thick as a tree of the lake is at the knee of whoever walks against it. */
export const boleOf = (tree: LakeTree): number =>
	weeps(tree) ? (foot(0.6) * Math.min(tree.tall, TALL)) / TALL : 0.06 + tree.tall * 0.012;

export function growWillow(seed: number): Skeleton {
	let n = 0;
	const dice = () => chance(seed + 40, ++n);
	const trunk: V3[] = Array.from({ length: 7 }, (_, i) => {
		const y = 4.4 * (i / 6) ** 1.3;
		return [Math.sin(y * 0.5 + seed) * 0.05 * y, y, Math.sin(y * 0.4) * 0.07 * y];
	});
	const branches: Branch[] = [
		{ level: 0, at: trunk, phase: 0, radius: trunk.map((p) => foot(p[1])) }
	];
	const sprays: Spray[] = [];
	for (let i = 0; i < 13; i++) {
		const turn = i * 2.39996 + dice() * 0.8;
		const joint = trunk[3 + (i % 4)]!;
		// Limbs that lean far out bend over low, so the crown is a heap of falls and not a box.
		const out = i < 6 ? 2.9 + dice() * 1.7 : i < 10 ? 1.7 + dice() * 1.2 : 0.4 + dice();
		const top = TALL * (1 - 0.021 * out * out) - dice() * 2.8 - 0.8;
		const limb = arch(joint, turn, out, Math.max(top - joint[1], 1.4), 0.7, 9);
		const phase = dice();
		branches.push(branchOf(1, limb, 0.17, 0.03, phase));
		for (const from of [limb.at(-1)!, limb.at(-3)!, limb.at(-5)!])
			fall({ from, phase, wide: 0.75 + dice() * 0.55, dice }, branches, sprays);
	}
	sprays.sort((a, b) => a.rank - b.rank);
	for (const [i, s] of sprays.entries()) s.rank = i / sprays.length;
	return { branches, sprays };
}

type Fall = { from: V3; phase: number; wide: number; dice: () => number };

/** What hangs from the end of one limb: strands that run out from it on all sides, bend over and
 * fall, each to a height of its own. Gaps between the falls let one look into the crown. */
function fall({ from, phase, wide, dice }: Fall, branches: Branch[], sprays: Spray[]): void {
	const STEP = 0.7;
	const away = unit([from[0], 0, from[2]]);
	const low = 0.4 + dice() ** 1.4 * from[1] * 0.42;
	for (let k = 0; k < 9; k++) {
		const turn = k * 2.39996 + dice();
		const [cx, cz] = [Math.cos(turn), Math.sin(turn)];
		const bend = wide * (0.45 + dice());
		const end = low + dice() ** 2.2 * (from[1] - low) * 0.6;
		let [r, y] = [0.1, from[1] + 0.12];
		const line: V3[] = [];
		for (let far = 0; y > end && far < 16; far += STEP) {
			// Level at first, upright after a metre or so.
			const down = 1.5708 * (1 - Math.exp(-far / bend)) - 0.25 * Math.exp(-far * 2);
			const at: V3 = [from[0] + cx * r, y, from[2] + cz * r];
			if (line.length < 4) line.push(at);
			const sway = (dice() - 0.5) * 0.22;
			const along = unit([
				cx * Math.cos(down) - cz * sway,
				-Math.sin(down),
				cz * Math.cos(down) + cx * sway
			]);
			const side = (dice() - 0.5) * 1.3;
			const face = unit([
				cx * Math.sin(down) - cz * side,
				Math.cos(down),
				cz * Math.sin(down) + cx * side
			]);
			// Every fall is a round thing of its own in the light, and so is the whole crown.
			const open = unit([
				cx * 0.8 + away[0] * 0.7,
				0.18 + 1.3 * Math.cos(down),
				cz * 0.8 + away[2] * 0.7
			]);
			const outside = Math.max(cx * away[0] + cz * away[2], 0);
			const reach = Math.min(Math.hypot(at[0], at[2]) / 4.6, 1);
			sprays.push({
				...{ at, along, face, open, phase, out: Math.min(0.55 + far * 0.05, 1) },
				light: Math.min(
					0.16 + 0.3 * reach + 0.3 * outside + 0.35 * Math.cos(down) + 0.12 * dice(),
					1
				),
				...{ size: 0.92 + dice() * 0.4, rank: dice() }
			});
			r += Math.cos(down) * STEP;
			y -= Math.sin(down) * STEP;
		}
		if (line.length > 1 && k % 3 === 0) branches.push(branchOf(2, line, 0.03, 0.01, phase));
	}
}

/** A willow as the plants want a tree, its leaves on the picture layer given. */
export function willow(seed: number, layer: number): Model {
	const model = buildModel('robinia', growWillow(seed));
	const { leaf } = model.arrays;
	for (let v = model.cards.first; v < leaf.length / 3; v++) leaf[v * 3 + 2] = layer;
	return model;
}

/** Leaves on the tree, and their colours from the shaded to the lit. Willows are green first in
 * spring and hold their leaves longest; in winter the yellow twigs hang bare. */
const YEAR: Record<Season, { leaves: number; tones: [number, number, number] }> = {
	spring: { leaves: 0.95, tones: [0x7c8f38, 0x9cad48, 0xb7c25c] },
	// Every tree at the lake is drawn greener and less red than its tones (trees.ts), this one too.
	summer: { leaves: 1, tones: [0x394c23, 0x5f6e35, 0x898e4d] },
	autumn: { leaves: 0.8, tones: [0x7d8234, 0xa89c38, 0xc7ae3e] },
	winter: { leaves: 0.02, tones: [0x7a6a32, 0x8a783a, 0x9b8744] }
};
const TWIG = 0x6f6440;

export function dressWillow(model: Model, season: Season): void {
	const { tint, leaf } = model.arrays;
	const { first, dice } = model.cards;
	const { leaves, tones } = YEAR[season];
	const [dark, middle, light] = tones.map(stored) as [V3, V3, V3];
	const twig = stored(TWIG);
	const bark = stored(0x64594b);
	for (let v = 0; v < first; v++)
		for (let i = 0; i < 3; i++) tint[v * 4 + i] = Math.round(bark[i]! * 255);
	for (let c = 0; c < dice.length / 4; c++) {
		const [luck, limb, shade, open] = dice.subarray(c * 4, c * 4 + 4) as unknown as number[];
		const green = luck! < leaves;
		const t = Math.min(Math.max(open! * 0.7 + limb! * 0.3 + shade! * 0.2 - 0.1, 0), 1) * 2;
		const cell = green ? (shade! > 0.5 ? CELLS.bloom : CELLS.grown) : CELLS.twig;
		for (let k = 0; k < 4; k++) {
			const v = first + c * 4 + k;
			for (let i = 0; i < 3; i++) {
				const lit =
					t < 1
						? dark[i]! + (middle[i]! - dark[i]!) * t
						: middle[i]! + (light[i]! - middle[i]!) * (t - 1);
				tint[v * 4 + i] = Math.round((green ? lit : twig[i]!) * 255);
			}
			tint[v * 4 + 3] = green ? 255 : 0;
			leaf[v * 3] = ((cell % 2) + (k === 1 || k === 2 ? 0.995 : 0.005)) / 2;
			leaf[v * 3 + 1] = ((cell >> 1) + (k > 1 ? 0.005 : 0.995)) / 2;
		}
	}
}

/** Strands side by side, with narrow leaves that lie along them. */
function strands(pen: Pen, seed: number, leaves: boolean): void {
	let n = 0;
	const dice = () => chance(seed, ++n);
	const tone = (t: number) => `rgb(${t * 255},${t * 255},${t * 255})`;
	for (let s = 0; s < 9; s++) {
		let x = 24 + (s + dice() * 0.8) * ((HALF - 48) / 8.8);
		let y = HALF - 2 - dice() * 40 * (s % 2);
		const top = 14 + dice() * 80;
		const bright = 0.42 + 0.4 * dice();
		let lean = (dice() - 0.5) * 0.2;
		let side = 1;
		while (y > top) {
			lean = lean * 0.9 + (dice() - 0.5) * 0.09;
			const [nx, ny] = [x + Math.sin(lean) * 8, y - 8];
			pen.strokeStyle = tone(0.5);
			pen.lineWidth = leaves ? 1.4 : 2;
			pen.beginPath();
			pen.moveTo(x, y);
			pen.lineTo(nx, ny);
			pen.stroke();
			[x, y] = [Math.min(Math.max(nx, 18), HALF - 18), ny];
			if (!leaves) continue;
			for (let k = 0; k < 2; k++) {
				side = -side;
				const turn = lean + side * (0.24 + dice() * 0.42);
				const long = 24 + dice() * 13;
				const [ex, ey] = [x + Math.sin(turn) * long, y - Math.cos(turn) * long];
				const wide = 3.2 + dice() * 1.6;
				pen.fillStyle = tone(Math.min(bright * (0.72 + 0.55 * dice()), 1));
				pen.beginPath();
				pen.moveTo(x, y);
				const [mx, my] = [(x + ex) / 2, (y + ey) / 2];
				const [ox, oy] = [Math.cos(turn) * wide, Math.sin(turn) * wide];
				pen.quadraticCurveTo(mx - ox * 1.6, my - oy * 1.6, ex, Math.max(ey, 3));
				pen.quadraticCurveTo(mx + ox * 1.6, my + oy * 1.6, x, y);
				pen.fill();
			}
		}
	}
}

/** Leaves that hold the willow's already, and in which layer. */
const added = new WeakMap<DataArrayTexture, number>();

/** Adds the willow's picture to the plants' own, as one more layer; gives its number. A lake that is
 * built again finds it there, or the leaves would grow with every lake. */
export function willowPicture(texture: DataArrayTexture): number {
	const there = added.get(texture);
	if (there !== undefined) return there;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = SIDE;
	const pen = canvas.getContext('2d', { willReadFrequently: true })!;
	pen.lineCap = 'round';
	for (const cell of Object.values(CELLS)) {
		pen.save();
		pen.translate((cell % 2) * HALF, (cell >> 1) * HALF);
		pen.beginPath();
		pen.rect(1, 1, HALF - 2, HALF - 2);
		pen.clip();
		strands(pen, 500 + cell, cell !== CELLS.twig);
		pen.restore();
	}
	const { data } = pen.getImageData(0, 0, SIDE, SIDE);
	const { image } = texture;
	const before = image.data as Uint8Array;
	const all = new Uint8Array(before.length + SIDE * SIDE * 2);
	all.set(before);
	for (let i = 0; i < SIDE * SIDE; i++) {
		const alpha = data[i * 4 + 3]!;
		all[before.length + i * 2] = alpha > 24 ? data[i * 4]! : 150;
		all[before.length + i * 2 + 1] = alpha;
	}
	const layer = image.depth;
	// Should it be on the graphics card already, that copy has no room for one more layer.
	texture.dispose();
	texture.image = { ...image, data: all, depth: layer + 1 };
	texture.needsUpdate = true;
	added.set(texture, layer);
	return layer;
}
