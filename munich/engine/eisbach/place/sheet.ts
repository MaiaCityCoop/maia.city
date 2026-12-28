// The pictures of leaves this wood is made of, drawn once with a pen: flat sprays of beech and
// hornbeam, maple, ash and yew, ivy, nettles, grass, the fence's wire and dead leaves on the ground.
// They hold no colour. Red is the tone, green a number of its own for every leaf (its hue and which
// way it leans), blue the order in which leaves fall: the shader leaves out what has fallen, so one
// picture serves the whole year. Blue 0 is wood and never falls.
import {
	DataArrayTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	UnsignedByteType
} from 'three';
import { halved } from '../../render/slim';
import { Dice } from './dice';
import { type Layer, LAYERS } from './layers';
import {
	BEECH,
	HEART,
	type Hang,
	hang,
	ink,
	leaf,
	MAPLE,
	type Outline,
	type Pen,
	type Seat,
	SIDE,
	twig
} from './pen';

type Spray = { twigs: number; every: number; long: number; spread: number; pairs?: boolean };

/** A flat spray: one twig up the middle, others to both sides in turn, leaves in two rows along
 * each. That is how beech and hornbeam hold their leaves out to a weak light. */
function spray(pen: Pen, dice: Dice, outline: Outline, s: Spray): void {
	const all: Hang[] = [];
	const row = (seats: Seat[], first: number) =>
		seats.forEach((seat, i) => {
			if (i < first || i % s.every) return;
			const sides = s.pairs || i === seats.length - 1 ? [-1, 1] : [i % (2 * s.every) ? 1 : -1];
			for (const side of sides)
				all.push({
					seat: { ...seat, turn: seat.turn + side * s.spread * (0.75 + dice.next() * 0.5) },
					long: s.long * (0.7 + dice.next() * 0.45),
					// Seen a little from the side, a leaf looks narrower.
					wide: 0.62 + 0.42 * dice.next(),
					order: 0.08 + 0.92 * dice.next()
				});
		});
	const main = twig(pen, dice, { x: SIDE / 2, y: SIDE - 2, turn: 0 }, SIDE * 0.84, 5, 0.09);
	row(main, 6);
	for (let i = 0; i < s.twigs; i++) {
		const t = (i + 0.6) / s.twigs;
		const from = main[Math.floor(t * 0.88 * main.length)]!;
		const side = i % 2 ? 1 : -1;
		const long = SIDE * (0.4 - 0.2 * Math.abs(t - 0.35)) * (0.8 + dice.next() * 0.35);
		const turn = from.turn + side * (0.95 - 0.3 * t + dice.swing() * 0.14);
		row(twig(pen, dice, { ...from, turn }, long, 2.6), 2);
	}
	hang(pen, dice, outline, all);
}

/** Leaflets in pairs on a long stalk: ash. */
function feathers(pen: Pen, dice: Dice): void {
	const all: Hang[] = [];
	const main = twig(pen, dice, { x: SIDE / 2, y: SIDE - 2, turn: 0 }, SIDE * 0.62, 6);
	for (let i = 0; i < 13; i++) {
		const from = main[Math.floor(((i + 2) / 15) * main.length)]!;
		const turn = from.turn + (i % 2 ? 1 : -1) * (0.5 + dice.next() * 0.75);
		const order = 0.1 + 0.9 * dice.next();
		const stalk = twig(pen, dice, { ...from, turn }, 120 + dice.next() * 60, 1.6, 0.06);
		stalk.forEach((seat, k) => {
			if (k < 3) return;
			for (const side of k === stalk.length - 1 ? [-1, 0, 1] : [-1, 1])
				all.push({
					seat: { ...seat, turn: seat.turn + side * (0.9 + dice.next() * 0.3) },
					...{ long: 34 + dice.next() * 12, wide: 0.8, order }
				});
		});
	}
	hang(pen, dice, BEECH, all);
}

