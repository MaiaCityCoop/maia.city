// How thin snow lies. Wind and sun make broad places where more of it stays, and blades, stones and
// tiles poke through it in fine grains; what it never makes is spots of one size with sharp rims.
// From far away the grains are too small to see, so there is left what they come to on average.

const SHAPE = {
	broad: 0.045,
	wide: 0.23,
	fine: 3.1,
	finest: 11,
	grain: 0.45,
	near: 0.17,
	far: 0.42
};

const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The share of a place that is white: `px` metres to a point of the picture, `snow` 0 to 1. */
export function snowLies(
	noise: (x: number, z: number) => number,
	x: number,
	z: number,
	px: number,
	snow: number
): number {
	const s = SHAPE;
	const at = (scale: number, off: number) => noise(x * scale + off, z * scale + off);
	const broad = at(s.broad, 0) * 0.55 + at(s.wide, 7) * 0.45;
	const away = smooth(0.03, 0.3, px);
	const fine = mix(at(s.fine, 0) * 0.5 + at(s.finest, 3) * 0.5, 0.5, away);
	const soft = mix(s.near, s.far, away);
	const lies = smooth(-soft, soft, 1.5 * snow ** 0.72 - mix(broad, fine, s.grain));
	return lies * smooth(0, 0.12, snow);
}

/** The same for the graphics card, over the noise a shader has already. */
export const snowGlsl = (noise: string): string => {
	const n = (v: number) => v.toFixed(3);
	const s = SHAPE;
	return /* glsl */ `
float snowLies(vec2 at, float px, float snow) {
	float broad = ${noise}(at * ${n(s.broad)}) * 0.55 + ${noise}(at * ${n(s.wide)} + 7.0) * 0.45;
	float away = smoothstep(0.03, 0.3, px);
	float fine = ${noise}(at * ${n(s.fine)}) * 0.5 + ${noise}(at * ${n(s.finest)} + 3.0) * 0.5;
	fine = mix(fine, 0.5, away);
	float soft = mix(${n(s.near)}, ${n(s.far)}, away);
	float lies = smoothstep(-soft, soft, 1.5 * pow(max(snow, 0.0), 0.72) - mix(broad, fine, ${n(s.grain)}));
	return lies * smoothstep(0.0, 0.12, snow);
}
`;
};
