// What lies on the skin of a car: lamps, plates, grille, seams, handles, mirrors and rails.
import type { Face, Patch } from './bodies';
import type { Skin } from './body';
import type { P3, Shape } from './shape';

/** A small sheet laid over an end of the body. */
export function onEnd(
	shape: Shape,
	skin: Skin,
	end: 0 | 1,
	[a, b, c, d]: Patch,
	[nx, ny]: [number, number],
	out = 0.006,
	uv = false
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
			const w = m.map(([x, y]): [number, number] => [end ? 0.5 - x / 2 : 0.5 + x / 2, y]);
			const back = [p[1], p[0], p[3], p[2]] as const;
			if (end) shape.quad(...back, uv ? [w[1]!, w[0]!, w[3]!, w[2]!] : undefined);
			else shape.quad(...p, uv ? w : undefined);
		}
}

/** A dark line down the side where two panels meet. */
function seam(shape: Shape, skin: Skin, u: number, y0: number, y1: number, wide = 0.011): void {
	const n = 7;
	for (let i = 0; i < n; i++) {
		const [a, b] = [y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n];
		shape.quad(
			skin.onSide(u, a),
			skin.onSide(u + wide, a),
			skin.onSide(u + wide, b),
			skin.onSide(u, b)
		);
	}
}

export function details(shape: Shape, skin: Skin, face: Face): void {
	const { b } = skin;
	const mid = (w: number, y0: number, y1: number): Patch => [
		[0, y0],
		[w, y0],
		[w, y1],
		[0, y1]
	];
	const [iw, i0, i1] = face.intake;
	onEnd(shape.of('inside'), skin, 0, mid(iw, i0, i1), [12, 5], 0.016);
	if (face.grille) {
		const [w, y0, y1] = face.grille;
		onEnd(shape.of('chrome'), skin, 0, mid(w + 0.02, y0 - 0.015, y1 + 0.015), [8, 4], 0.014);
		onEnd(shape.of('inside'), skin, 0, mid(w, y0, y1), [8, 4], 0.02);
	}
	// The rear apron and the plates.
	const low = b.tail[9]![1];
	onEnd(shape.of('plastic'), skin, 1, mid(b.width * 0.34, low + 0.02, low + 0.14), [5, 1]);
	for (const end of [0, 1] as const) {
		const y = face.plates[end];
		onEnd(shape.of('plate'), skin, end, mid(0.26, y - 0.055, y + 0.055), [3, 1], 0.026, true);
	}
	onEnd(shape.of('headlight'), skin, 0, face.lamp, [8, 2], 0.007);
	const [, o] = face.lamp;
	const low0: Patch = [
		[o![0] - 0.13, o![1] - 0.05],
		[o![0], o![1] - 0.045],
		[o![0], o![1] - 0.02],
		[o![0] - 0.13, o![1] - 0.025]
	];
	onEnd(shape.of('left'), skin, 0, low0, [4, 1], 0.007);
	onEnd(shape.of('taillight'), skin, 1, face.tail, [8, 2], 0.007);
	const [, q, r] = face.tail;
	const inner: Patch = [
		[q![0] - 0.15, q![1] + 0.02],
		[q![0] - 0.02, q![1] + 0.02],
		[r![0] - 0.02, q![1] + 0.055],
		[r![0] - 0.15, q![1] + 0.055]
	];
	onEnd(shape.of('left'), skin, 1, inner, [4, 1], 0.012);
	const white: Patch = [
		[q![0] - 0.33, q![1] + 0.02],
		[q![0] - 0.22, q![1] + 0.02],
		[q![0] - 0.22, q![1] + 0.05],
		[q![0] - 0.33, q![1] + 0.05]
	];
	if (b.length < 5) onEnd(shape.of('reverse'), skin, 1, white, [2, 1], 0.012);
	sides(shape, skin, face);
}

function sides(shape: Shape, skin: Skin, face: Face): void {
	const { b } = skin;
	const belt = (u: number) => skin.section(u)[4]![1];
	shape.of('inside');
	for (const u of face.doors) seam(shape, skin, u, b.sill + 0.09, belt(u) - 0.005);
	// The lines beside the bonnet and the handles.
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
	shape.of('paint').egg([x + 0.15, y + tall * 0.75, z + 0.01], [0.105, tall, 0.06], 8, 5, 1.5);
	shape.of('glass');
	const g = (dx: number, dy: number): P3 => [x + 0.15 + dx, y + tall * 0.75 + dy, z - 0.056];
	shape.quad(
		g(0.075, -tall * 0.7),
		g(-0.075, -tall * 0.7),
		g(-0.075, tall * 0.7),
		g(0.075, tall * 0.7)
	);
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
/** From far away only the lamps, the grille and the plates still count. */
export function lights(shape: Shape, skin: Skin, face: Face, fine: 1 | 2 | 3): void {
	const cells: [number, number] = fine === 1 ? [3, 1] : [1, 1];
	onEnd(shape.of('headlight'), skin, 0, face.lamp, cells, 0.015);
	onEnd(shape.of('taillight'), skin, 1, face.tail, cells, 0.015);
	if (fine > 1) return;
	const mid = (w: number, y0: number, y1: number): Patch => [
		[0, y0],
		[w, y0],
		[w, y1],
		[0, y1]
	];
	const [w, y0, y1] = face.grille ?? face.intake;
	onEnd(shape.of('inside'), skin, 0, mid(w, y0, y1), [2, 1], 0.01);
	for (const end of [0, 1] as const) {
		const y = face.plates[end];
		onEnd(shape.of('plate'), skin, end, mid(0.26, y - 0.055, y + 0.055), [1, 1], 0.025, true);
	}
	const [, q, r] = face.tail;
	const inner: Patch = [
		[q![0] - 0.15, q![1] + 0.02],
		[q![0] - 0.02, q![1] + 0.02],
		[r![0] - 0.02, q![1] + 0.055],
		[r![0] - 0.15, q![1] + 0.055]
	];
	onEnd(shape.of('left'), skin, 1, inner, [1, 1], 0.024);
	const [x, y, z] = skin.onSide(skin.b.windows[0] + 0.16, face.mirror);
	shape.of('paint').egg([x + 0.13, y, z], [0.1, skin.b.length > 5 ? 0.16 : 0.07, 0.06], 5, 3, 1.4);
}
