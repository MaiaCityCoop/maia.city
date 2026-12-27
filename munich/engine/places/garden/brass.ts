// The band's instruments and chairs on the tower's first floor: tubas with their bells up, horns,
// trumpets turned out over the railing. Built of tubes, gold in the sun.
import type { HeightAt } from '../../../city/height';
import { type Item, Lot } from '../../lake/seehaus/lots';
import { Mould, type V3 } from '../../lake/seehaus/mould';
import { painted } from '../../lake/seehaus/skins';
import type { Frame } from '../../part';
import { TOWER } from '../site';
import { BAND, type Player, STAGE } from './guests';

/** The mouth of a seated player, and where both hands hold on. Faces -z. */
const LIPS: V3 = [0, 1.19, -0.2];

/** A bell that opens along a way: rings of growing width through some points. */
function flare(m: Mould, path: readonly V3[], widths: readonly number[], sides: number): void {
	m.tube(path, widths, sides);
	const [a, b] = [path[path.length - 1]!, path[path.length - 2]!];
	// The inside of the bell, seen from the front.
	const back: V3 = [a[0] * 0.4 + b[0] * 0.6, a[1] * 0.4 + b[1] * 0.6, a[2] * 0.4 + b[2] * 0.6];
	const wide = widths[widths.length - 1]!;
	m.tint = [0.55, 0.5, 0.42];
	m.tube([a, back], [wide * 0.98, wide * 0.3], sides);
	m.tint = [1, 1, 1];
}

function tuba(): Mould {
	const m = new Mould();
	const bend = (y: number, r: number, from: number, to: number): V3[] =>
		Array.from({ length: 7 }, (_, i) => {
			const a = from + ((to - from) * i) / 6;
			return [Math.cos(a) * r, y + Math.sin(a) * r, -0.32];
		});
	m.tube([LIPS, [0.05, 1.12, -0.3], [0.13, 1.05, -0.32]], 0.011, 6);
	// Down one side, round under the lap and up into the bell.
	m.tube(
		[[0.13, 1.05, -0.32], ...bend(0.78, 0.13, 0, -Math.PI)],
		[0.02, 0.03, 0.045, 0.055, 0.065],
		9
	);
	flare(
		m,
		[
			[-0.13, 0.78, -0.32],
			[-0.14, 1.1, -0.32],
			[-0.16, 1.36, -0.32],
			[-0.18, 1.5, -0.32],
			[-0.19, 1.57, -0.32]
		],
		[0.065, 0.085, 0.12, 0.17, 0.225],
		14
	);
	for (const x of [-0.02, 0.03, 0.08]) m.tube([[x, 0.86, -0.4] as V3, [x, 1.06, -0.4]], 0.017, 6);
	return m;
}

function horn(): Mould {
	const m = new Mould();
	const turns: V3[] = Array.from({ length: 21 }, (_, i) => {
		const a = 1.2 + (i / 20) * Math.PI * 3;
		return [Math.cos(a) * 0.12, 1.02 + Math.sin(a) * 0.14, -0.36 - i * 0.0025];
	});
	m.tube([LIPS, [0.04, 1.17, -0.3], ...turns], [0.008, 0.009, 0.012, 0.015, 0.02], 6);
	const end = turns[20]!;
	flare(
		m,
		[end, [-0.17, 1.14, -0.42], [-0.21, 1.28, -0.45], [-0.23, 1.37, -0.47]],
		[0.025, 0.045, 0.08, 0.135],
		12
	);
	return m;
}

function trumpet(): Mould {
	const m = new Mould();
	m.tube([LIPS, [0, 1.17, -0.42]], 0.008, 6);
	m.tube([[0, 1.17, -0.42] as V3, [0, 1.09, -0.5], [0, 1.09, -0.32], [0, 1.16, -0.3]], 0.009, 6);
	flare(
		m,
		[
			[0, 1.165, -0.42],
			[0, 1.15, -0.62],
			[0, 1.14, -0.7],
			[0, 1.135, -0.74]
		],
		[0.01, 0.016, 0.034, 0.066],
		12
	);
	for (const z of [-0.36, -0.395, -0.43]) m.tube([[0, 1.05, z] as V3, [0, 1.19, z]], 0.011, 6);
	return m;
}

/** A plain wooden chair and a stand with the notes before it. */
function chair(): Mould {
	const m = new Mould();
	m.tint = [0.4, 0.26, 0.15];
	m.box([0, 0.45, 0.03], [0.42, 0.035, 0.42]);
	for (const x of [-0.18, 0.18])
		for (const z of [-0.15, 0.21]) m.box([x, 0.22, z], [0.035, 0.44, 0.035]);
	m.box([0, 0.72, 0.23], [0.4, 0.3, 0.025]);
	m.tint = [0.06, 0.06, 0.06];
	m.tube([[0, 0, -0.95] as V3, [0, 1.02, -0.95]], 0.012, 5);
	m.tint = [0.8, 0.78, 0.72];
	m.quad([-0.2, 1, -0.93], [0.2, 1, -0.93], [0.2, 1.24, -1], [-0.2, 1.24, -1]);
	m.quad([0.2, 1, -0.935], [-0.2, 1, -0.935], [-0.2, 1.24, -1.005], [0.2, 1.24, -1.005]);
	return m;
}

export class Brass {
	readonly lots: Lot[];

	constructor(height: HeightAt) {
		const floor = height(TOWER.x, TOWER.z) + STAGE;
		const item = ({ x, z, heading }: Player): Item => ({
			...{ x, y: floor, z, turn: heading, rank: 0.12 }
		});
		const gold = painted(0xd9a441, 0.24, 0.9);
		const models = { tuba, horn, trumpet };
		this.lots = [
			...(['tuba', 'horn', 'trumpet'] as const).map(
				(plays) =>
					new Lot(
						BAND.filter((p) => p.plays === plays).map(item),
						[{ shape: models[plays]().geometry(), until: 110 }],
						gold
					)
			),
			new Lot(
				BAND.map((p) => ({ ...item(p), rank: undefined })),
				[{ shape: chair().geometry(), until: 60 }],
				painted(0xffffff, 0.6)
			)
		];
	}

	update(frame: Frame, share: number): void {
		for (const lot of this.lots) lot.update(frame, share);
	}

	dispose(): void {
		for (const lot of this.lots) lot.dispose();
	}
}
