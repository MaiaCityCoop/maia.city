// The kiosk at the head of the Reichenbachbrücke, where half the river buys its beer: a low cream
// pavilion under a wide flat roof, its windows full of bottles, crates beside it, tables to stand
// at. It looks to +z, its open end is at -x. No name and no brand is on anything.
import { coat, type Coat, Form } from './form';

const WALL = coat(0xddd3bb, 0.85);
const PLINTH = coat(0x6f6a62, 0.95);
const ROOF = coat(0x8f8b82, 0.8);
const EDGE = coat(0xa5352c, 0.55);
const FRAME = coat(0x3a3f42, 0.45);
const WOOD = coat(0x8d6b45, 0.8);
const INSIDE = coat(0x6a5a45, 0.9);
/** Roughness over 1.5 glows at night. */
const LIT: Coat = { ...coat(0xf4ead2, 0.5), rough: 2 };
const GOODS = [
	0x3f2410, 0x3f2410, 0x25421f, 0xc9962f, 0xa63a32, 0xd8d2c4, 0x2f5f8a, 0xd97a2c, 0x5a7d3a, 0xe3c94a
].map((c) => coat(c, 0.3));
const CRATES = [0xa8322a, 0x2c5d8f, 0xc79a2c, 0x3b6b45].map((c) => coat(c, 0.6));

/** Metres: length, depth and height of the body, and how far the roof stands out. */
const [LONG, DEEP, HIGH, OUT] = [12.6, 4.6, 2.75, 1.5];

/** One window with three shelves of bottles, tins and boxes, `w` wide, its foot at 0. */
function shop(f: Form, w: number, near: boolean, seed: number): void {
	f.box([0, 1.02, -0.3], [w, 1.42, 0.02], INSIDE, 'nud');
	f.box([0, 2.4, -0.16], [w, 0.03, 0.26], LIT, 'n');
	const rows = near ? 4 : 1;
	for (let r = 0; r < rows; r++) {
		const y = 1.04 + (r * 1.36) / rows;
		f.box([0, y - 0.02, -0.16], [w, 0.02, 0.26], near ? FRAME : GOODS[r]!, 'nd');
		if (!near) {
			for (let k = 0; k < 7; k++)
				f.box(
					[(k / 7 - 0.43) * w, y, -0.16],
					[w / 8, 1.2, 0.1],
					GOODS[(k * 3 + seed) % 10]!,
					'nud'
				);
			continue;
		}
		const n = Math.round(w / 0.085);
		for (let k = 0; k < n; k++) {
			const luck = Math.abs(Math.sin((k + r * 31 + seed * 57) * 12.9898) * 43758.5) % 1;
			const kind = GOODS[Math.floor((k / 5 + r * 3 + seed) % GOODS.length)]!;
			const tall = 0.13 + 0.12 * (Math.floor(k / 5 + r) % 3) * 0.5 + 0.02 * luck;
			f.box([(k + 0.5 - n / 2) * 0.085, y, -0.12], [0.062, tall, 0.06], kind, 'nd');
			if (r < 2)
				f.box([(k + 0.5 - n / 2) * 0.085, y + tall, -0.12], [0.025, 0.06, 0.025], kind, 'nd');
		}
	}
	for (const x of [-w / 2, w / 2]) f.box([x, 1, 0], [0.06, 1.45, 0.08], FRAME, 'd');
	f.box([0, 0.96, 0.08], [w + 0.1, 0.05, 0.36], FRAME, '');
}

/** Beer crates, one on the other, as they are carried back. */
function crates(f: Form, many: number, near: boolean): void {
	for (let k = 0; k < many; k++) {
		const how = CRATES[k % 4]!;
		const [x, y] = [(k % 3) * 0.42, Math.floor(k / 3) * 0.3];
		f.box([x, y, 0], [0.4, 0.27, 0.3], how, near ? '' : 'd');
		if (near) f.box([x, y + 0.13, 0], [0.16, 0.05, 0.305], FRAME, 'ud');
	}
}

function table(f: Form, near: boolean): void {
	const n = near ? 14 : 6;
	f.turned(
		[
			[0.24, 0],
			[0.24, 0.03],
			[0.03, 0.06],
			[0.03, 1.06],
			[0.36, 1.08],
			[0.36, 1.11],
			[0, 1.11]
		],
		FRAME,
		n
	);
	for (const [x, z, g] of [
		[0.14, 0.1, 0],
		[-0.16, -0.05, 2],
		[0.02, -0.2, 0]
	] as const)
		f.put([x, 1.11, z], 0, () =>
			f.turned(
				[
					[0.033, 0],
					[0.033, 0.14],
					[0.013, 0.2],
					[0.012, 0.25],
					[0, 0.25]
				],
				GOODS[g]!,
				near ? 7 : 3
			)
		);
}

export function kiosk(near: boolean): Form {
	const f = new Form();
	const front = DEEP / 2;
	f.box([0, -0.7, 0], [LONG + 0.12, 0.92, DEEP + 0.12], PLINTH, 'd');
	// Below and above the windows the wall is whole; behind them it stands back.
	f.box([0, 0.22, 0], [LONG, 0.76, DEEP], WALL, 'd');
	f.box([0, 0.98, -0.2], [LONG - 0.7, 1.5, DEEP - 0.42], WALL, 'ud');
	f.box([0, 2.46, 0], [LONG, HIGH - 2.46, DEEP], WALL, 'u');
	for (const x of [-LONG / 2 + 0.17, LONG / 2 - 0.17])
		for (const z of [front - 0.17, -front + 0.17])
			f.box([x, 0.98, z], [0.34, 1.48, 0.34], WALL, 'ud');
	for (let k = 0; k < 4; k++) f.put([(k - 1.5) * 2.96, 0, front], 0, () => shop(f, 2.7, near, k));
	f.put([-LONG / 2, 0, 0], -Math.PI / 2, () => shop(f, 3.6, near, 5));
	// The roof, with a red edge and tubes of light under it.
	f.box([-0.4, HIGH, 0.35], [LONG + OUT * 1.6, 0.22, DEEP + OUT * 1.5], ROOF, '');
	f.box(
		[-0.4, HIGH + 0.03, 0.35],
		[LONG + OUT * 1.6 + 0.04, 0.15, DEEP + OUT * 1.5 + 0.04],
		EDGE,
		'ud'
	);
	for (const x of [-4.2, 0, 4.2]) f.box([x, HIGH - 0.05, front + 0.7], [1.5, 0.05, 0.12], LIT, 'u');
	f.box([2.6, HIGH + 0.22, -0.8], [1.6, 0.55, 1.1], ROOF, 'd');
	f.put([LONG / 2 + 0.3, -0.05, front - 0.3], -0.5, () => crates(f, 9, near));
	f.put([-LONG / 2 + 0.6, -0.05, front + 0.35], 0.1, () => crates(f, 5, near));
	for (const [x, z] of [
		[-3.4, 2.6],
		[0.4, 3.1],
		[3.9, 2.5]
	] as const)
		f.put([x, -0.05, front + z], x, () => table(f, near));
	// A bench of planks along the front, always taken.
	f.box([1.9, 0.38, front + 0.62], [2.4, 0.05, 0.3], WOOD, '');
	for (const x of [0.9, 2.9]) f.box([x, -0.1, front + 0.62], [0.06, 0.48, 0.26], FRAME, 'ud');
	return f;
}
