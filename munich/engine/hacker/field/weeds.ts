// What grows between the tracks: tufts of dry grass, goldenrod and young birches in the ballast.
// Only what grows round the eye is looked for and drawn.
import {
	BufferAttribute,
	BufferGeometry,
	Color,
	DynamicDrawUsage,
	InstancedMesh,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	Vector3
} from 'three';
import type { HeightAt } from '../../../city/height';
import type { Season } from '../../../film/types';
import type { Frame } from '../../part';
import { chance } from '../../people/random';
import { weathered } from '../../surface';
import type { Net } from './net';
import { BALLAST } from './tracks';

/** Metres up to which tufts are drawn, and the most of them at once. */
const SEEN = 62;
const MOST = 4200;
const CELL = 14;
/** x, z, height over the ground, size, turn, kind of shade: numbers of one tuft. */
const SIZE = 6;

/** A tuft one metre high: narrow blades that lean out from one foot. */
function tuft(): BufferGeometry {
	const [at, normal, bend, index]: [number[], number[], number[], number[]] = [[], [], [], []];
	const blades = 20;
	for (let i = 0; i < blades; i++) {
		const turn = i * 2.4 + chance(i, 1);
		const [c, s] = [Math.cos(turn), Math.sin(turn)];
		const high = 0.32 + 0.68 * chance(i, 2) ** 1.4;
		const out = 0.1 + 0.62 * chance(i, 3) ** 1.3;
		const foot = 0.14 * chance(i, 4);
		const wide = 0.006 + 0.009 * chance(i, 5);
		const first = at.length / 3;
		for (const [u, w] of [
			[0, 1],
			[0.5, 0.85],
			[1, 0.1]
		] as const)
			for (const side of [-1, 1]) {
				const r = foot + out * u * u;
				at.push(
					c * r - s * side * wide * w,
					high * u * (1 - (0.1 + 0.4 * out) * u),
					s * r + c * side * wide * w
				);
				normal.push(-c * 0.5, 0.85, -s * 0.5);
				bend.push(u);
			}
		index.push(first, first + 1, first + 3, first, first + 3, first + 2);
		index.push(first + 2, first + 3, first + 5);
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
	g.setAttribute('bend', new BufferAttribute(new Float32Array(bend), 1));
	g.setIndex(index);
	return g;
}

const patchy = (x: number, z: number): number => {
	const at = (u: number, v: number) => chance(u * 7349 + v, 91);
	const [u, v] = [Math.floor(x / 9), Math.floor(z / 9)];
	const [f, g] = [x / 9 - u, z / 9 - v];
	const mix = (a: number, b: number, t: number) => a + (b - a) * t * t * (3 - 2 * t);
	return mix(mix(at(u, v), at(u + 1, v), f), mix(at(u, v + 1), at(u + 1, v + 1), f), g);
};

const key = (u: number, v: number): number => u * 100_000 + v;
/** Metres from the middle of a track where the first tuft can stand, and the last. */
const [FROM, UPTO] = [1.72, 4.8];
/** Seeds that fall on a square metre; few of them grow. */
const SOWN = 9;

/** Says for every spot between the tracks what grows there; a square is asked when one comes near. */
export class Soil {
	constructor(
		private readonly net: Net,
		private readonly land: HeightAt
	) {}

	/** The tufts of one square of the city, six numbers each. */
	grow(u: number, v: number): number[] {
		const out: number[] = [];
		const first = u * 7919 + v * 104_729;
		for (let k = 0; k < CELL * CELL * SOWN; k++) {
			const seed = first + k * 13;
			const [x, z] = [(u + chance(seed, 1)) * CELL, (v + chance(seed, 2)) * CELL];
			const here = patchy(x, z);
			if (here < 0.38 || chance(seed, 4) > ((here - 0.38) * 1.75) ** 1.5) continue;
			const off = this.net.near(x, z);
			if (off < FROM || off > UPTO) continue;
			const tall = chance(seed, 6) > 0.99 ? 0.5 * chance(seed, 9) : 0;
			const size = 0.06 + 0.26 * chance(seed, 5) ** 2.4 * (0.4 + here) + tall;
			const y = this.land(x, z) + BALLAST - 0.02;
			out.push(x, y, z, size, chance(seed, 7) * 6.28, chance(seed, 8));
		}
		return out;
	}
}

/** Fresh and dry, by season. */
const GREEN: Record<Season, [number, number]> = {
	spring: [0x5c7a2c, 0x86904a],
	summer: [0x56702c, 0xa8975a],
	autumn: [0x7a7434, 0xa3834a],
	winter: [0x7d7052, 0x8f8161]
};

export class Weeds {
	readonly object: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
	private readonly soil: Soil;
	private readonly cells = new Map<number, number[]>();
	private missing: [number, number][] = [];
	private readonly at = new Vector3(1e9, 0, 0);
	private season: Season = 'summer';

	constructor(net: Net, land: HeightAt) {
		this.soil = new Soil(net, land);
		const m = weathered(new MeshStandardMaterial({ roughness: 0.9, side: 2 }), {
			...{ soak: 0.2, film: 0, snow: true, head: 'varying float vBend;' },
			colour: 'diffuseColor.rgb *= 0.35 + 0.85 * vBend;'
		});
		const before = m.onBeforeCompile;
		m.onBeforeCompile = (shader, gl) => {
			before.call(m, shader, gl);
			shader.vertexShader = shader.vertexShader
				.replace(
					'#include <common>',
					'#include <common>\nattribute float bend;\nvarying float vBend;\nuniform float uTime;'
				)
				.replace(
					'#include <begin_vertex>',
					`#include <begin_vertex>
					vBend = bend;
					vec3 root = instanceMatrix[3].xyz;
					transformed.xz += bend * bend * 0.06 * vec2(sin(uTime * 1.7 + root.x), cos(uTime * 1.3 + root.z));`
				);
		};
		const key = m.customProgramCacheKey();
		m.customProgramCacheKey = () => `weeds ${key}`;
		this.object = new InstancedMesh(tuft(), m, MOST);
		this.object.name = 'weeds in the ballast';
		this.object.instanceMatrix.setUsage(DynamicDrawUsage);
		this.object.setColorAt(0, new Color(1, 1, 1));
		this.object.frustumCulled = false;
		this.object.matrixAutoUpdate = false;
		this.object.receiveShadow = true;
		this.object.count = 0;
	}

	update({ camera, air, above, dt }: Frame): void {
		const eye = camera.position;
		this.object.visible = above < 40;
		if (!this.object.visible) return;
		const still =
			air.season === this.season && Math.hypot(eye.x - this.at.x, eye.z - this.at.z) < 7;
		if (still && !this.missing.length) return;
		if (!still) {
			this.at.copy(eye);
			this.season = air.season;
			this.missing = this.squares().filter(([u, v]) => !this.cells.has(key(u, v)));
		}
		// New squares lie at the rim; two a frame are quick enough, a film gets all of them at once.
		for (const [u, v] of this.missing.splice(0, dt ? 2 : Infinity))
			this.cells.set(key(u, v), this.soil.grow(u, v));
		if (!this.missing.length || !still) this.fill();
	}

	/** The squares round the eye, the nearest first. */
	private squares(): [number, number][] {
		const reach = Math.ceil(SEEN / CELL);
		const [u, v] = [Math.floor(this.at.x / CELL), Math.floor(this.at.z / CELL)];
		const out: [number, number][] = [];
		for (let du = -reach; du <= reach; du++)
			for (let dv = -reach; dv <= reach; dv++)
				if (Math.hypot(du, dv) < reach + 0.8) out.push([u + du, v + dv]);
		return out.sort((a, b) => Math.hypot(a[0] - u, a[1] - v) - Math.hypot(b[0] - u, b[1] - v));
	}

	private fill(): void {
		const { object, at } = this;
		const [fresh, dry] = GREEN[this.season].map((hex) => new Color(hex)) as [Color, Color];
		const [m, q, p, s, c] = [
			new Matrix4(),
			new Quaternion(),
			new Vector3(),
			new Vector3(),
			new Color()
		];
		const up = new Vector3(0, 1, 0);
		let n = 0;
		for (const [u, v] of this.squares()) {
			const list = this.cells.get(key(u, v)) ?? [];
			for (let i = 0; i < list.length && n < MOST; i += SIZE) {
				const [x, y, z, size, turn, shade] = list.slice(i, i + SIZE) as [
					...[number, number, number],
					...[number, number, number]
				];
				const far = Math.hypot(x - at.x, z - at.z);
				// Towards the rim they shrink into the ground, so none of them pops up.
				const grown = size * Math.min(Math.max((SEEN - far) / 18, 0), 1);
				// What would cover hardly a pixel is left out.
				if (grown < 0.03 || size < far * 0.0045) continue;
				m.compose(
					p.set(x, y, z),
					q.setFromAxisAngle(up, turn),
					s.set(grown * 1.2, grown, grown * 1.2)
				);
				object.setMatrixAt(n, m);
				object.setColorAt(n++, c.copy(fresh).lerp(dry, shade));
			}
		}
		object.count = n;
		object.instanceMatrix.needsUpdate = true;
		object.instanceColor!.needsUpdate = true;
	}

	dispose(): void {
		this.object.geometry.dispose();
		this.object.material.dispose();
		this.object.dispose();
	}
}
