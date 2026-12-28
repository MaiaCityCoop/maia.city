// Draws the pictures of leaves and bark. Each species has one picture of four quarters: grown
// leaves, young ones, a bare twig, and blossom (or a second spray of leaves). They hold a tone and
// a mask only; the colour comes from the season, so one picture serves the whole year.
import {
	DataArrayTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGFormat,
	UnsignedByteType
} from 'three';
import { BARKS, CELLS } from './model';
import { drawCompound, drawFlower, drawLeaf, type Pen, SHEET, type Sheet } from './shapes';
import { chance, SPECIES, type Species } from './species';
import { drawTile, TILES } from './tiles';

export const SIDE = 512;
const HALF = SIDE / 2;

type Twig = { x: number; y: number; turn: number };
const dicer = (seed: number) => {
	let n = 0;
	return () => chance(seed, ++n);
};

/** A twig that forks from the foot of the quarter upwards; gives the places leaves grow from. Side
 * shoots leave it one at a time, now left and now right, as far apart as chance will have it. */
function twigs(pen: Pen, dice: () => number, tone: number, fine: number, bare = false): Twig[] {
	const seats: Twig[] = [];
	const branch = (
		x: number,
		y: number,
		turn: number,
		long: number,
		wide: number,
		depth: number
	) => {
		const steps = bare ? 10 : 7;
		const thin = bare ? 0.9 : 1.5;
		let hand = dice() < 0.5 ? 1 : -1;
		const bow = bare ? (dice() - 0.5) * 0.14 : 0;
		let [px, py, a] = [x, y, turn];
		for (let i = 1; i <= steps; i++) {
			a += (dice() - 0.5) * (bare ? 0.4 : 0.24) - Math.sin(a) * 0.03 + bow;
			const [qx, qy] = [px + (Math.sin(a) * long) / steps, py - (Math.cos(a) * long) / steps];
			const t = tone * (0.8 + dice() * 0.3);
			pen.strokeStyle = `rgb(${t * 255},${t * 255},${t * 255})`;
			pen.lineWidth = Math.max(wide * (1 - (0.75 * i) / steps), thin);
			pen.beginPath();
			pen.moveTo(px, py);
			pen.lineTo(qx, qy);
			pen.stroke();
			[px, py] = [qx, qy];
			hand = dice() < 0.8 ? -hand : hand;
			if (bare && depth > 0 && i < steps && dice() < 0.86)
				branch(
					px,
					py,
					a + hand * (0.45 + 0.75 * dice()),
					long * (0.66 - 0.044 * i) * (0.5 + 0.8 * dice()),
					wide * 0.55,
					depth - 1
				);
			if (!bare && depth > 0 && i < steps)
				for (const side of i < 3 ? [-1, 1] : [i % 2 ? 1 : -1])
					branch(
						px,
						py,
						a + side * (1.05 - 0.07 * i + (dice() - 0.5) * 0.4),
						long * (0.6 - 0.05 * i),
						wide * 0.55,
						depth - 1
					);
			seats.push({ x: px, y: py, turn: a });
		}
	};
	branch(HALF / 2, HALF - 3, (dice() - 0.5) * 0.2, HALF * 0.86, 4.2 * fine, 2);
	return seats;
}

/** Keeps a leaf inside its quarter, or its cut edge would show. */
const inside = (v: number, margin: number) => Math.min(Math.max(v, margin), HALF - margin);

function spray(pen: Pen, sheet: Sheet, seed: number, young: boolean): void {
	const dice = dicer(seed);
	const all = twigs(pen, dice, 0.45, 0.8);
	// Leaves sit in bunches with air between them; an even fill looks like a cabbage leaf.
	const bunches = Array.from(
		{ length: young ? 13 : 19 },
		() => all[Math.floor(dice() * all.length)]!
	);
	const seats = all.filter((s) => bunches.some((b) => Math.hypot(b.x - s.x, b.y - s.y) < 24));
	const n = Math.round(sheet.count * (young ? 0.62 : 1));
	const long = sheet.long * (young ? 0.72 : 1);
	const reach = sheet.compound === 'pairs' ? long * 5.6 : long * 1.05;
	for (let i = 0; i < n; i++) {
		const seat = seats[Math.floor(dice() * seats.length)]!;
		const turn = seat.turn + (dice() < 0.5 ? -1 : 1) * (0.2 + dice() * 1.75);
		// The first leaves lie deep in the spray and are dark; of the last ones each lies its own way
		// to the light: many are dull, a few shine.
		const tone = 0.12 + 0.22 * (i / n) + 0.62 * dice() ** 1.9;
		const x = inside(seat.x + (dice() - 0.5) * 9, reach * 0.8);
		const y = inside(seat.y + (dice() - 0.5) * 9, reach * 0.8);
		if (sheet.compound) drawCompound(pen, sheet, x, y, turn, long, tone, dice);
		// Some hang on their edge and show hardly any of their blade.
		else
			drawLeaf(
				pen,
				sheet.leaf,
				x,
				y,
				turn,
				long * (0.75 + dice() * 0.4),
				tone,
				true,
				0.4 + 0.6 * dice() ** 0.6
			);
	}
}

