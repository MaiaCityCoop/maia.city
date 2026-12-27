// Bread, cakes, bottles and jars, and buckets of flowers.
import { card, chances, drum, type Hue, one, oval, type Pen, round, shape, tone } from './pen';

function loaf(pen: Pen, x: number, foot: number, half: number, chance: () => number) {
	const hue: Hue = [26 + chance() * 8, 56, 32 + chance() * 16];
	const g = pen.createRadialGradient(
		x - half * 0.3,
		foot - half * 0.8,
		1,
		x,
		foot - half * 0.4,
		half * 1.1
	);
	g.addColorStop(0, tone(hue, 20));
	g.addColorStop(0.6, tone(hue));
	g.addColorStop(1, tone(hue, -18));
	pen.fillStyle = g;
	oval(pen, x, foot - half * 0.48, half, half * 0.5);
	pen.strokeStyle = tone([38, 50, 74]);
	pen.lineWidth = Math.max(half * 0.09, 1.4);
	for (let i = -1; i <= 1; i++) {
		pen.beginPath();
		pen.moveTo(x + (i * 0.45 - 0.14) * half, foot - half * 0.88);
		pen.lineTo(x + (i * 0.45 + 0.12) * half, foot - half * 0.42);
		pen.stroke();
	}
}

/** Two loops and a crossing: nothing else looks like it. */
function pretzel(pen: Pen, x: number, y: number, r: number) {
	for (const [wide, ink] of [
		[0.36, 'hsl(20 62% 22%)'],
		[0.24, 'hsl(24 66% 36%)']
	] as const) {
		pen.strokeStyle = ink;
		pen.lineWidth = r * wide;
		pen.beginPath();
		pen.arc(x - r * 0.45, y, r * 0.5, 0.6, Math.PI * 1.75);
		pen.arc(x + r * 0.45, y, r * 0.5, Math.PI * 1.25, Math.PI * 2.45);
		pen.lineTo(x - r * 0.5, y + r * 0.65);
		pen.moveTo(x - r * 0.05, y + r * 0.3);
		pen.lineTo(x + r * 0.5, y + r * 0.65);
		pen.stroke();
	}
}

function cake(pen: Pen, x: number, foot: number, half: number, chance: () => number) {
	pen.fillStyle = '#ddd8cc';
	pen.fillRect(x - half * 0.1, foot - half * 0.5, half * 0.2, half * 0.5);
	oval(pen, x, foot - half * 0.5, half * 1.12, half * 0.18);
	const hue = one<Hue>(
		[
			[18, 50, 18],
			[345, 60, 62],
			[44, 56, 80],
			[30, 60, 46],
			[20, 30, 90]
		],
		chance()
	);
	drum(pen, [x, foot - half * 0.52], [half, half, half * 0.62], hue, tone(hue, 10));
	pen.fillStyle = chance() < 0.5 ? 'hsl(352 76% 42%)' : 'hsl(40 40% 92%)';
	for (let i = 0; i < 7; i++) {
		const a = (i / 7) * Math.PI * 2;
		oval(
			pen,
			x + Math.cos(a) * half * 0.78,
			foot - half * 1.16 + Math.sin(a) * half * 0.14,
			half * 0.11,
			half * 0.1
		);
	}
}

function basket(pen: Pen, x: number, foot: number, half: number, chance: () => number) {
	for (let i = 0; i < 9; i++)
		loaf(
			pen,
			x + (chance() * 2 - 1) * half * 0.7,
			foot - half * (0.45 + chance() * 0.3),
			half * 0.34,
			chance
		);
	round(pen, x - half, x + half, [34, 44, 44], 18);
	shape(pen, [
		[x - half, foot - half * 0.55],
		[x + half, foot - half * 0.55],
		[x + half * 0.82, foot],
		[x - half * 0.82, foot]
	]);
	pen.fillStyle = 'rgba(40,20,5,0.35)';
	for (let j = 0; j < 4; j++)
		for (let i = j % 2; i < 12; i += 2)
			pen.fillRect(
				x - half * 0.9 + (i / 12) * half * 1.8,
				foot - half * (0.5 - j * 0.13),
				half * 0.14,
				half * 0.09
			);
}

/** A baker's window: 0.64 metres high. */
export function bread(pen: Pen, wide: number, high: number): void {
	const chance = chances(31);
	const m = high / 0.64;
	pen.lineCap = 'round';
	for (let x = 0.2 * m; x < wide - 0.22 * m; x += (0.32 + chance() * 0.1) * m) {
		const kind = chance();
		if (kind < 0.26) basket(pen, x, high, 0.17 * m, chance);
		else if (kind < 0.48) {
			for (let k = 0; k < 3; k++)
				loaf(pen, x + (k - 1) * 0.07 * m, high - (k % 2) * 0.09 * m, 0.12 * m, chance);
			loaf(pen, x, high - 0.15 * m, 0.11 * m, chance);
		} else if (kind < 0.64) {
			pen.fillStyle = 'hsl(30 30% 30%)';
			pen.fillRect(x - 0.005 * m, high - 0.5 * m, 0.012 * m, 0.5 * m);
			for (let k = 0; k < 3; k++)
				pretzel(pen, x + (k % 2 ? 0.04 : -0.03) * m, high - (0.14 + k * 0.14) * m, 0.07 * m);
		} else cake(pen, x, high - (chance() < 0.5 ? 0.16 * m : 0), 0.13 * m, chance);
		if (chance() < 0.7) card(pen, x + 0.08 * m, high - 0.07 * m, 0.08 * m, 0.06 * m);
	}
}

