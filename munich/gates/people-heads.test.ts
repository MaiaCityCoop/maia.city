// Heads and hands by the ruler: where eyes, mouth and chin lie, lids that close round a ball, hair
// that lies on the scalp and leaves the face open, hands as long as a face, and what it may cost.
// It asks how the grown body is made; people-heads-measured.test.ts asks the same of the measured one.
import './folk/grown';
import { expect, test } from 'bun:test';
import type { Packed } from '../engine/people/library';
import { BALL, EYE, MOUTH } from '../engine/people/models/grow/face';
import { FACES } from '../engine/people/models/head';
import { COMB_MARK, FACE_MARK, type Fine, MARKS } from '../engine/people/models/paint';
import { stylesOf } from '../engine/people/models/styles';
import { MODELS } from '../engine/people/pieces';

const made = (name: string, fine: Fine): Packed => MODELS.find((m) => m.name === name)!.make(fine);
type Corner = { x: number; y: number; z: number; paint: number; code: number; bones: number };
const corners = ({ data }: Packed): Corner[] =>
	Array.from({ length: data.length / 8 }, (_, i) => {
		const [x, y, z, , mark, bones] = data.slice(i * 8, i * 8 + 6) as unknown as number[];
		const code = Math.round((mark! % 1) * MARKS);
		return { x: x!, y: y!, z: z!, paint: Math.floor(mark!), code, bones: bones! };
	});
const HEADS = FACES.map((_, i) => (i ? `head-${i}` : 'head'));
const HAIR = (['short', 'long', 'bun'] as const).flatMap((kind) =>
	stylesOf(kind).map((_, i) => `hair-${kind}${i ? `-${i}` : ''}`)
);
const most = (list: number[]) => list.reduce((a, b) => Math.max(a, b), -Infinity);
const least = (list: number[]) => list.reduce((a, b) => Math.min(a, b), Infinity);

/** The lowest point of the chin in front of the throat. */
const chinOf = (skin: Corner[]) =>
	least(skin.filter((c) => Math.abs(c.x) < 0.01 && c.z < -0.075 && c.y > 1.52).map((c) => c.y));

test('eyes lie half way up a head, the mouth a third above the chin, and none is a ball', () => {
	for (const name of HEADS) {
		const skin = corners(made(name, 'closest')).filter((c) => c.paint === 0);
		const [top, chin] = [most(skin.map((c) => c.y)), chinOf(skin)];
		const share = (y: number) => (y - chin) / (top - chin);
		expect([name, share(EYE[1]) > 0.45, share(EYE[1]) < 0.54]).toEqual([name, true, true]);
		expect([name, share(MOUTH) > 0.13, share(MOUTH) < 0.24]).toEqual([name, true, true]);
		// Without the ears: broad as three quarters of its length.
		const bone = skin.filter((c) => c.y > 1.69 && !(c.code & FACE_MARK.ear));
		const [wide, long] = [
			2 * most(bone.map((c) => c.x)),
			most(bone.map((c) => c.z)) - least(bone.map((c) => c.z))
		];
		expect(wide / long).toBeGreaterThan(0.7);
		expect(wide / long).toBeLessThan(0.86);
	}
});

test('before the eye lids lie round a ball, further off the eye is painted', () => {
	for (const name of HEADS) {
		const all = corners(made(name, 'closest'));
		const off = (c: Corner) =>
			Math.hypot(Math.abs(c.x) - EYE[0], c.y - EYE[1], c.z - EYE[2]) - BALL;
		expect(all.some((c) => c.paint === 13)).toBe(true);
		const skin = all.filter((c) => c.paint === 0 && c.z < -0.05);
		expect(least(skin.map(off))).toBeGreaterThan(-0.001);
		expect(all.some((c) => c.code & FACE_MARK.lash && c.paint === 0)).toBe(true);
		expect(all.filter((c) => c.code & FACE_MARK.jaw).length).toBeGreaterThan(60);
		for (const fine of [true, false] as const)
			expect(corners(made(name, fine)).some((c) => c.paint === 13)).toBe(false);
	}
});