/** A spruce's twig: a straight stem with side twigs that get shorter towards the tip, all of them
 * combed with short needles, so its outline is a feather and not a cloud. */
function needles(pen: Pen, seed: number, thin: number): void {
	const dice = dicer(seed);
	const line = (x: number, y: number, turn: number, long: number, wide: number, tone: number) => {
		const v = Math.round(Math.min(tone, 1) * 255);
		pen.strokeStyle = `rgb(${v},${v},${v})`;
		pen.lineWidth = wide;
		pen.beginPath();
		pen.moveTo(x, y);
		pen.lineTo(x + Math.sin(turn) * long, y - Math.cos(turn) * long);
		pen.stroke();
	};
	const comb = (x: number, y: number, turn: number, long: number, tone: number) => {
		line(x, y, turn, long, 2.2, 0.3);
		for (let far = 3; far < long; far += 2.3 / thin) {
			const [px, py] = [x + Math.sin(turn) * far, y - Math.cos(turn) * far];
			for (const side of [-1, 1]) {
				const lean = turn + side * (0.75 + dice() * 0.35);
				line(px, py, lean, 4.5 + dice() * 3.5, 1.4, tone * (0.55 + 0.75 * dice()));
			}
		}
	};
	const foot = HALF - 4;
	const reach = HALF * 0.9;
	// Wide enough apart that the sky still shows between them from across a street.
	for (let far = 12; far < reach - 12; far += 17 + dice() * 9) {
		const rest = 1 - far / reach;
		for (const side of [-1, 1]) {
			const long = (18 + 84 * rest ** 0.8) * (0.55 + dice() * 0.6);
			comb(HALF / 2, foot - far, side * (0.72 + dice() * 0.25), long, 0.42 + 0.4 * dice());
		}
	}
	comb(HALF / 2, foot, 0, reach, 0.75);
}

function quarter(pen: Pen, cell: number, draw: () => void): void {
	pen.save();
	pen.translate((cell % 2) * HALF, (cell >> 1) * HALF);
	pen.beginPath();
	pen.rect(1, 1, HALF - 2, HALF - 2);
	pen.clip();
	draw();
	pen.restore();
}

function drawSpecies(pen: Pen, species: Species): void {
	const sheet = SHEET[species];
	const seed = SPECIES.indexOf(species) * 10 + 1;
	if (species === 'spruce') {
		for (const cell of Object.values(CELLS))
			quarter(pen, cell, () => needles(pen, seed + cell, cell === CELLS.young ? 0.6 : 1));
		return;
	}
	quarter(pen, CELLS.grown, () => spray(pen, sheet, seed, false));
	quarter(pen, CELLS.young, () => spray(pen, sheet, seed + 1, true));
	quarter(pen, CELLS.twig, () => {
		twigs(pen, dicer(seed + 2), 0.8, 1.15, true);
	});
	quarter(pen, CELLS.bloom, () => {
		if (!sheet.flower) return spray(pen, sheet, seed + 3, false);
		const dice = dicer(seed + 4);
		const seats = twigs(pen, dice, 0.3, 0.7);
		if (sheet.flower === 'candle') {
			for (const x of [52, 126, 204])
				drawFlower(pen, 'candle', x + dice() * 16 - 8, 118 + dice() * 60, dice);
			return;
		}
		const n = { ball: 34, dots: 46 }[sheet.flower];
		for (let i = 0; i < n; i++) {
			const seat = seats[Math.floor(dice() * seats.length)]!;
			drawFlower(pen, sheet.flower, inside(seat.x, 20), inside(seat.y, 20), dice);
		}
	});
}

/** Marks drawn over the edges too, so the bark repeats without a seam. */
function around(x: number, y: number, draw: (x: number, y: number) => void): void {
	for (const a of [x - SIDE, x, x + SIDE]) for (const b of [y - SIDE, y, y + SIDE]) draw(a, b);
}

