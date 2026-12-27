// The parts of a Greek temple as Klenze and Ziebland built them: fluted shafts, the Doric, Ionic and
// Corinthian capital, the frieze of triglyphs, steps, and palm leaves on the corners of a gable.
import type { Clay, V2, V3 } from '../kit/clay';
import { box, lathe, moulding } from '../kit/shapes';
import { dim, type Skin } from '../kit/skins';

/** A shaft with real flutes: sharp edges, and hollows that gather shade. `profile` as in lathe. */
export function shaft(c: Clay, profile: readonly V2[], flutes: number, skin: Skin): void {
	if (!c.detail) {
		lathe(c, [profile[0]!, profile.at(-1)!], skin, { sides: 6 });
		return;
	}
	const step = (Math.PI * 2) / flutes;
	const at = (r: number, y: number, t: number): V3 => [Math.cos(t) * r, y, Math.sin(t) * r];
	for (let k = 0; k + 1 < profile.length; k++) {
		const [[r0, y0], [r1, y1]] = [profile[k]!, profile[k + 1]!];
		for (let i = 0; i < flutes; i++) {
			const [a, m, b] = [i * step, (i + 0.5) * step, (i + 1) * step];
			const hollow = 0.915;
			const lean = (t: number, s: number): V3 => [
				Math.cos(t) * 0.66 - Math.sin(t) * 0.75 * s,
				0,
				Math.sin(t) * 0.66 + Math.cos(t) * 0.75 * s
			];
			const flat: V3 = [Math.cos(m), 0, Math.sin(m)];
			c.flat([at(r0 * hollow, y0, m), at(r0, y0, a), at(r1, y1, a), at(r1 * hollow, y1, m)], skin, {
				normals: [flat, lean(a, 1), lean(a, 1), flat],
				shade: [0.74, 1, 1, 0.74]
			});
			c.flat([at(r0, y0, b), at(r0 * hollow, y0, m), at(r1 * hollow, y1, m), at(r1, y1, b)], skin, {
				normals: [lean(b, -1), flat, flat, lean(b, -1)],
				shade: [1, 0.74, 0.74, 1]
			});
		}
	}
}

/** The swelling of a shaft: straight below, then thinner towards the neck. */
const swell = (r: number, y0: number, y1: number, neck: number): V2[] => [
	[r, y0],
	[r * (0.985 - (1 - neck) * 0.2), y0 + (y1 - y0) * 0.36],
	[r * neck, y1]
];

/** A Doric column: no base, twenty flutes, a cushion and a square slab. `r` is taken at the foot. */
export function doric(c: Clay, [x, y, z]: V3, r: number, h: number, skin: Skin): void {
	const slab = r * 0.44;
	const neck = h - slab - r * 0.5;
	c.at(x, y, z, 0, () => {
		shaft(c, swell(r, 0, neck, 0.79), 20, skin);
		const bowl: V2[] = c.detail
			? [
					[r * 0.79, neck - r * 0.2],
					[r * 0.83, neck - r * 0.17],
					[r * 0.79, neck - r * 0.12],
					[r * 0.84, neck + r * 0.06],
					[r * 1.04, neck + r * 0.3],
					[r * 1.13, neck + r * 0.45],
					[r * 1.08, neck + r * 0.5]
				]
			: [
					[r * 0.79, neck],
					[r * 1.12, neck + r * 0.5]
				];
		lathe(c, bowl, skin, { sides: c.detail ? 20 : 6 });
		box(c, [0, h - slab, 0], [r * 2.36, slab, r * 2.36], skin, 'none');
	});
}

/** The base Ionic and Corinthian columns share: a slab and two rolls with a hollow between them. */
function base(c: Clay, r: number, skin: Skin): number {
	box(c, [0, 0, 0], [r * 2.7, r * 0.3, r * 2.7], skin);
	if (!c.detail) return r * 0.3;
	const roll: V2[] = [
		[r * 1.28, r * 0.3],
		[r * 1.36, r * 0.42],
		[r * 1.28, r * 0.56],
		[r * 1.12, r * 0.62],
		[r * 1.12, r * 0.74],
		[r * 1.2, r * 0.84],
		[r * 1.12, r * 0.96],
		[r * 1.02, r]
	];
	lathe(c, roll, skin, { sides: 18 });
	return r;
}