test('a hand is as long as a face and has five fingers with nails', () => {
	for (const [name, k] of [
		['long', 1],
		['none', 0.9]
	] as const) {
		const skin = corners(made(name, 'closest')).filter(
			(c) => c.paint === 0 && c.x > 0 && c.y < 0.93
		);
		const long = 0.892 - least(skin.map((c) => c.y));
		expect(long / k).toBeGreaterThan(0.155);
		expect(long / k).toBeLessThan(0.195);
		// Cut across the fingers their skin falls apart into four, side by side.
		const cut = skin.filter((c) => Math.abs(c.y - 0.765) < 0.02 && c.z > -0.045).map((c) => c.z);
		const line = [...new Set(cut.map((z) => Math.round(z * 1000)))].sort((a, b) => a - b);
		expect(line.length).toBeGreaterThan(8);
		expect(skin.filter((c) => c.code & 512).length).toBeGreaterThan(5 * 3);
	}
});

test('hair lies on the scalp in skins one over the other, and leaves the face open', () => {
	for (const name of [...HAIR, 'hair-fringe']) {
		const hair = corners(made(name, 'closest')).filter((c) => c.paint === 1);
		const skins = new Set(hair.map((c) => Math.floor(c.code / COMB_MARK.shell) % 4));
		expect([name, skins.size > 2, hair.every((c) => c.code % 2 === 0)]).toEqual([name, true, true]);
		if (name !== 'hair-short-5') expect(most(hair.map((c) => c.y))).toBeGreaterThan(1.766);
		const inFace = hair.filter((c) => Math.abs(c.x) < 0.045 && c.z < -0.05 && c.y < 1.685);
		expect([name, inFace.length]).toEqual([name, 0]);
	}
});

test('head and hair cost what their distance allows', () => {
	const cost = (name: string, fine: Fine) => made(name, fine).triangles;
	for (const [fine, limit] of [
		['closest', 5900],
		[true, 1450],
		[false, 390]
	] as const) {
		const heads = most(HEADS.map((name) => cost(name, fine)));
		const hair = most(HAIR.map((name) => cost(name, fine)));
		expect([fine, heads + hair <= limit]).toEqual([fine, true]);
	}
});

test('the edges of the lids face whoever looks into the eye, so that they are lit from there', () => {
	const { data } = made('head', 'closest');
	const edge = corners({ data } as Packed);
	let [seen, all] = [0, 0];
	for (let i = 0; i < edge.length; i += 3) {
		if (!(edge[i]!.code & FACE_MARK.edge) || edge[i]!.paint) continue;
		const [a, b, c] = [edge[i]!, edge[i + 1]!, edge[i + 2]!];
		const ahead = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
		if (Math.abs(ahead) < 1e-8) continue;
		all++;
		if (ahead < 0) seen++;
	}
	expect(all).toBeGreaterThan(40);
	expect(seen / all).toBeGreaterThan(0.85);
});

test('the skin of a head has no hole, also where a ring has fewer points than its neighbour', () => {
	const skin = corners(made('head', 'closest')).filter((c) => c.paint === 0);
	const key = (c: Corner) => [c.x, c.y, c.z].map((v) => Math.round(v * 2e5)).join();
	const sides = new Map<string, { n: number; at: Corner }>();
	for (let i = 0; i < skin.length; i += 3)
		for (let j = 0; j < 3; j++) {
			const at = skin[i + j]!;
			const [a, b] = [key(at), key(skin[i + ((j + 1) % 3)]!)];
			if (a === b) continue;
			const edge = a < b ? `${a}|${b}` : `${b}|${a}`;
			sides.set(edge, { n: (sides.get(edge)?.n ?? 0) + (a < b ? 1 : -1), at });
		}
	// A collar, the ears and the lids are the only places where skin ends.
	const open = [...sides.values()].filter(({ n }) => n !== 0).map(({ at }) => at);
	const holes = open.filter(
		({ x, y, z }) =>
			y > 1.38 &&
			!(Math.abs(x) > 0.055 && y > 1.56 && y < 1.7) &&
			!(z < -0.05 && Math.abs(y - EYE[1]) < 0.013)
	);
	expect(open.length).toBeGreaterThan(20);
	expect(holes).toEqual([]);
});
