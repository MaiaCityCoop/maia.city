// What lies on the skin of a car: lamps, plates, grille, seams, handles, mirrors and rails.
import type { Face, Patch } from './bodies';
import { ARCH, type Skin } from './body';
import type { P3, Shape, Stuff } from './shape';
import { rear, sketch } from './tail';

/** A small sheet laid over an end of the body. */
export function onEnd(
	shape: Shape,
	skin: Skin,
	end: 0 | 1,
	[a, b, c, d]: Patch,
	[nx, ny]: [number, number],
	out = 0.006,
	/** Writing runs across the middle; behind lamp glass it counts from the patch's own corner. */
	uv: boolean | 'own' = false
): void {
	const at = (s: number, t: number): P3 => {
		const mix = (k: 0 | 1) =>
			(a![k] * (1 - s) + b![k] * s) * (1 - t) + (d![k] * (1 - s) + c![k] * s) * t;
		return skin.onEnd(end, mix(0), mix(1), out);
	};
	for (let i = 0; i < nx; i++)
		for (let j = 0; j < ny; j++) {
			const [s, s1, t, t1] = [i / nx, (i + 1) / nx, j / ny, (j + 1) / ny];
			const p = [at(s, t), at(s1, t), at(s1, t1), at(s, t1)] as const;
			// The rear is read from behind, where left and right change places.
			const m: [number, number][] = [
				[s, t],
				[s1, t],
				[s1, t1],
				[s, t1]
			];
			const w = m.map(([x, y]): [number, number] =>
				uv === 'own' ? [x, y] : [end ? 0.5 - x / 2 : 0.5 + x / 2, y]
			);
			const back = [p[1], p[0], p[3], p[2]] as const;
			if (end) shape.quad(...back, uv ? [w[1]!, w[0]!, w[3]!, w[2]!] : undefined);
			else shape.quad(...p, uv ? w : undefined);
		}
}

/** Around the middle of an end; `top` is how much wider the upper edge is. */
const mid = (w: number, y0: number, y1: number, top = 0): Patch => [
	[0, y0],
	[w, y0],
	[w + top, y1],
	[0, y1]
];

export function details(shape: Shape, skin: Skin, face: Face): void {
	const { b } = skin;
	nose(shape, skin, face);
	// The rear apron and the plates.
	const low = b.tail[9]![1];
	onEnd(
		shape.of('plastic'),
		skin,
		1,
		mid(b.width * 0.36, low + 0.01, low + 0.17, 0.05),
		[6, 3],
		0.008
	);
	for (const end of [0, 1] as const) {
		const y = face.plates[end];
		onEnd(shape.of('plate'), skin, end, mid(0.26, y - 0.055, y + 0.055), [3, 1], 0.021, true);
	}
	rear(shape, skin, face);
	lamps(shape, skin, face);
	sides(shape, skin, face);
}

/** What the car breathes through: the intake, its lip, openings for the brakes, the grille. */
function nose(shape: Shape, skin: Skin, face: Face): void {
	const { b } = skin;
	const [iw, i0, i1] = face.intake;
	onEnd(shape.of('inside'), skin, 0, mid(iw, i0 + 0.045, i1, -0.05), [12, 5], 0.012);
	onEnd(
		shape.of('plastic'),
		skin,
		0,
		mid(iw - 0.02, (i0 + i1) / 2 + 0.01, (i0 + i1) / 2 + 0.03),
		[8, 1],
		0.018
	);
	// The lip under it, and an opening for the brakes on each side.
	onEnd(
		shape.of('plastic'),
		skin,
		0,
		mid(Math.min(iw + 0.12, b.width * 0.42), i0 - 0.045, i0 - 0.015),
		[10, 1],
		0.012
	);
	const side = Math.min(iw + 0.2, b.width * 0.42);
	const vent: Patch = [
		[iw + 0.07, i0 + 0.05],
		[side, i0 + 0.08],
		[side, i1 + 0.03],
		[iw + 0.05, i1 - 0.02]
	];
	onEnd(shape.of('inside'), skin, 0, vent, [4, 3], 0.01);
	if (face.grille) {
		const [w, y0, y1] = face.grille;
		onEnd(shape.of('chrome'), skin, 0, mid(w - 0.032, y0 - 0.01, y1 + 0.01, 0.045), [8, 4], 0.012);
		onEnd(shape.of('inside'), skin, 0, mid(w - 0.045, y0, y1, 0.045), [8, 4], 0.016);
		// Slats in front of the dark.
		const n = Math.max(Math.round((y1 - y0) / 0.045), 1);
		for (let i = 0; i < n; i++) {
			const y = y0 + ((i + 0.5) * (y1 - y0)) / n;
			onEnd(
				shape.of('plastic'),
				skin,
				0,
				mid(w - 0.045 + (0.045 * (i + 0.5)) / n, y - 0.007, y + 0.007),
				[6, 1],
				0.022
			);
		}
	}
}

