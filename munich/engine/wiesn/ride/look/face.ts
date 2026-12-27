// What makes a head a face from the next seat: eyes, lashes, brows and lips, laid on the skin of the
// city's own heads as thin pieces of colour. In the streets a shader paints them; here every corner
// has its colour already.
import { EYE, MOUTH } from '../../../people/models/grow/face';
import type { Shape, V3 } from '../../../people/models/shape';

/** A piece of a face: its hue and the corners of a strip, upper and lower edge in turn. */
export type Feature = { hue: number; edges: [V3, V3][] };
const IRIS = [0x4a3222, 0x3a5a6e, 0x5a6a42, 0x2e2018];
const darker = (hex: number, k: number) =>
	[16, 8, 0].reduce((n, s) => n | (Math.round(((hex >> s) & 255) * k) << s), 0);

/** How far in front the skin lies at a place of the face, by the triangles of the head. */
type Head = { corners: Shape['corners']; index: readonly number[] };
function skinOf({ corners, index }: Head): (x: number, y: number) => number {
	const front: [V3, V3, V3][] = [];
	for (let i = 0; i < index.length; i += 3) {
		const [a, b, c] = [0, 1, 2].map((k) => corners[index[i + k]!]!.p) as [V3, V3, V3];
		if (a[2] < -0.03 && a[1] > 1.56 && a[1] < 1.72 && Math.abs(a[0]) < 0.07) front.push([a, b, c]);
	}
	return (x, y) => {
		let best = -0.05;
		for (const [a, b, c] of front) {
			const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
			if (Math.abs(area) < 1e-12) continue;
			const u = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / area;
			const v = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / area;
			if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
			best = Math.min(best, u * a[2] + v * b[2] + (1 - u - v) * c[2]);
		}
		return best;
	};
}

const [NEAR, WIDE] = [0.0168, 0.0294];
const lower = (t: number) => -0.0017 + 0.0024 * t - 0.0044 * Math.sin(Math.PI * t ** 1.22) ** 0.82;
const upper = (t: number) => -0.0017 + 0.0024 * t + 0.0056 * Math.sin(Math.PI * t ** 0.86) ** 0.8;

/** All pieces of one face. `locks` is the colour of the hair, `skin` that of the face. */
export function featuresOf(
	head: Head,
	{ skin, locks, woman }: { skin: number; locks: number; woman?: boolean },
	seed: number
): Feature[] {
	const at = skinOf(head);
	const out: Feature[] = [];
	const strip = (
		hue: number,
		n: number,
		over: number,
		edge: (t: number) => readonly [x: number, high: number, low: number]
	) => {
		const edges = Array.from({ length: n + 1 }, (_, i): [V3, V3] => {
			const [x, high, low] = edge(i / n);
			return [
				[x, high, at(x, high) - over],
				[x, low, at(x, low) - over]
			];
		});
		out.push({ hue, edges });
	};
	for (const s of [-1, 1]) {
		const x = (t: number) => s * (NEAR + WIDE * t);
		const y = EYE[1];
		strip(0xd9d2c8, 8, 0.0007, (t) => [x(t), y + upper(t), y + lower(t)]);
		const r = 0.0061;
		strip(IRIS[seed % IRIS.length]!, 8, 0.0011, (k) => {
			const u = (k * 2 - 1) * r * 0.995;
			const t = (EYE[0] + u - NEAR) / WIDE;
			const h = Math.sqrt(r * r - u * u);
			return [s * (EYE[0] + u), y + Math.min(h, upper(t)), y + Math.max(-h, lower(t))];
		});
		strip(0x0c0908, 6, 0.0014, (k) => {
			const u = (k * 2 - 1) * 0.0026;
			const h = Math.sqrt(0.0026 ** 2 - u * u);
			return [s * (EYE[0] + u), y + h, y - h];
		});
		const lash = woman ? 0.0023 : 0.0015;
		strip(0x1a120e, 8, 0.0016, (t) => [
			x(t * 1.04),
			y + upper(Math.min(t, 1)) + lash * Math.sin(Math.PI * Math.min(t * 0.8 + 0.12, 1)),
			y + upper(Math.min(t, 1)) - 0.0004
		]);
		const thick = woman ? 0.0036 : 0.0058;
		strip(darker(locks, woman ? 0.62 : 0.72), 8, 0.0012, (t) => {
			const mid = 1.6712 + 0.0062 * Math.sin(Math.PI * Math.min(t * 0.8 + 0.08, 1)) - 0.002 * t;
			const h = (thick / 2) * (1 - 0.75 * t ** 2) * Math.min(1, 0.55 + t * 4);
			return [s * (0.0145 + 0.0375 * t), mid + h, mid - h];
		});
	}
	const lip = (t: number) => Math.sqrt(Math.max(1 - (2 * t - 1) ** 2, 0));
	const half = 0.0262;
	// Everybody here is in a good mood: the corners go up.
	const glad = (t: number) => MOUTH - 0.0012 + 0.0052 * (2 * t - 1) ** 2;
	const across = (t: number) => (2 * t - 1) * half;
	const red = woman ? 0xa8504a : darker(skin, 0.74);
	// The bow of the upper lip has its dip in the middle.
	const bow = (t: number) => lip(t) * (0.0066 - 0.0016 * Math.exp(-(((t - 0.5) / 0.09) ** 2)));
	strip(red, 10, 0.0008, (t) => [across(t), glad(t) + bow(t), glad(t)]);
	strip(red, 10, 0.0008, (t) => [across(t), glad(t), glad(t) - 0.0082 * lip(t)]);
	strip(darker(skin, 0.34), 8, 0.0014, (t) => [
		across(t) * 0.97,
		glad(t) + 0.0007 * lip(t) + 0.0002,
		glad(t) - 0.0007 * lip(t) - 0.0002
	]);
	return out;
}
