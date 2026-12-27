// Church walls as the skyline shows them. An arch laid just in front of the wall costs half the
// triangles of a hole cut into it, and what that saves pays for the stone rim, the bar between two
// lights and the petals of a rose: without them a window turns black at the moment of the change.
import type { Clay, V2, V3 } from '../kit/clay';
import { type Glazing, lamplit, type Opening } from '../kit/openings';
import { LEAD, PANES, type Skin } from '../kit/skins';
import { circle, windowed } from './kit-churches';

/** How far each layer stands before the one below it, in metres: enough to hold a kilometre off. */
const STEP = 0.14;

/** An arch in seven corners, a small one in five, `by` metres wider but for its sill. */
function arch({ x, y, w, h, head }: Opening, by = 0): V2[] {
	const [half, top] = [w / 2 + by, y + h + by];
	const foot: V2[] = [
		[x - half, y],
		[x + half, y]
	];
	if (head === 'flat') return [...foot, [x + half, top], [x - half, top]];
	const point = head === 'point';
	const spring = top - half * (point ? 1.73 : 1);
	if (w < 1.7) {
		const low = top - half * (point ? 1.45 : 0.8);
		return [...foot, [x + half, low], [x, top], [x - half, low]];
	}
	const [u, v] = point ? [0.73, 1] : [0.71, 0.71];
	const mid = spring + half * v;
	return [
		...foot,
		[x + half, spring],
		[x + half * u, mid],
		[x, top],
		[x - half * u, mid],
		[x - half, spring]
	];
}

const flat = (c: Clay, ring: readonly V2[], z: number, skin: Skin, shade?: number[]): void =>
	c.flat(
		ring.map(([x, y]): V3 => [x, y, z]),
		skin,
		shade ? { shade } : undefined
	);
const quad = (x0: number, y0: number, x1: number, y1: number): V2[] => [
	[x0, y0],
	[x1, y0],
	[x1, y1],
	[x0, y1]
];

type Rim = { skin: Skin; wide: number };

/** What fills an arch from afar: its stone, the dark glass, and the bar where it has two lights. */
function light(c: Clay, o: Opening, g: Glazing, rim?: Rim): void {
	const glass = g.glass ?? LEAD;
	const lit = [LEAD.layer, PANES.layer].includes(glass.layer) ? lamplit(c, glass, o) : glass;
	// Nobody makes out the stone of a window narrower than a door.
	if (o.w < 1.3) rim = undefined;
	if (rim) flat(c, arch(o, o.w > 1.7 ? rim.wide : rim.wide * 0.6), STEP, rim.skin);
	const ring = arch(o);
	flat(
		c,
		ring,
		STEP * 2,
		lit,
		ring.map(() => 0.8)
	);
	const n = rim && o.w > 1.6 ? (g.lights ?? 1) : 1;
	const bar = Math.max(o.w * 0.035, 0.07);
	for (let k = 1; k < n; k++) {
		const x = o.x + (k / n - 0.5) * o.w;
		const high = o.h * (n > 2 ? 0.62 : 0.68);
		flat(c, quad(x - bar, o.y, x + bar, o.y + high), STEP * 3, rim!.skin);
	}
}

/** kit-churches' wall with windows, and from afar the same wall with its windows laid on. */
export function churchWall(
	c: Clay,
	at: readonly [number, number, number, number],
	holes: readonly (Opening & { fill?: Glazing })[],
	skin: Skin,
	fill: Glazing = {},
	rim?: Rim
): void {
	if (c.detail || holes.some((o) => (o.fill ?? fill).through)) {
		windowed(c, at, holes, skin, fill, rim);
		return;
	}
	flat(c, quad(...at), 0, skin);
	for (const o of holes) light(c, o, o.fill ?? fill, rim);
}

/** What a moulding comes to from afar: a stripe on the wall, w wide and h high from y. */
export function bandFar(c: Clay, w: number, y: number, h: number, skin: Skin): void {
	flat(c, quad(-0.1, y, w + 0.1, y + h), 0.24, skin);
}

/** Two sound lights under a round one, in one arch of stone: a belfry from across the river. */
export function soundFar(c: Clay, o: Opening, stone: Skin, dark: Skin): void {
	flat(c, arch(o, 0.12), STEP, stone);
	const r = o.w * 0.27;
	flat(c, circle(o.x, o.y + o.h - o.w * 0.48, r, 6), STEP * 2, dark);
	for (const s of [-1, 1]) {
		const mid = o.x + s * o.w * 0.24;
		flat(c, quad(mid - o.w * 0.17, o.y, mid + o.w * 0.17, o.y + o.h * 0.54), STEP * 2, dark);
	}
}

/** A round window from afar: a disc of stone with a ring of dark petals around a dark eye. */
export function roseFar(c: Clay, [x, y]: V2, r: number, stone: Skin, petals = 8): void {
	flat(c, circle(x, y, r, 12), STEP, stone);
	const dark = lamplit(c, LEAD, { x, y, w: r, h: r, head: 'round' });
	flat(c, circle(x, y, r * 0.17, 5), STEP * 2, dark);
	const step = (Math.PI * 2) / petals;
	const at = (a: number, q: number): V2 => [x + Math.cos(a) * r * q, y + Math.sin(a) * r * q];
	for (let i = 0; i < petals; i++) {
		const a = i * step;
		flat(c, [at(a, 0.26), at(a - step * 0.33, 0.74), at(a + step * 0.33, 0.74)], STEP * 2, dark);
		const b = a + step / 2;
		flat(c, [at(b - 0.1, 0.84), at(b, 0.76), at(b + 0.1, 0.84), at(b, 0.93)], STEP * 2, dark);
	}
}

/** A narrow dark arch beside a window. */
export const slitFar = (c: Clay, { x, y, w, h }: Opening, dark: Skin): void =>
	flat(c, quad(x - w / 2, y, x + w / 2, y + h), STEP, dark);

/** The dark eye in a gable. */
export const eyeFar = (c: Clay, x: number, y: number, r: number, dark: Skin): void =>
	flat(c, circle(x, y, r * 1.1, 5), STEP, dark);