/** Many sprays through each other, for what stands farther off or is seen against the light. */
function mass(pen: Pen, dice: Dice): void {
	const all: Hang[] = [];
	for (let i = 0; i < 9; i++) {
		const from = { x: SIDE * (0.5 + dice.swing() * 0.1), y: SIDE - 3, turn: dice.swing() * 0.95 };
		const long = SIDE * (0.55 + dice.next() * 0.35);
		const seats = twig(pen, dice, from, long, 3.4, 0.12);
		for (let k = 5; k < seats.length; k += 3) {
			const turn = seats[k]!.turn + (k % 2 ? 0.8 : -0.8);
			seats.push(
				...twig(pen, dice, { ...seats[k]!, turn }, 60 + dice.next() * 50, 1.6).slice(1, 9)
			);
			if (seats.length > 120) break;
		}
		for (const seat of seats.slice(6))
			if (dice.next() < 0.5)
				all.push({
					seat: { ...seat, turn: seat.turn + dice.swing() * 1.5 },
					long: 20 + dice.next() * 11,
					...{ wide: 0.6 + dice.next() * 0.5, order: 0.08 + 0.92 * dice.next() }
				});
	}
	hang(pen, dice, BEECH, all);
}

/** A whole piece of wood's edge, three metres of it: small leaves by the hundred in heaps, light on
 * top and black below, and holes between the heaps. */
function thick(pen: Pen, dice: Dice): void {
	const heaps = Array.from({ length: 34 }, () => {
		const [a, r] = [dice.next() * 6.3, SIDE * 0.4 * Math.sqrt(dice.next())];
		return [SIDE / 2 + Math.cos(a) * r, SIDE * 0.47 - Math.sin(a) * r * 0.95] as const;
	}).sort((a, b) => a[1] - b[1]);
	for (const [x, y] of heaps) {
		twig(pen, dice, { x: x - 10, y: y + 60, turn: dice.swing() * 0.6 }, 80, 1.8, 0.2);
		const order = 0.15 + 0.7 * dice.next();
		for (let i = 0; i < 62; i++) {
			const [a, r] = [dice.next() * 6.3, Math.sqrt(dice.next())];
			const [px, py] = [x + Math.cos(a) * r * 58, y + Math.sin(a) * r * 27];
			if (px < 16 || py < 16 || px > SIDE - 16 || py > SIDE - 16) continue;
			const high = 0.5 - 0.5 * Math.sin(a) * r;
			const at = { x: px, y: py, turn: 1.6 * Math.sign(dice.swing()) + dice.swing() * 0.9 };
			leaf(pen, BEECH, at, 11 + dice.next() * 8, 0.75 + 0.4 * dice.next(), {
				tone: Math.min(0.05 + high * (0.3 + 0.75 * dice.next()), 1),
				own: 0.06 + 0.94 * dice.next(),
				order: Math.min(order + dice.swing() * 0.15, 1)
			});
		}
	}
}

/** Bare wood, finer and finer: the brown lace a crown is in November, and in every other month what
 * the leaves hang on. */
function twigs(pen: Pen, dice: Dice): void {
	const grow = (from: Seat, long: number, wide: number, depth: number): void => {
		const seats = twig(pen, dice, from, long, wide, 0.13);
		if (!depth) return;
		const n = depth > 1 ? 9 : 4;
		for (let i = 0; i < n; i++) {
			const seat = seats[Math.floor(((i + 0.8) / (n + 0.8)) * seats.length)]!;
			const turn = seat.turn + (i % 2 ? 1 : -1) * (0.55 + 0.45 * dice.next());
			grow(
				{ ...seat, turn },
				long * (0.62 - 0.05 * i) * (0.7 + 0.5 * dice.next()),
				wide * 0.6,
				depth - 1
			);
		}
	};
	grow({ x: SIDE / 2, y: SIDE - 2, turn: dice.swing() * 0.1 }, SIDE * 0.84, 9, 2);
	grow({ x: SIDE / 2, y: SIDE - 2, turn: 0.62 }, SIDE * 0.55, 7, 1);
	grow({ x: SIDE / 2, y: SIDE - 2, turn: -0.66 }, SIDE * 0.55, 7, 1);
}