/** One curl of an Ionic capital, seen from the front: a band that winds inwards twice. */
function curl(c: Clay, r: number, side: 1 | -1, skin: Skin): void {
	const n = 19;
	const turns = 2.1 * Math.PI * 2;
	const at = (i: number, by: number, z: number): V3 => {
		const t = i / n;
		const q = r * (1 - t) ** 0.86 * by + r * 0.13 * t;
		const a = Math.PI / 2 - t * turns;
		return [side * Math.cos(a) * q, Math.sin(a) * q, z];
	};
	const put = (points: V3[], shade?: number[]) =>
		c.flat(side > 0 ? points : points.reverse(), skin, shade ? { shade } : {});
	const disc = Array.from({ length: 12 }, (_, i): V3 => {
		const a = (i / 12) * Math.PI * 2;
		return [Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97, 0];
	});
	c.flat(disc, dim(skin, 0.62));
	for (let i = 0; i < n; i++) {
		const [a, b, p, q] = [
			at(i, 1, 0.09 * r),
			at(i + 1, 1, 0.09 * r),
			at(i, 0.8, 0.13 * r),
			at(i + 1, 0.8, 0.13 * r)
		];
		put([a, p, q, b]);
		put([p, at(i, 0.8, 0), at(i + 1, 0.8, 0), q], [0.8, 0.5, 0.5, 0.8]);
	}
	c.at(0, 0, 0.1 * r, 0, () =>
		c.flat(
			disc.map(([x, y]): V3 => [x * 0.2, y * 0.2, 0.06 * r]),
			skin
		)
	);
}

/** An Ionic column; its scrolls look along z. */
export function ionic(c: Clay, [x, y, z]: V3, r: number, h: number, skin: Skin, flutes = 24): void {
	c.at(x, y, z, 0, () => {
		const neck = h - r * 0.95;
		const foot = base(c, r, skin);
		shaft(c, swell(r, foot, neck, 0.85), flutes, skin);
		const [q, out, deep] = [r * 0.44, r * 1.02, r * 0.98];
		const eye = h - r * 0.3 - q;
		if (!c.detail) {
			box(c, [0, eye, 0], [out * 2 + q * 2, q * 1.1, deep * 2], skin, 'none');
			box(c, [0, h - r * 0.22, 0], [r * 2.3, r * 0.22, r * 2.3], skin, 'none');
			return;
		}
		const cushion: V2[] = [
			[r * 0.86, neck - r * 0.04],
			[r * 1.06, neck + r * 0.16],
			[r * 1.1, neck + r * 0.3]
		];
		lathe(c, cushion, skin, { sides: 18 });
		box(c, [0, h - r * 0.5, 0], [out * 2, r * 0.24, deep * 2 - r * 0.1], skin, 'none');
		for (const s of [1, -1] as const) {
			c.at(s * out, eye, deep, 0, () => curl(c, q, s, skin));
			c.at(s * out, eye, -deep, Math.PI, () => curl(c, q, s > 0 ? -1 : 1, skin));
			// The curls are the two ends of one roll, drawn in at its middle.
			const roll: V2[] = [
				[q * 0.98, -deep],
				[q * 0.9, -deep * 0.72],
				[q * 0.62, 0],
				[q * 0.9, deep * 0.72],
				[q * 0.98, deep]
			];
			c.at(s * out, eye, 0, 0, () => lying(c, roll, skin, 10));
		}
		box(c, [0, h - r * 0.26, 0], [r * 2.36, r * 0.26, r * 2.36], skin, 'none');
	});
}

/** A turned body on its side, its axis along z: `profile` as [radius, z]. */
export function lying(c: Clay, profile: readonly V2[], skin: Skin, sides: number): void {
	for (let k = 0; k + 1 < profile.length; k++)
		for (let i = 0; i < sides; i++) {
			const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
			const at = (t: number, [r, z]: V2): V3 => [Math.cos(t) * r, Math.sin(t) * r, z];
			const out = (t: number): V3 => [Math.cos(t), Math.sin(t), 0];
			const [p, q] = [profile[k]!, profile[k + 1]!];
			c.flat([at(a, p), at(b, p), at(b, q), at(a, q)], skin, {
				normals: [out(a), out(b), out(b), out(a)]
			});
		}
}

/** A leaf of acanthus that stands up against the bell and curls over at its tip. */
function leaf(c: Clay, r: number, h: number, wide: number, skin: Skin): void {
	const rib: V2[] = [
		[r, 0],
		[r * 1.04, h * 0.6],
		[r * 1.2, h * 0.94],
		[r * 1.4, h],
		[r * 1.46, h * 0.86]
	];
	const half = [0.42, 0.5, 0.46, 0.3, 0.1].map((k) => k * wide);
	for (let k = 0; k + 1 < rib.length; k++) {
		const [[z0, y0], [z1, y1]] = [rib[k]!, rib[k + 1]!];
		for (const s of [1, -1]) {
			const p: V3[] = [
				[0, y0, z0 + r * 0.07],
				[s * half[k]!, y0, z0 - r * 0.05],
				[s * half[k + 1]!, y1, z1 - r * 0.05],
				[0, y1, z1 + r * 0.07]
			];
			const dark = 0.55 + k * 0.13;
			c.flat(s > 0 ? p : p.reverse(), skin, {
				shade: s > 0 ? [dark + 0.2, dark, dark + 0.1, 1] : [1, dark + 0.1, dark, dark + 0.2]
			});
		}
	}
}