function bottle(
	pen: Pen,
	x: number,
	foot: number,
	half: number,
	high: number,
	chance: () => number
) {
	const hue = one<Hue>(
		[
			[110, 40, 14],
			[96, 34, 24],
			[28, 50, 22],
			[10, 60, 20],
			[48, 50, 62],
			[200, 14, 72]
		],
		chance()
	);
	round(pen, x - half, x + half, hue, 20);
	shape(pen, [
		[x - half, foot],
		[x - half, foot - high * 0.58],
		[x - half * 0.36, foot - high * 0.76],
		[x - half * 0.36, foot - high],
		[x + half * 0.36, foot - high],
		[x + half * 0.36, foot - high * 0.76],
		[x + half, foot - high * 0.58],
		[x + half, foot]
	]);
	pen.fillStyle = tone(
		one<Hue>(
			[
				[0, 60, 30],
				[44, 50, 50],
				[0, 0, 14]
			],
			chance()
		)
	);
	pen.fillRect(x - half * 0.42, foot - high, half * 0.84, high * 0.13);
	card(
		pen,
		x - half * 0.86,
		foot - high * 0.46,
		half * 1.72,
		high * 0.26,
		tone([chance() * 360, 40, 30])
	);
	pen.fillStyle = 'rgba(255,255,255,0.35)';
	pen.fillRect(x - half * 0.7, foot - high * 0.56, half * 0.2, high * 0.5);
}

/** One shelf of a chemist, a grocer or a wine merchant: 0.44 metres high. */
export function bottles(pen: Pen, wide: number, high: number): void {
	const chance = chances(43);
	const m = high / 0.44;
	for (let x = 0.03 * m; x < wide - 0.2 * m; ) {
		const [kind, many] = [chance(), 2 + Math.floor(chance() * 5)];
		// The same thing stands in the shelf several times, side by side.
		const [twin, start] = [Math.floor(chance() * 1e6), x];
		for (let k = 0; k < many && x < wide - 0.12 * m; k++) {
			const same = chances(twin);
			const half = (0.026 + same() * 0.022) * m;
			x = start + (k + 0.5) * half * 2.25;
			const tall = (0.13 + same() * 0.17) * m;
			const hue: Hue = [same() * 360, 25 + same() * 45, 30 + same() * 50];
			if (kind < 0.45) bottle(pen, x, high, half * 0.9, Math.max(tall, 0.2 * m), same);
			else if (kind < 0.7) {
				drum(pen, [x, high], [half, half, tall * 0.62], hue, tone(hue, -10));
				drum(
					pen,
					[x, high - tall * 0.62],
					[half * 0.9, half * 0.9, tall * 0.12],
					[40, 30, 60],
					'#ccc3a8'
				);
				card(pen, x - half * 0.8, high - tall * 0.45, half * 1.6, tall * 0.26);
			} else {
				pen.fillStyle = tone(hue);
				pen.fillRect(x - half, high - tall, half * 2, tall);
				pen.fillStyle = tone(hue, -14);
				pen.fillRect(x + half * 0.7, high - tall, half * 0.3, tall);
				pen.fillStyle = tone([hue[0] + 40, 30, 86]);
				pen.fillRect(x - half * 0.7, high - tall * 0.82, half * 1.3, tall * 0.3);
			}
		}
		x = start + many * 0.09 * m + chance() * 0.1 * m;
	}
}

/** Buckets and pots full of flowers: 1.28 metres high. */
export function flowers(pen: Pen, wide: number, high: number): void {
	const chance = chances(57);
	const m = high / 1.28;
	for (let x = 0.2 * m; x < wide - 0.25 * m; x += (0.24 + chance() * 0.18) * m) {
		const up = one([0, 0, 0.22, 0.42], chance()) * m;
		const [foot, half] = [high - up, (0.1 + chance() * 0.05) * m];
		if (up) {
			pen.fillStyle = 'hsl(28 26% 34%)';
			pen.fillRect(x - half * 1.4, foot, half * 2.8, up);
		}
		const tall = (0.22 + chance() * 0.34) * m;
		const hue: Hue = one<Hue>(
			[
				[350, 74, 50],
				[48, 88, 58],
				[320, 52, 66],
				[0, 0, 94],
				[270, 44, 56],
				[18, 86, 56]
			],
			chance()
		);
		for (let i = 0; i < 90; i++) {
			const a = (chance() * 2 - 1) * half * 1.7;
			const y = foot - 0.18 * m - chance() * tall;
			const bloom = i > 40 && y < foot - 0.18 * m - tall * 0.3;
			pen.fillStyle = bloom
				? tone(hue, chance() * 24 - 14)
				: tone([92 + chance() * 40, 38, 16 + chance() * 22]);
			oval(pen, x + a, y, (bloom ? 0.022 : 0.03) * m, (bloom ? 0.02 : 0.012) * m, chance() * 3);
		}
		drum(
			pen,
			[x, foot],
			[half, half * 0.78, 0.2 * m],
			one<Hue>(
				[
					[210, 6, 52],
					[18, 46, 42],
					[0, 0, 24]
				],
				chance()
			),
			'hsl(100 30% 12%)'
		);
	}
}