/** Short dark needles in two rows; they never fall, so their order is the lowest there is. */
function yew(pen: Pen, dice: Dice): void {
	const seats: Seat[] = [];
	const main = twig(pen, dice, { x: SIDE / 2, y: SIDE - 2, turn: 0 }, SIDE * 0.88, 4);
	seats.push(...main);
	for (let i = 0; i < 17; i++) {
		const from = main[Math.floor(((i + 1) / 19) * main.length)]!;
		const turn = from.turn + (i % 2 ? 1 : -1) * (0.8 + dice.swing() * 0.2);
		seats.push(...twig(pen, dice, { ...from, turn }, SIDE * (0.36 - 0.012 * i), 2, 0.14));
	}
	for (const s of seats)
		for (let k = 0; k < 14; k++) {
			const turn = s.turn + (k % 2 ? 1 : -1) * (0.7 + dice.next() * 0.6);
			const [x, y] = [s.x + dice.swing() * 8, s.y + dice.swing() * 8];
			pen.strokeStyle = ink(0.4 + dice.next() * 0.5, 0.1 + dice.next() * 0.9, 0.06);
			pen.lineWidth = 2.4;
			pen.beginPath();
			pen.moveTo(x, y);
			pen.lineTo(x + Math.sin(turn) * 17, y - Math.cos(turn) * 17);
			pen.stroke();
		}
}

/** Ivy as it lies on a wall or on the ground: strings, and leaves that overlap like scales. */
function ivy(pen: Pen, dice: Dice): void {
	const all: Hang[] = [];
	for (let i = 0; i < 11; i++) {
		const from = { x: SIDE * (0.2 + 0.6 * dice.next()), y: SIDE - 4, turn: dice.swing() * 0.7 };
		for (const seat of twig(pen, dice, from, SIDE * (0.5 + dice.next() * 0.4), 2.2, 0.2))
			for (let k = 0; k < 2; k++)
				all.push({
					seat: { ...seat, turn: seat.turn + dice.swing() * 1.6 },
					...{ long: 24 + dice.next() * 18, wide: 0.9 + dice.next() * 0.3, order: 0.06 }
				});
	}
	hang(pen, dice, HEART, all);
}

/** Upright stems with leaves crosswise in storeys: nettles, balsam, ground elder. */
function nettle(pen: Pen, dice: Dice): void {
	const all: Hang[] = [];
	for (let i = 0; i < 11; i++) {
		const from = { x: 50 + ((SIDE - 100) * (i + dice.next())) / 11, y: SIDE - 1, turn: 0 };
		from.turn = dice.swing() * 0.22;
		const long = SIDE * (0.35 + dice.next() * 0.55);
		const seats = twig(pen, dice, from, long, 3, 0.04);
		for (let k = 3; k < seats.length; k += 2)
			for (const side of [-1, 1])
				all.push({
					seat: { ...seats[k]!, turn: seats[k]!.turn + side * (1.2 + dice.next() * 0.6) },
					long: 26 + 30 * (1 - k / seats.length) + dice.next() * 10,
					...{ wide: 0.75, order: 0.25 + 0.7 * dice.next() }
				});
	}
	hang(pen, dice, BEECH, all);
}

function grass(pen: Pen, dice: Dice): void {
	for (let i = 0; i < 90; i++) {
		const x = 60 + (SIDE - 120) * dice.next();
		const [high, lean] = [SIDE * (0.3 + 0.6 * dice.next()), dice.swing() * 130];
		const wide = 2.4 + dice.next() * 2.6;
		pen.fillStyle = ink(0.4 + dice.next() * 0.55, 0.05 + dice.next() * 0.95, 0.06);
		pen.beginPath();
		pen.moveTo(x - wide, SIDE);
		pen.quadraticCurveTo(x - wide, SIDE - high * 0.6, x + lean, SIDE - high);
		pen.quadraticCurveTo(x + wide, SIDE - high * 0.55, x + wide, SIDE);
		pen.fill();
	}
}