/** A Corinthian column: two rows of leaves, a curl under each corner of a hollowed slab. */
export function corinthian(
	c: Clay,
	[x, y, z]: V3,
	r: number,
	h: number,
	skin: Skin,
	flutes = 24
): void {
	c.at(x, y, z, 0, () => {
		const foot = base(c, r, skin);
		const head = r * 2.35;
		const neck = h - head;
		shaft(c, swell(r, foot, neck, 0.85), flutes, skin);
		capital(c, r * 0.85, neck, head, skin);
	});
}

/** The Corinthian capital alone, on a neck of radius `r` and `head` metres high. */
export function capital(c: Clay, r: number, y: number, head: number, skin: Skin): void {
	const bell: V2[] = [
		[r * 0.98, y],
		[r * 1.02, y + head * 0.5],
		[r * 1.38, y + head * 0.86]
	];
	lathe(c, bell, c.detail ? dim(skin, 0.7) : skin, { sides: c.detail ? 12 : 6 });
	const wide = r * 1.52;
	if (!c.detail) {
		box(c, [0, y + head * 0.86, 0], [wide * 1.8, head * 0.14, wide * 1.8], skin, 'none');
		return;
	}
	for (const [row, high, off] of [
		[r * 1.04, head * 0.4, 0],
		[r * 1.08, head * 0.68, Math.PI / 8]
	] as const)
		for (let i = 0; i < 8; i++)
			c.at(0, y, 0, off + (i * Math.PI) / 4, () => leaf(c, row, high, r * 0.86, skin));
	for (let i = 0; i < 4; i++)
		c.at(0, y, 0, ((i + 0.5) * Math.PI) / 2, () => {
			const roll: V2[] = [
				[r * 0.24, -r * 0.13],
				[r * 0.24, r * 0.13]
			];
			c.at(0, head * 0.76, r * 1.72, Math.PI / 2, () => {
				lying(c, roll, skin, 8);
				for (const s of [0, Math.PI]) c.at(0, 0, 0, s, () => lathe2(c, r * 0.24, r * 0.13, skin));
			});
			c.flat(
				[
					[-r * 0.12, head * 0.42, r * 1.1],
					[r * 0.12, head * 0.42, r * 1.1],
					[r * 0.13, head * 0.84, r * 1.72],
					[-r * 0.13, head * 0.84, r * 1.72]
				],
				skin
			);
		});
	// Seen from below the slab is a square whose sides are drawn in.
	const ring: V2[] = [0, 1, 2, 3].flatMap((i): V2[] => {
		const a = (i * Math.PI) / 2;
		const turn = ([u, v]: V2): V2 => [
			u * Math.cos(a) - v * Math.sin(a),
			u * Math.sin(a) + v * Math.cos(a)
		];
		return (
			[
				[-wide * 0.98, wide * 1.1],
				[0, wide * 0.84],
				[wide * 0.98, wide * 1.1]
			] as V2[]
		)
			.map(turn)
			.reverse();
	});
	moulding(
		c,
		ring.reverse(),
		y + head * 0.86,
		[
			[-r * 0.1, 0],
			[0, head * 0.05],
			[0, head * 0.14]
		],
		skin
	);
	c.flat(ring.map(([u, v]): V3 => [u, y + head * 0.87, v]).reverse(), skin);
}

/** The flat end of a roll. */
function lathe2(c: Clay, r: number, z: number, skin: Skin): void {
	c.flat(
		Array.from({ length: 8 }, (_, i): V3 => {
			const a = (i / 8) * Math.PI * 2;
			return [Math.cos(a) * r, Math.sin(a) * r, z];
		}),
		skin
	);
}

/** The roll along the ridge of a `pediment`: its two slopes leave a gap a hand wide between them. */
export function crest(
	c: Clay,
	[x, y]: V2,
	half: number,
	rise: number,
	[back, front]: V2,
	skin: Skin
): void {
	const t = Math.min(rise * 0.2, 0.9);
	const long = Math.hypot(half, rise);
	const top = y + rise + t * ((0.5 * rise * rise) / half / long + half / long);
	box(c, [x, top - 0.22, (back + front) / 2], [0.42, 0.3, front - back], skin, 'down');
}
