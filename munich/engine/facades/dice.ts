// The shader's dice (glsl/common.ts), number for number, for what is modelled to fit its drawing.
const step = (v: number) => (Math.imul(v, 1664525) + 1013904223) >>> 0;

export function dice(a: number, b: number, c: number): [number, number, number] {
	let [x, y, z] = [a, b, c].map((v) => step(Math.floor(v) + 512)) as [number, number, number];
	const stir = () => {
		x = (x + Math.imul(y, z)) >>> 0;
		y = (y + Math.imul(z, x)) >>> 0;
		z = (z + Math.imul(x, y)) >>> 0;
	};
	stir();
	x ^= x >>> 16;
	y ^= y >>> 16;
	z ^= z >>> 16;
	x >>>= 0;
	y >>>= 0;
	z >>>= 0;
	stir();
	return [(x >>> 8) / 16777216, (y >>> 8) / 16777216, (z >>> 8) / 16777216];
}
