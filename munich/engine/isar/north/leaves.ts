// What grows under the trees, as shapes: a clump of ground elder or ivy on its stalks, and a shrub of
// bent stems with side twigs. Every leaf grows out of a stalk or a twig and stays on it whatever its
// size. One leaf here is a whole spray: the card cuts its leaflets (leafage.ts). All shapes are one
// metre high and wide and are stretched where they stand.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { dice } from '../../water/pictures';

/** Corners with their normals; for each: how far up it is, which leaf it is, and 1 for wood. Then the
 * place where its leaf grows, from which the card stretches it, and how near a corner is to the
 * leaf's side and to its tip, from which the card cuts the outline. */
class Shape {
	private readonly at: number[] = [];
	private readonly up: number[] = [];
	private readonly leaf: number[] = [];
	private readonly root: number[] = [];
	private readonly cut: number[] = [];

	corner(
		p: Vector3,
		n: Vector3,
		leaf: readonly [number, number, number],
		m: Vector3,
		cut: readonly [number, number] = [0, 0.5]
	): void {
		this.cut.push(...cut);
		this.at.push(p.x, p.y, p.z);
		this.up.push(n.x, n.y, n.z);
		this.leaf.push(...leaf);
		this.root.push(m.x, m.y, m.z);
	}

	/** One leaf from its stalk on: two halves that stand up from the rib like an open book. */
	blade(
		root: Vector3,
		along: Vector3,
		wide: number,
		out: Vector3,
		high: number,
		pick: number
	): void {
		const side = new Vector3(-along.z, 0, along.x).normalize().multiplyScalar(wide / 2);
		const mid = root.clone().addScaledVector(along, 0.42);
		const tip = root.clone().add(along);
		const flat = new Vector3().crossVectors(along, side).normalize();
		if (flat.y < 0) flat.negate();
		for (const s of [-1, 1]) {
			const edge = mid.clone().addScaledVector(side, s);
			edge.y += wide * 0.1;
			// Lit half as the round plant they make up, half each leaf for itself.
			const n = flat
				.clone()
				.addScaledVector(side, -s * 3)
				.normalize()
				.add(out)
				.normalize();
			const [r, e, t] = [
				[root, [0, 0]],
				[edge, [1, 0]],
				[tip, [0, 1]]
			] as const;
			for (const [v, cut] of s < 0 ? [r, t, e] : [r, e, t])
				this.corner(v, n, [high, pick, 0], root, cut);
		}
	}

	/** A thin rod, three-sided, from one point to the next. */
	rod(a: Vector3, b: Vector3, thick: readonly [number, number], pick: number): void {
		for (let k = 0; k < 3; k++) {
			const [p, q] = [k * 2.094, (k + 1) * 2.094].map(
				(w) => new Vector3(Math.cos(w), 0, Math.sin(w))
			) as [Vector3, Vector3];
			const n = p.clone().add(q).normalize();
			const at = (v: Vector3, w: Vector3, r: number) => v.clone().addScaledVector(w, r);
			const [a0, a1] = [at(a, p, thick[0]), at(a, q, thick[0])];
			const [b0, b1] = [at(b, p, thick[1]), at(b, q, thick[1])];
			for (const v of [a0, b0, a1, a1, b0, b1]) this.corner(v, n, [v.y, pick, 1], v);
		}
	}

	/** A stalk as thin as a blade of grass: one face, wide at its foot, a point where the leaf is. */
	stalk(a: Vector3, b: Vector3, wide: number, pick: number): void {
		const side = new Vector3(-(b.z - a.z), 0, b.x - a.x).normalize().multiplyScalar(wide / 2);
		const n = new Vector3(b.x, 0.6, b.z).normalize();
		for (const v of [a.clone().sub(side), a.clone().add(side), b])
			this.corner(v, n, [v.y, pick, 1], v);
	}

	geometry(): BufferGeometry {
		const g = new BufferGeometry();
		const put = (name: string, from: number[], size: number) =>
			g.setAttribute(name, new BufferAttribute(new Float32Array(from), size));
		put('position', this.at, 3);
		put('normal', this.up, 3);
		put('aLeaf', this.leaf, 3);
		put('aRoot', this.root, 3);
		put('aCut', this.cut, 2);
		return g;
	}
}

/** A clump of herbs: `many` broad leaves on a low dome, each `long` metres, near the eye
 * each on its own stalk. */
export function clump(many: number, long: number, stalks = true): BufferGeometry {
	const roll = dice(31);
	const out = new Shape();
	for (let i = 0; i < many; i++) {
		const [turn, r] = [i * 2.39996 + roll(), 0.58 * Math.sqrt((i + roll()) / many)];
		const dome = 1 - 1.7 * r * r;
		const high = dome * (0.3 + 0.7 * roll());
		const root = new Vector3(Math.cos(turn) * r, high, Math.sin(turn) * r);
		const way = turn + (roll() - 0.5) * 2.6;
		const along = new Vector3(Math.cos(way), 0.35 - 0.9 * roll(), Math.sin(way));
		along.normalize().multiplyScalar(long * (0.65 + 0.7 * roll()));
		const round = new Vector3(root.x * 0.9, 0.8, root.z * 0.9);
		out.blade(root, along, along.length() * (1 + 0.35 * roll()), round, high, roll());
		if (stalks) out.stalk(new Vector3(root.x * 0.55, 0, root.z * 0.55), root, 0.009, roll());
	}
	return out.geometry();
}

