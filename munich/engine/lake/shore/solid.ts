// Small solid shapes put together into one: boxes and turned rods, each vertex with the number of
// the stuff it is made of. For benches, lamps, posts and piers.
import { BoxGeometry, BufferAttribute, BufferGeometry, LatheGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** What a part is made of; the material of furniture.ts knows these numbers. */
export const STUFF = { wood: 0, iron: 1, glow: 2, tin: 3, rope: 4 } as const;
export type Stuff = keyof typeof STUFF;
type V3 = readonly [number, number, number];

const marked = (geometry: BufferGeometry, stuff: Stuff): BufferGeometry => {
	const flat = geometry.index ? geometry.toNonIndexed() : geometry;
	flat.deleteAttribute('uv');
	const n = flat.getAttribute('position').count;
	flat.setAttribute('stuff', new BufferAttribute(new Float32Array(n).fill(STUFF[stuff]), 1));
	return flat;
};

/** A box by its size and middle, leaning around x (radians) and turned around y. */
export function box(stuff: Stuff, size: V3, at: V3, lean = 0, turn = 0): BufferGeometry {
	const g = new BoxGeometry(...size);
	return marked(
		g
			.rotateX(lean)
			.rotateY(turn)
			.translate(...at),
		stuff
	);
}

/** A turned rod standing at a place: pairs of radius and height, from the foot up. */
export function rod(
	stuff: Stuff,
	outline: readonly (readonly [radius: number, height: number])[],
	at: V3 = [0, 0, 0],
	sides = 10
): BufferGeometry {
	const g = new LatheGeometry(
		outline.map(([r, h]) => new Vector2(r, h)),
		sides
	);
	return marked(g.translate(...at), stuff);
}

/** A bar between two places. */
export function bar(stuff: Stuff, from: V3, to: V3, thick: number, deep = thick): BufferGeometry {
	const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
	const flat = Math.hypot(dx, dz);
	const g = new BoxGeometry(thick, deep, Math.hypot(flat, dy));
	g.rotateX(-Math.atan2(dy, flat)).rotateY(Math.atan2(dx, dz));
	const middle = [0, 1, 2].map((k) => (from[k]! + to[k]!) / 2) as unknown as V3;
	return marked(g.translate(...middle), stuff);
}

export function joined(parts: BufferGeometry[]): BufferGeometry {
	const whole = mergeGeometries(parts);
	for (const part of parts) part.dispose();
	return whole;
}

/** Lines as round wood that gets thinner to its end; with normals and places on the bark. */
export function taper(lines: [at: V3[], thick: number][], sides = 6): BufferGeometry {
	const [position, normal, uv, index] = [[], [], [], []] as [
		number[],
		number[],
		number[],
		number[]
	];
	for (const [at, thick] of lines) {
		const first = position.length / 3;
		at.forEach((p, i) => {
			const [a, b] = [at[Math.max(i - 1, 0)]!, at[Math.min(i + 1, at.length - 1)]!];
			const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
			const flat = Math.hypot(dx, dz) || 1;
			const r = thick * (1 - 0.8 * (i / (at.length - 1)));
			for (let s = 0; s <= sides; s++) {
				const w = (s / sides) * Math.PI * 2;
				const n: V3 = [(-dz / flat) * Math.cos(w), Math.sin(w), (dx / flat) * Math.cos(w)];
				position.push(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r);
				normal.push(...n);
				uv.push(s / sides, i * 0.3);
				if (!i || !s) continue;
				const k = first + i * (sides + 1) + s;
				index.push(k - sides - 2, k - 1, k, k - sides - 2, k, k - sides - 1);
			}
		});
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
	geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
	geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
	geometry.setIndex(index);
	return geometry;
}
