// The blocks a phone's card reads (ETC2 and EAC), as squeeze.ts makes those of desktop cards: the
// same size, and in the same order, so the two of them simply take each other's place. They run in
// the worker that is written from the text of its functions, so each may use only what it is handed.

/** Eight bytes for one channel of 4 by 4 pixels: a middle, and eight steps around it. */
export function eac(
	from: Uint8Array,
	channel: number,
	x: number,
	y: number,
	side: number,
	out: Uint8Array,
	at: number
): void {
	// Three of the format's sixteen ladders: even steps, a fine one with far ends, a wide one.
	const ladders = [
		[15, -3, -5, -7, -9, 2, 4, 6, 8],
		[13, -1, -2, -3, -10, 0, 1, 2, 9],
		[0, -3, -6, -9, -15, 2, 5, 8, 14]
	];
	const last = side - 1;
	const pixels: number[] = [];
	let [high, low] = [0, 255];
	// The format runs down the columns.
	for (let i = 0; i < 4; i++)
		for (let j = 0; j < 4; j++) {
			const v = from[(Math.min(last, y + j) * side + Math.min(last, x + i)) * 4 + channel]!;
			pixels.push(v);
			if (v > high) high = v;
			if (v < low) low = v;
		}
	let least = Number.POSITIVE_INFINITY;
	for (const ladder of ladders) {
		const [down, up] = [-ladder[4]!, ladder[8]!];
		const wide = Math.max(1, Math.min(15, Math.ceil((high - low) / (down + up))));
		const slack = (down + up) * wide - (high - low);
		const middle = Math.max(0, Math.min(255, Math.round(low + down * wide - slack / 2)));
		const codes: number[] = [];
		let off = 0;
		for (const v of pixels) {
			let [best, code] = [Number.POSITIVE_INFINITY, 0];
			for (let k = 0; k < 8; k++) {
				const d = Math.max(0, Math.min(255, middle + ladder[k + 1]! * wide)) - v;
				if (d * d < best) [best, code] = [d * d, k];
			}
			codes.push(code);
			off += best;
		}
		if (off >= least) continue;
		least = off;
		out[at] = middle;
		out[at + 1] = (wide << 4) | ladder[0]!;
		for (let half = 0; half < 2; half++) {
			let bits = 0;
			for (let k = 0; k < 8; k++) bits = bits * 8 + codes[half * 8 + k]!;
			for (let b = 0; b < 3; b++) out[at + 2 + half * 3 + b] = (bits >> (16 - 8 * b)) & 255;
		}
	}
}

/** Eight bytes for the colours of 4 by 4 pixels: two halves, each with one colour that gets lighter
 * and darker from pixel to pixel. */
export function etc(
	from: Uint8Array,
	x: number,
	y: number,
	side: number,
	out: Uint8Array,
	at: number
): void {
	const ladders = [2, 8, 5, 17, 9, 29, 13, 42, 18, 60, 24, 80, 33, 106, 47, 183];
	const last = side - 1;
	const spots: number[] = [];
	for (let i = 0; i < 4; i++)
		for (let j = 0; j < 4; j++)
			spots.push((Math.min(last, y + j) * side + Math.min(last, x + i)) * 4);
	let least = Number.POSITIVE_INFINITY;
	for (let flip = 0; flip < 2; flip++) {
		// Side by side, or one above the other.
		const half = (k: number) => (flip ? (k & 3) >> 1 : k >> 3);
		const mean = [0, 0, 0, 0, 0, 0];
		for (let k = 0; k < 16; k++)
			for (let c = 0; c < 3; c++) mean[half(k) * 3 + c]! += from[spots[k]! + c]! / 8;
		// Two colours near each other are told more exactly: the second one as a step from the first.
		const fine = mean.map((v) => Math.round((v * 31) / 255));
		const near = [0, 1, 2].every((c) => {
			const d = fine[c + 3]! - fine[c]!;
			return d > -5 && d < 4;
		});
		const code = near ? fine : mean.map((v) => Math.round(v / 17));
		const base = code.map((v) => (near ? (v << 3) | (v >> 2) : v * 17));
		const table = [0, 0];
		const picked = new Uint8Array(16);
		let off = 0;
		const lights = spots.map((spot, k) => {
			const d = [0, 1, 2].map((c) => from[spot + c]! - base[half(k) * 3 + c]!);
			const light = (d[0]! + d[1]! + d[2]!) / 3;
			// What is left when the shade is right: the wrong colour.
			for (const v of d) off += (v - light) ** 2 / 3;
			return light;
		});
		for (let h = 0; h < 2; h++) {
			let best = Number.POSITIVE_INFINITY;
			for (let t = 0; t < 8; t++) {
				const [a, b] = [ladders[t * 2]!, ladders[t * 2 + 1]!];
				let sum = 0;
				const now: number[] = [];
				for (let k = 0; k < 16; k++) {
					if (half(k) !== h) continue;
					const far = Math.abs(lights[k]!);
					const big = Math.abs(far - b) < Math.abs(far - a);
					sum += (far - (big ? b : a)) ** 2;
					now.push(k, (lights[k]! < 0 ? 2 : 0) + (big ? 1 : 0));
				}
				if (sum >= best) continue;
				best = sum;
				table[h] = t;
				for (let k = 0; k < now.length; k += 2) picked[now[k]!] = now[k + 1]!;
			}
			off += best;
		}
		if (off >= least) continue;
		least = off;
		for (let c = 0; c < 3; c++)
			out[at + c] = near
				? (code[c]! << 3) | ((code[c + 3]! - code[c]!) & 7)
				: (code[c]! << 4) | code[c + 3]!;
		out[at + 3] = (table[0]! << 5) | (table[1]! << 2) | (near ? 2 : 0) | flip;
		let [big, dark] = [0, 0];
		for (let k = 0; k < 16; k++) {
			big |= (picked[k]! & 1) << k;
			dark |= (picked[k]! >> 1) << k;
		}
		out[at + 4] = dark >> 8;
		out[at + 5] = dark & 255;
		out[at + 6] = big >> 8;
		out[at + 7] = big & 255;
	}
}