/** Headlights, tail lights, turn signals and the reversing lamp. */
function lamps(shape: Shape, skin: Skin, face: Face): void {
	const { b } = skin;
	onEnd(shape.of('headlight'), skin, 0, face.lamp, [8, 3], 0.007, 'own');
	const [, o] = face.lamp;
	const low0: Patch = [
		[o![0] - 0.13, o![1] - 0.05],
		[o![0], o![1] - 0.045],
		[o![0], o![1] - 0.02],
		[o![0] - 0.13, o![1] - 0.025]
	];
	onEnd(shape.of('left'), skin, 0, low0, [4, 1], 0.007);
	onEnd(shape.of('taillight'), skin, 1, face.tail, [8, 4], b.length > 5 ? 0.02 : 0.011, 'own');
	const [, q, r] = face.tail;
	const inner: Patch = [
		[q![0] - 0.15, q![1] + 0.02],
		[q![0] - 0.02, q![1] + 0.02],
		[r![0] - 0.02, q![1] + 0.055],
		[r![0] - 0.15, q![1] + 0.055]
	];
	onEnd(shape.of('left'), skin, 1, inner, [4, 1], b.length > 5 ? 0.025 : 0.016);
	// The reversing lamp lies beside the turn signal, in a narrow lamp above it.
	const slim = q![0] - face.tail[0]![0] < 0.36;
	const [wx, wy] = slim ? [q![0] - 0.15, q![1] + 0.075] : [q![0] - 0.33, q![1] + 0.02];
	const white: Patch = [
		[wx, wy],
		[wx + 0.11, wy],
		[wx + 0.11, wy + 0.03],
		[wx, wy + 0.03]
	];
	if (b.length < 5) onEnd(shape.of('reverse'), skin, 1, white, [2, 1], 0.016);
}

/** What makes the long flank of a van: the rail of the sliding door, pressed fields, a rub strip. */
function flanks(shape: Shape, skin: Skin): void {
	const { b } = skin;
	const at = (u: number, y: number, out: number) => skin.onSide(u, y, out);
	const field = (u0: number, u1: number, y0: number, y1: number) => {
		const c = [at(u0, y0, 0), at(u1, y0, 0), at(u1, y1, 0), at(u0, y1, 0)];
		shape.of('paint');
		for (let i = 0; i < 4; i++) shape.bar(c[i]!, c[(i + 1) % 4]!, 0.011, 0.011, 6);
	};
	const strip = (stuff: Stuff, u0: number, u1: number, y0: number, y1: number, out: number) => {
		shape.of(stuff);
		const n = Math.ceil((u1 - u0) / 0.6);
		for (let i = 0; i < n; i++) {
			const [a, c] = [u0 + ((u1 - u0) * i) / n, u0 + ((u1 - u0) * (i + 1)) / n];
			shape.quad(at(a, y0, out), at(c, y0, out), at(c, y1, out), at(a, y1, out));
			shape.quad(at(a, y1, out), at(c, y1, out), at(c, y1 + 0.004, 0), at(a, y1 + 0.004, 0));
		}
	};
	const [from, to] = [2.36, b.length - 0.4];
	const wheels = b.axles[1];
	if (b.blind !== undefined) {
		field(from, 3.5, 1.32, 2.3);
		field(3.72, wheels + 0.35, 1.32, 2.3);
		field(wheels + 0.52, to, 1.32, 2.3);
	}
	strip('plastic', 3.62, to - 0.1, 1.2, 1.225, 0.014);
	strip('plastic', from, wheels - 0.46, 0.55, 0.66, 0.016);
	strip('plastic', wheels + 0.46, to, 0.55, 0.66, 0.016);
	strip('plastic', b.axles[0] + 0.46, from - 0.06, 0.55, 0.66, 0.016);
}