/** Which way a twig leaves its stem: `lean` from it, turned round it by `turn`. */
function aside(stem: Vector3, lean: number, turn: number): Vector3 {
	const side = new Vector3(-stem.z, 0.001, stem.x).normalize();
	const other = new Vector3().crossVectors(stem, side);
	return stem
		.clone()
		.multiplyScalar(Math.cos(lean))
		.addScaledVector(side, Math.cos(turn) * Math.sin(lean))
		.addScaledVector(other, Math.sin(turn) * Math.sin(lean))
		.normalize();
}

/** Sprays along a piece of wood from `from` to its end, one left, one right, and one at its tip. */
function leafed(
	out: Shape,
	on: (t: number) => Vector3,
	from: number,
	many: number,
	long: number,
	roll: () => number
): void {
	const spin = roll() * 6.283;
	for (let k = 0; k < many; k++) {
		const t = Math.min(from + ((1 - from) * (k + 0.3 + 0.7 * roll())) / many, 1);
		const root = on(t);
		const wood = on(t).sub(on(Math.max(t - 0.1, 0)));
		const last = k === many - 1;
		const lean = last ? 0.2 : 0.75 + 0.4 * roll();
		const along = aside(wood.normalize(), lean, spin + k * Math.PI + 0.9 * roll());
		// A spray hangs from its own weight.
		along.y -= 0.35 + 0.3 * roll();
		along.normalize().multiplyScalar(long * (0.7 + 0.6 * roll()));
		const round = new Vector3(root.x * 1.3, root.y * 0.7 + 0.15, root.z * 1.3);
		const wide = along.length() * (0.9 + 0.25 * roll());
		out.blade(root, along, wide, round, root.y, roll());
	}
}

/** A shrub: `stems` from one root, bowed in `parts` pieces, side twigs along each of them, and
 * `each` sprays of leaves on every stem and its twigs, each `long` metres. */
export function shrub(stems: number, each: number, long: number, parts = 4): BufferGeometry {
	const roll = dice(47);
	const out = new Shape();
	const twigs = parts > 1 ? 5 : 0;
	const own = Math.round(each * (twigs ? 0.26 : 1));
	for (let i = 0; i < stems; i++) {
		const turn = i * 2.39996 + roll() * 0.8;
		const lean = 0.1 + 0.66 * Math.sqrt((i + roll()) / stems);
		const tall = (0.66 + 0.4 * roll()) * (1 - 0.4 * lean * lean);
		const foot = 0.09 * roll();
		// Bowed outwards by its leaves, and nowhere quite straight.
		const [bow, sway, wave] = [0.5 + 0.9 * roll(), 0.05 * (roll() - 0.5), 5 + 4 * roll()];
		const on = (t: number) => {
			const off = foot + lean * t ** (1 + bow * 0.6) * 0.78;
			const bent = sway * Math.sin(t * wave) + 0.12 * (bow - 0.9) * t * t;
			return new Vector3(
				Math.cos(turn) * off - Math.sin(turn) * bent,
				tall * (t - 0.24 * bow * lean * t * t),
				Math.sin(turn) * off + Math.cos(turn) * bent
			);
		};
		const pick = roll();
		const thick = (t: number) => 0.0062 - 0.005 * t;
		for (let k = 0; k < parts; k++) {
			const [t, u] = [k / parts, (k + 1) / parts];
			out.rod(on(t), on(u), [thick(t), thick(u)], pick);
		}
		leafed(out, on, twigs ? 0.45 : 0.12, own, long, roll);
		for (let k = 0; k < twigs; k++) {
			const t = 0.16 + (0.72 * (k + roll())) / twigs;
			const [from, wood] = [
				on(t),
				on(t + 0.05)
					.sub(on(t))
					.normalize()
			];
			const to = aside(wood, 0.55 + 0.5 * roll(), k * 2.4 + roll());
			const far = (0.2 + 0.16 * roll()) * (1.15 - 0.5 * t);
			const twig = (u: number) =>
				from
					.clone()
					.addScaledVector(to, far * u)
					.add(new Vector3(0, (0.3 * u - 0.35 * u * u) * far, 0));
			out.rod(from, twig(0.55), [thick(t) * 0.55, 0.0013], pick);
			out.rod(twig(0.55), twig(1), [0.0013, 0.0007], pick);
			leafed(out, twig, 0.25, Math.round((each - own) / twigs), long, roll);
		}
	}
	return out.geometry();
}