/** Chain link: twelve meshes across, and it repeats. */
function wire(pen: Pen): void {
	const step = SIDE / 12;
	pen.strokeStyle = ink(0.5, 0, 0);
	pen.lineWidth = 1.5;
	for (let i = -12; i <= 24; i++)
		for (const side of [-1, 1]) {
			pen.beginPath();
			pen.moveTo(i * step, 0);
			pen.lineTo(i * step + side * SIDE, SIDE);
			pen.stroke();
		}
}

/** Dead leaves on the ground, 1.5 metres of it, repeating. The last to be blown away lie on top. */
function litter(pen: Pen, dice: Dice): void {
	pen.fillStyle = ink(0.35, 0, 1);
	pen.fillRect(0, 0, SIDE, SIDE);
	const n = 1500;
	for (let i = 0; i < n; i++) {
		const [x, y, turn] = [dice.next() * SIDE, dice.next() * SIDE, dice.next() * 6.3];
		const outline = dice.next() < 0.45 ? MAPLE : dice.next() < 0.5 ? HEART : BEECH;
		const [long, wide] = [22 + dice.next() * 20, 0.55 + 0.5 * dice.next()];
		const look = {
			tone: 0.4 + 0.6 * dice.next(),
			own: 0.05 + 0.95 * dice.next(),
			order: 0.98 * (1 - i / n),
			dry: true
		};
		for (const a of [x - SIDE, x, x + SIDE])
			for (const b of [y - SIDE, y, y + SIDE])
				if (a > -60 && a < SIDE + 60 && b > -60 && b < SIDE + 60) {
					// Its own small shadow lifts a leaf off the ones below.
					leaf(pen, outline, { x: a + 1.5, y: b + 2.5, turn }, long * 1.04, wide, {
						...look,
						tone: 0.16
					});
					leaf(pen, outline, { x: a, y: b, turn }, long, wide, look);
				}
	}
}

const DRAW: Record<Layer, (pen: Pen, dice: Dice) => void> = {
	beech: (p, d) => spray(p, d, BEECH, { twigs: 15, every: 1, long: 45, spread: 0.9 }),
	hornbeam: (p, d) => spray(p, d, BEECH, { twigs: 19, every: 1, long: 37, spread: 0.95 }),
	maple: (p, d) => spray(p, d, MAPLE, { twigs: 7, every: 4, long: 74, spread: 0.9, pairs: true }),
	ash: feathers,
	mass,
	thick,
	twigs,
	yew,
	ivy,
	nettle,
	grass,
	wire,
	litter
};

/** Needs a browser's canvas. One picture after the other; `times` it is halved before the next one is
 * drawn, for a page that cannot hold all of them at full size at once. */
export function* drawing(anisotropy: number, times = 0): Generator<void, DataArrayTexture> {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = SIDE;
	const pen = canvas.getContext('2d', { willReadFrequently: true })!;
	pen.lineCap = 'round';
	const side = SIDE >> times;
	const data = new Uint8Array(side * side * 4 * LAYERS.length);
	for (const [i, layer] of LAYERS.entries()) {
		pen.clearRect(0, 0, SIDE, SIDE);
		DRAW[layer](pen, new Dice(i * 17 + 5));
		yield;
		const picture = pen.getImageData(0, 0, SIDE, SIDE).data;
		// Where nothing is drawn a middling leaf stays, or every edge would get a dark rim.
		for (let p = 0; p < picture.length; p += 4)
			if (picture[p + 3]! < 24) picture.set([150, 128, 90], p);
		const bytes = new Uint8Array(picture.buffer);
		data.set(halved(bytes, SIDE, SIDE, times), i * side * side * 4);
		yield;
	}
	canvas.width = canvas.height = 0;
	const texture = new DataArrayTexture(data, side, side, LAYERS.length);
	texture.format = RGBAFormat;
	texture.type = UnsignedByteType;
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = anisotropy;
	texture.needsUpdate = true;
	return texture;
}