/** Black plastic around the wheels, as on everything that wants to look like a car for the woods. */
export function cladding(shape: Shape, skin: Skin, n: number): void {
	const { b } = skin;
	const r = b.wheel + ARCH + 0.002;
	shape.of('plastic');
	for (const axle of b.axles) {
		// Up from the sill, over the wheel and down again; an inner and an outer edge.
		const rows = [0.065, 0].map((wide) => {
			const over = Array.from({ length: n + 1 }, (_, i): P3 => {
				const t = Math.PI - (i / n) * Math.PI;
				const [u, y] = [axle - Math.cos(t) * (r + wide), b.wheel + Math.sin(t) * (r + wide)];
				return skin.onSide(u, y, 0.012);
			});
			const foot = (s: number) => skin.onSide(axle + s * (r + wide), b.sill + 0.02, 0.012);
			return [foot(1), ...over, foot(-1)];
		});
		shape.grid(rows);
	}
}

function sides(shape: Shape, skin: Skin, face: Face): void {
	const { b } = skin;
	const belt = (u: number) => skin.section(u)[4]![1];
	upper(shape, skin);
	if (b.length > 5) flanks(shape, skin);
	// The handles, each over the hollow a hand reaches into.
	for (const u of face.doors.slice(1)) {
		const y = belt(u) - 0.13;
		const at = (du: number, dy: number, out: number) => skin.onSide(u - 0.05 - du, y + dy, out);
		shape
			.of('inside')
			.quad(at(0.21, -0.02, 0.003), at(0, -0.02, 0.003), at(0, 0.02, 0.003), at(0.21, 0.02, 0.003));
		shape.of('paint');
		shape.quad(
			at(0.2, -0.011, 0.03),
			at(0.01, -0.011, 0.03),
			at(0.01, 0.013, 0.028),
			at(0.2, 0.013, 0.028)
		);
		shape.quad(
			at(0.2, 0.013, 0.028),
			at(0.01, 0.013, 0.028),
			at(0.01, 0.017, 0),
			at(0.2, 0.017, 0)
		);
	}
	const m = b.windows[0] + 0.16;
	const [x, y, z] = skin.onSide(m, face.mirror - 0.06);
	const tall = b.length > 5 ? 0.17 : 0.075;
	shape.of('plastic').bar([x - 0.05, y, z], [x + 0.08, y + 0.03, z], 0.022, 0.02, 5);
	shape.of('paint').egg([x + 0.15, y + tall * 0.75, z + 0.01], [0.105, tall, 0.06], 12, 7, 1.35);
	// The glass in it is a real mirror with round corners, in a black frame.
	const round = (stuff: Stuff, w: number, h: number, back: number) => {
		shape.of(stuff);
		const g = (i: number): P3 => {
			const t = (i / 12) * Math.PI * 2;
			const bow = (v: number) => Math.sign(v) * Math.abs(v) ** 0.55;
			return [x + 0.15 + bow(Math.cos(t)) * w, y + tall * 0.75 + bow(Math.sin(t)) * h, z - back];
		};
		for (let i = 0; i < 12; i++) shape.tri([x + 0.15, y + tall * 0.75, z - back], g(i + 1), g(i));
	};
	round('plastic', 0.092, tall * 0.88, 0.05);
	round('chrome', 0.08, tall * 0.76, 0.054);
	if (!face.rail) return;
	const rail = (u: number): P3 => {
		const p = skin.section(u)[7]!;
		return [p[0] + 0.015, p[1] + 0.03, p[2]];
	};
	shape.of('plastic');
	const [from, to] = [b.screen[1] + 0.25, b.windows[1] - 0.15];
	for (let i = 0; i < 5; i++)
		shape.bar(
			rail(from + ((to - from) * i) / 5),
			rail(from + ((to - from) * (i + 1)) / 5),
			0.014,
			0.014,
			5
		);
}
/** Wipers at rest, the lid of the tank, the fin of the aerial, the brake lamp behind the glass. */
function upper(shape: Shape, skin: Skin): void {
	const { b } = skin;
	const [u0, u1] = b.screen;
	const over = (u: number, share: number, out: number): P3 => {
		const p = skin.at(u, 7 + 2 * (1 - share));
		return [p[0], p[1] + out, p[2] + out * 0.6];
	};
	const up = (t: number) => u0 + (u1 - u0) * t;
	shape.of('plastic');
	shape.bar(over(up(-0.03), 0.92, 0.012), over(up(0.13), 0.2, 0.018), 0.008, 0.006, 4);
	shape.bar(over(up(0.05), 0.75, 0.014), over(up(0.16), 0.12, 0.014), 0.007, 0.007, 4);
	const rear = b.length - (b.hatch ? 0.75 : b.length - b.back[0] + 0.12);
	if (b.blind === undefined) {
		const top = skin.section(rear)[9]!;
		shape.of('paint').egg([0, top[1] + 0.012, top[2]], [0.018, 0.045, 0.075], 6, 5, 1.2);
	}
	// The lid of the tank is a thin square line behind the rear door.
	const [u, y] = [b.axles[1] + 0.12, skin.section(b.axles[1] + 0.12)[4]![1] - 0.2];
	shape.of('inside');
	const line = (ua: number, ya: number, ub: number, yb: number) => {
		// In pieces, so it follows the round metal and never dives under it.
		const [du, dy] = [(ub - ua) / 4, (yb - ya) / 4];
		const wide = ub - ua > yb - ya;
		const at = (i: number, k: number) =>
			wide
				? skin.onSide(ua + du * i, k ? yb : ya, 0.005)
				: skin.onSide(k ? ua : ub, ya + dy * i, 0.005);
		for (let i = 0; i < 4; i++) shape.quad(at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1));
	};
	line(u, y, u + 0.005, y + 0.16);
	line(u + 0.17, y, u + 0.175, y + 0.16);
	line(u, y, u + 0.175, y + 0.005);
	line(u, y + 0.155, u + 0.175, y + 0.16);
}

