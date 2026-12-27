// Makes the smaller copies of a picture and squeezes them into the blocks a graphics card reads
// without unpacking: a quarter of the memory. All of it also runs in a worker that is written from
// the text of these functions, so each one may use only what it is handed.
export type Level = {
	side: number;
	/** Colour, and roughness in the fourth byte. */
	photo: Uint8Array;
	/** The lean to the right and up, and the depth in the third byte. */
	lean: Uint8Array;
};
export type Squeezed = { photo: Uint8Array[]; relief: Uint8Array[]; depth: Uint8Array[] };

/** The picture at half the size. Colours are averaged as light; bumps too small to be seen any
 * longer leave their surface duller, or stone would glitter from afar. */
export function halve(from: Level): Level {
	const [full, side] = [from.side, Math.max(1, from.side >> 1)];
	const light = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
	const eye = Uint8Array.from({ length: 4097 }, (_, i) =>
		Math.round((i / 4096) ** (1 / 2.2) * 255)
	);
	const photo = new Uint8Array(side * side * 4);
	const lean = new Uint8Array(side * side * 4);
	for (let y = 0; y < side; y++)
		for (let x = 0; x < side; x++) {
			let [r, g, b, dull, right, up, deep, bumps] = [0, 0, 0, 0, 0, 0, 0, 0];
			for (let k = 0; k < 4; k++) {
				const i = ((y * 2 + (k >> 1)) * full + x * 2 + (k & 1)) * 4;
				r += light[from.photo[i]!]!;
				g += light[from.photo[i + 1]!]!;
				b += light[from.photo[i + 2]!]!;
				dull += (from.photo[i + 3]! / 255) ** 4;
				const [nx, ny] = [from.lean[i]! / 127.5 - 1, from.lean[i + 1]! / 127.5 - 1];
				right += nx / 4;
				up += ny / 4;
				bumps += (nx * nx + ny * ny) / 4;
				deep += from.lean[i + 2]!;
			}
			const lost = Math.max(0, bumps - right * right - up * up);
			const o = (y * side + x) * 4;
			photo[o] = eye[Math.round(r * 1024)]!;
			photo[o + 1] = eye[Math.round(g * 1024)]!;
			photo[o + 2] = eye[Math.round(b * 1024)]!;
			photo[o + 3] = Math.round(Math.min(1, dull / 4 + lost) ** 0.25 * 255);
			lean[o] = Math.round((right + 1) * 127.5);
			lean[o + 1] = Math.round((up + 1) * 127.5);
			lean[o + 2] = Math.round(deep / 4);
			lean[o + 3] = 255;
		}
	return { side, photo, lean };
}

/** Eight bytes for one channel of 4 by 4 pixels: both ends and six steps between them. */
export function block4(
	from: Uint8Array,
	channel: number,
	x: number,
	y: number,
	side: number,
	out: Uint8Array,
	at: number
): void {
	const last = side - 1;
	const pixel = (k: number) =>
		from[(Math.min(last, y + (k >> 2)) * side + Math.min(last, x + (k & 3))) * 4 + channel]!;
	let [high, low] = [0, 255];
	for (let k = 0; k < 16; k++) {
		const v = pixel(k);
		if (v > high) high = v;
		if (v < low) low = v;
	}
	out[at] = high;
	out[at + 1] = low;
	const scale = high > low ? 7 / (high - low) : 0;
	for (let half = 0; half < 2; half++) {
		let bits = 0;
		for (let k = 7; k >= 0; k--) {
			const step = Math.round((pixel(half * 8 + k) - low) * scale);
			bits = bits * 8 + (step === 7 || !scale ? 0 : step === 0 ? 1 : 8 - step);
		}
		for (let b = 0; b < 3; b++) out[at + 2 + half * 3 + b] = (bits >> (8 * b)) & 255;
	}
}

/** Eight bytes for the colours of 4 by 4 pixels: two colours and two steps between them, laid
 * along the direction in which the pixels differ most. */
