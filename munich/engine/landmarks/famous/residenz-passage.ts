// The way through the southern portal of the Residenz into the chapel court: pale plaster over a
// grey foot, a low vault on ribs, and one lamp in the middle.
import type { Clay, V2, V3 } from '../kit/clay';
import type { Opening } from '../kit/openings';
import { dim, type Skin, skin } from '../kit/skins';
import { hanging } from './kit-lamps';
import { passage } from './kit-panes';

/** Whiter than the front, because only the light of its two ends reaches it. */
const LIME = skin('plaster', 0xf3f1ec);
/** The same plaster further in: a little cold, because what reaches it there is a warm glow. */
const DEEP = skin('plaster', 0xdce4f2);
const RIB = skin('plain', 0xe2e6ec);
const FOOT = skin('plain', 0xa7a49d);

/** How thick the walls are at both ends, and how high the vault rises over the gate. */
const [WALL, RISE, PARTS] = [0.6, 0.95, 10];

/** The curve of the vault from right to left, `by` metres inside it. */
const vault = ({ w, h }: Opening, by = 0): V2[] =>
	Array.from({ length: PARTS + 1 }, (_, i): V2 => {
		const a = (i / PARTS) * Math.PI;
		return [Math.cos(a) * (w / 2 - by), h + Math.sin(a) * (RISE - by)];
	});

/** How much daylight comes in as far as z. */
const day = (z: number, deep: number): number =>
	1 - 0.3 * Math.sin((Math.min(-z, deep) / deep) * Math.PI);

/** Walls and vault between z0 and z1 as one bent sheet, looking inwards. */
function shell(c: Clay, ring: readonly V2[], [z0, z1]: V2, deep: number, s: Skin): void {
	for (let i = 0; i + 1 < ring.length; i++) {
		const [a, b] = [ring[i]!, ring[i + 1]!];
		const [near, far] = [day(z0, deep), day(z1, deep)];
		const points: V3[] = [
			[a[0], a[1], z0],
			[b[0], b[1], z0],
			[b[0], b[1], z1],
			[a[0], a[1], z1]
		];
		c.flat(points, s, { shade: [near, near, far, far] });
	}
}

/** A flat band across the passage that stands a hand out of wall and vault. */
function rib(c: Clay, o: Opening, foot: number, z: number, deep: number): void {
	const out = 0.12;
	const all = (by: number): V2[] => [[o.w / 2 - by, foot], ...vault(o, by), [-o.w / 2 + by, foot]];
	const [wall, face] = [all(0), all(out)];
	shell(c, face, [z + 0.2, z - 0.2], deep, RIB);
	for (const s of [1, -1])
		for (let i = 0; i + 1 < face.length; i++) {
			const at = ([x, y]: V2): V3 => [x, y, z + s * 0.2];
			const side = [at(face[i]!), at(face[i + 1]!), at(wall[i + 1]!), at(wall[i]!)];
			c.flat(s > 0 ? side.reverse() : side, dim(RIB, 0.85 * day(z, deep)));
		}
}

/** The whole way, from the front at z 0 back to -deep; `o` is its opening at both ends. */
export function gateway(c: Clay, o: Opening, foot: number, deep: number): void {
	if (!c.detail) {
		passage(c, o, foot, deep, LIME);
		return;
	}
	const mid = { ...o, x: 0 };
	c.at(o.x, 0, 0, 0, () => {
		const last = -deep + WALL;
		passage(c, mid, foot, WALL, LIME);
		c.at(0, 0, last, 0, () => passage(c, mid, foot, WALL, LIME));
		const ring: V2[] = [[o.w / 2, foot], ...vault(mid), [-o.w / 2, foot]];
		const steps = 6;
		for (let k = 0; k < steps; k++) {
			const at = (i: number) => -WALL + ((last + WALL) * i) / steps;
			shell(c, ring, [at(k), at(k + 1)], deep, k && k < steps - 1 ? DEEP : LIME);
		}
		// Over the flat lintels one sees the inner face of the wall up to the vault.
		const over = vault(mid);
		c.flat(
			over.map(([x, y]): V3 => [x, y, last]),
			LIME
		);
		c.flat(over.map(([x, y]): V3 => [x, y, -WALL]).reverse(), dim(LIME, 0.8));
		for (const t of [0.25, 0.5, 0.75]) rib(c, mid, foot, -deep * t, deep);
		for (const s of [1, -1]) {
			const x = s * (o.w / 2 - 0.015);
			const strip: V3[] = [
				[x, foot, 0],
				[x, foot, -deep],
				[x, 0.75, -deep],
				[x, 0.75, 0]
			];
			c.flat(s > 0 ? strip.reverse() : strip, dim(FOOT, 0.85));
		}
		hanging(c, [0, 2.75, -deep * 0.375], o.h + RISE - 0.1, 0.9);
	});
}