function drawBark(pen: Pen, kind: (typeof BARKS)[number]): void {
	const dice = dicer(BARKS.indexOf(kind) + 77);
	const base = { furrowed: 0.72, patched: 0.7, white: 0.9, scaly: 0.7 }[kind];
	const ink = (t: number, alpha = 1) => `rgba(${t * 255},${t * 255},${t * 255},${alpha})`;
	pen.fillStyle = ink(base);
	pen.fillRect(0, 0, SIDE, SIDE);
	const marks = { furrowed: 520, patched: 420, white: 110, scaly: 620 }[kind];
	for (let i = 0; i < marks; i++) {
		const [x, y] = [dice() * SIDE, dice() * SIDE];
		const [a, b, c, t] = [dice(), dice(), dice(), dice()];
		around(x, y, (px, py) => {
			pen.beginPath();
			if (kind === 'furrowed') {
				// Long upright cracks beside ridges that catch the light.
				pen.strokeStyle = i % 2 ? ink(0.24 + t * 0.2, 0.7) : ink(0.85 + t * 0.15, 0.45);
				pen.lineWidth = 2 + a * 6;
				pen.moveTo(px, py);
				pen.bezierCurveTo(
					px + b * 24 - 12,
					py + 30,
					px + c * 30 - 15,
					py + 60,
					px + b * 16 - 8,
					py + 60 + a * 80
				);
				pen.stroke();
				return;
			}
			pen.fillStyle = {
				patched: ink([0.42, 0.6, 0.86, 0.98][i % 4]!, 0.75),
				white: i % 5 ? ink(0.16 + t * 0.2, 0.75) : ink(0.62, 0.4),
				scaly: i % 2 ? ink(0.36 + t * 0.2, 0.55) : ink(0.8 + t * 0.2, 0.45)
			}[kind];
			if (kind === 'patched') pen.ellipse(px, py, 7 + a * a * 30, 9 + b * 26, c * 0.8, 0, 7);
			else if (kind === 'white')
				pen.ellipse(px, py, 8 + a * a * 74, 1.6 + b * 4, (c - 0.5) * 0.1, 0, 7);
			else pen.ellipse(px, py, 5 + a * 13, 8 + b * 17, c * 0.5, 0, 7);
			pen.fill();
		});
	}
}

/** Tone and mask from a canvas; where nothing is drawn, the tone stays middling, not black. */
function read(pen: Pen, out: Uint8Array, at: number, empty: number): void {
	const { data } = pen.getImageData(0, 0, SIDE, SIDE);
	for (let i = 0; i < SIDE * SIDE; i++) {
		const alpha = data[i * 4 + 3]!;
		out[at + i * 2] = alpha > 24 ? data[i * 4]! : empty;
		out[at + i * 2 + 1] = alpha;
	}
}

/** Needs a browser's canvas. One layer per species, one per kind of bark, then the low plants. */
export function drawLeaves(anisotropy: number): DataArrayTexture {
	const work = drawing(anisotropy);
	let step = work.next();
	while (!step.done) step = work.next();
	return step.value;
}

/** The same a picture at a step, for whoever has to show something in between. */
export function* drawing(anisotropy: number): Generator<void, DataArrayTexture> {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = SIDE;
	const pen = canvas.getContext('2d', { willReadFrequently: true })!;
	pen.lineCap = 'round';
	const barks = SPECIES.length;
	const tiles = barks + BARKS.length;
	const depth = tiles + TILES.length;
	const data = new Uint8Array(SIDE * SIDE * 2 * depth);
	for (let layer = 0; layer < depth; layer++) {
		pen.clearRect(0, 0, SIDE, SIDE);
		const species = SPECIES[layer];
		if (species) drawSpecies(pen, species);
		else if (layer < tiles) drawBark(pen, BARKS[layer - barks]!);
		else drawTile(pen, TILES[layer - tiles]!, SIDE);
		// Around flowers the picture counts as green, or petals would get a pale rim.
		read(pen, data, layer * SIDE * SIDE * 2, TILES[layer - tiles] === 'flowers' ? 60 : 150);
		yield;
	}
	const texture = new DataArrayTexture(data, SIDE, SIDE, depth);
	texture.format = RGFormat;
	texture.type = UnsignedByteType;
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = anisotropy;
	texture.needsUpdate = true;
	return texture;
}