export function block1(
	from: Uint8Array,
	x: number,
	y: number,
	side: number,
	out: Uint8Array,
	at: number
): void {
	const last = side - 1;
	const spot = (k: number) =>
		(Math.min(last, y + (k >> 2)) * side + Math.min(last, x + (k & 3))) * 4;
	let [mr, mg, mb] = [0, 0, 0];
	for (let k = 0; k < 16; k++) {
		const i = spot(k);
		mr += from[i]! / 16;
		mg += from[i + 1]! / 16;
		mb += from[i + 2]! / 16;
	}
	let [ar, ag, ab] = [0.577, 0.577, 0.577];
	const along = (i: number) =>
		(from[i]! - mr) * ar + (from[i + 1]! - mg) * ag + (from[i + 2]! - mb) * ab;
	for (let turn = 0; turn < 3; turn++) {
		let [r, g, b] = [0, 0, 0];
		for (let k = 0; k < 16; k++) {
			const i = spot(k);
			const t = along(i);
			r += (from[i]! - mr) * t;
			g += (from[i + 1]! - mg) * t;
			b += (from[i + 2]! - mb) * t;
		}
		const long = Math.sqrt(r * r + g * g + b * b);
		if (long < 1e-6) break;
		ar = r / long;
		ag = g / long;
		ab = b / long;
	}
	let [low, high] = [1e9, -1e9];
	for (let k = 0; k < 16; k++) {
		const t = along(spot(k));
		if (t < low) low = t;
		if (t > high) high = t;
	}
	const pull = (high - low) / 24;
	const part = (v: number, top: number) => Math.round((Math.max(0, Math.min(255, v)) / 255) * top);
	const end = (t: number) =>
		(part(mr + ar * t, 31) << 11) | (part(mg + ag * t, 63) << 5) | part(mb + ab * t, 31);
	let [a, b] = [end(high - pull), end(low + pull)];
	const flip = a < b;
	if (flip) [a, b] = [b, a];
	out[at] = a & 255;
	out[at + 1] = a >> 8;
	out[at + 2] = b & 255;
	out[at + 3] = b >> 8;
	const scale = high > low ? 3 / (high - low) : 0;
	for (let row = 0; row < 4; row++) {
		let bits = 0;
		for (let k = 3; k >= 0; k--) {
			const step = Math.round((along(spot(row * 4 + k)) - low) * scale);
			// The codes run 1, 3, 2, 0 from the second colour to the first, two bits each.
			bits = (bits << 2) | (a === b ? 0 : ((flip ? 0x78 : 0x2d) >> (step * 2)) & 3);
		}
		out[at + 4 + row] = bits;
	}
}

type Tools = { halve: typeof halve; block1: typeof block1; block4: typeof block4 };

/** All sizes of one material, squeezed. The depth is kept at half the size of the rest. */
export function squeeze(full: Level, tools: Tools): Squeezed {
	const done: Squeezed = { photo: [], relief: [], depth: [] };
	for (let level = full; ; level = tools.halve(level)) {
		const wide = Math.max(1, level.side >> 2);
		const photo = new Uint8Array(wide * wide * 16);
		const relief = new Uint8Array(wide * wide * 16);
		const depth = new Uint8Array(wide * wide * 8);
		for (let i = 0; i < wide * wide; i++) {
			const [x, y] = [(i % wide) * 4, Math.floor(i / wide) * 4];
			tools.block4(level.photo, 3, x, y, level.side, photo, i * 16);
			tools.block1(level.photo, x, y, level.side, photo, i * 16 + 8);
			tools.block4(level.lean, 0, x, y, level.side, relief, i * 16);
			tools.block4(level.lean, 1, x, y, level.side, relief, i * 16 + 8);
			if (level !== full) tools.block4(level.lean, 2, x, y, level.side, depth, i * 8);
		}
		done.photo.push(photo);
		done.relief.push(relief);
		if (level !== full) done.depth.push(depth);
		if (level.side === 1) return done;
	}
}
