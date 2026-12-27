// Even spreads and repeatable chance, so that the same room always bakes to the same bytes.
export const TURN = Math.PI * (3 - Math.sqrt(5));

export const chance = (n: number, salt = 0): number => {
	let h = (n * 374761393 + salt * 668265263) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h = Math.imul(h ^ (h >>> 16), 2246822519);
	return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

/** The i-th of n directions spread evenly over the whole sphere, turned by `spin` in 0..1. */
export function around(i: number, n: number, spin: number, out: Float64Array): void {
	const y = 1 - (2 * (i + 0.5)) / n;
	const flat = Math.sqrt(1 - y * y);
	const angle = i * TURN + spin * Math.PI * 2;
	out[0] = flat * Math.cos(angle);
	out[1] = y;
	out[2] = flat * Math.sin(angle);
}

/** The i-th of n directions off a surface, as many as its cosine wants. */
export function off(
	i: number,
	n: number,
	spin: number,
	nx: number,
	ny: number,
	nz: number,
	out: Float64Array
): void {
	const r = Math.sqrt((i + 0.5) / n);
	const angle = i * TURN + spin * Math.PI * 2;
	const [a, b, up] = [r * Math.cos(angle), r * Math.sin(angle), Math.sqrt(1 - r * r)];
	// Two directions along the surface (Duff and others, 2017).
	const sign = nz >= 0 ? 1 : -1;
	const p = -1 / (sign + nz);
	const q = nx * ny * p;
	out[0] = a * (1 + sign * nx * nx * p) + b * q + up * nx;
	out[1] = a * sign * q + b * (sign + ny * ny * p) + up * ny;
	out[2] = -a * sign * nx - b * ny + up * nz;
}