/** From far away only the lamps, the grille and the plates still count. */
export function lights(shape: Shape, skin: Skin, face: Face, fine: 1 | 2 | 3): void {
	const cells: [number, number] = [
		[4, 2],
		[4, 1],
		[1, 1]
	][fine - 1] as [number, number];
	onEnd(shape.of('headlight'), skin, 0, face.lamp, cells, fine === 2 ? 0.024 : 0.014, 'own');
	onEnd(shape.of('taillight'), skin, 1, face.tail, cells, fine === 2 ? 0.024 : 0.015, 'own');
	if (fine > 1) return;
	const mid = (w: number, y0: number, y1: number): Patch => [
		[0, y0],
		[w, y0],
		[w, y1],
		[0, y1]
	];
	const [w, y0, y1] = face.grille ?? face.intake;
	onEnd(shape.of('inside'), skin, 0, mid(w, y0, y1), [3, 2], 0.014);
	for (const end of [0, 1] as const) {
		const y = face.plates[end];
		onEnd(shape.of('plate'), skin, end, mid(0.26, y - 0.055, y + 0.055), [1, 1], 0.021, true);
	}
	const [, q, r] = face.tail;
	const inner: Patch = [
		[q![0] - 0.15, q![1] + 0.02],
		[q![0] - 0.02, q![1] + 0.02],
		[r![0] - 0.02, q![1] + 0.055],
		[r![0] - 0.15, q![1] + 0.055]
	];
	onEnd(shape.of('left'), skin, 1, inner, [2, 1], 0.02);
	sketch(shape, skin);
	const [x, y, z] = skin.onSide(skin.b.windows[0] + 0.16, face.mirror);
	shape.of('paint').egg([x + 0.13, y, z], [0.1, skin.b.length > 5 ? 0.16 : 0.07, 0.06], 5, 3, 1.4);
	// The lines between the doors, the grips, the opening low in front: a pixel each, and yet a
	// flank without them looks like soap.
	shape.of('inside');
	const [low, belt] = [skin.b.sill + 0.12, (u: number) => skin.section(u)[4]![1] - 0.02];
	for (const [i, u] of face.doors.entries()) {
		const foot = Math.max(low, skin.arch(u) && skin.arch(u) + 0.03);
		for (let k = 0; k < 2; k++) {
			const at = (du: number, t: number) =>
				skin.onSide(u + du, foot + ((belt(u) - foot) * (k + t)) / 2, 0.008);
			shape.quad(at(0, 0), at(0.011, 0), at(0.011, 1), at(0, 1));
		}
		if (!i) continue;
		const grip = (du: number, dy: number) => skin.onSide(u - du, belt(u) - 0.11 + dy, 0.012);
		shape.quad(grip(0.24, 0), grip(0.06, 0), grip(0.06, 0.024), grip(0.24, 0.024));
	}
	const [iw, i0, i1] = face.intake;
	if (face.grille) onEnd(shape, skin, 0, mid(iw, i0 + 0.045, i1), [3, 1], 0.014);
}
