// What one sees under water: the bed with its gravel and larger stones, nets of light that wander
// over it, the bright rippled skin overhead, and bubbles. The city draws its water as one closed
// sheet and has nothing below, so this is laid out around the eye, and only while it is needed.
import {
	BufferAttribute,
	BufferGeometry,
	DoubleSide,
	DynamicDrawUsage,
	Group,
	InstancedMesh,
	Matrix4,
	Mesh,
	PlaneGeometry,
	Points,
	Quaternion,
	ShaderMaterial,
	Vector2,
	Vector3
} from 'three';
import { chanceAt } from '../../../people/random';
import { sky } from '../../../sky/uniforms';
import { shared } from '../../../surface';
import type { WaterUniforms } from '../../../water/material';
import { rock } from '../../../water/stones';
import type { Waters } from '../waters';
import { AIR, BED, ROCK, ROOF, SPECK } from './shaders';

/** Metres of bed laid out around the eye, and between its points. */
const WIDE = 26;
const STEP = 0.5;
const SIDE = WIDE / STEP + 1;
/** Metres the eye moves before the bed is laid anew. */
const MOVES = 3;
/** Larger stones on the bed, each in a cell of the city, so they lie there on every visit. */
const CELL = 0.8;
const STONES = 520;
const BUBBLES = 90;
/** What every river carries: specks that hang in the light close to the eye. */
const SPECKS = 260;

export class Below {
	readonly object = new Group();
	private readonly bed: Mesh<BufferGeometry, ShaderMaterial>;
	private readonly rocks: InstancedMesh;
	private readonly roof: Mesh<BufferGeometry, ShaderMaterial>;
	private readonly air: Points<BufferGeometry, ShaderMaterial>;
	private readonly specks: Points<BufferGeometry, ShaderMaterial>;
	private readonly own = {
		uLevel: { value: 0 },
		uMud: { value: 0 },
		uRun: { value: new Vector2() },
		uHigh: { value: 700 },
		uOwnLight: { value: new Vector3() }
	};
	private readonly middle = { x: Number.NaN, z: Number.NaN };
	private blown = 0;

	constructor(
		private readonly waters: Waters,
		water: WaterUniforms
	) {
		const { uTime } = shared;
		const { tRipple, tPebble, tPebbleShape } = water;
		const uniforms = {
			...{ uTime, tRipple, tPebble, tPebbleShape, uSkyMap: sky.uSkyMap, uSunDir: sky.uSunDir },
			...{ uLightDir: sky.uLightDir, uShine: sky.uShine, uLand: sky.uLand },
			...this.own
		};
		const made = (shader: { vertexShader: string; fragmentShader: string }, more = {}) =>
			new ShaderMaterial({ ...shader, uniforms, toneMapped: false, ...more });
		const ground = new PlaneGeometry(WIDE, WIDE, SIDE - 1, SIDE - 1).rotateX(-Math.PI / 2);
		(ground.getAttribute('position') as BufferAttribute).setUsage(DynamicDrawUsage);
		(ground.getAttribute('normal') as BufferAttribute).setUsage(DynamicDrawUsage);
		this.bed = new Mesh(ground, made(BED));
		this.rocks = new InstancedMesh(rock(2, 5), made(ROCK), STONES);
		this.rocks.instanceMatrix.setUsage(DynamicDrawUsage);
		const lid = new PlaneGeometry(90, 90, 1, 1).rotateX(Math.PI / 2);
		this.roof = new Mesh(lid, made(ROOF, { side: DoubleSide }));
		const air = new BufferGeometry();
		air.setAttribute('position', new BufferAttribute(new Float32Array(BUBBLES * 3), 3));
		const born = new BufferAttribute(new Float32Array(BUBBLES * 4).fill(-99), 4);
		air.setAttribute('born', born.setUsage(DynamicDrawUsage));
		this.air = new Points(air, made(AIR, { transparent: true, depthWrite: false }));
		const dust = new BufferGeometry();
		const lies = Float32Array.from({ length: SPECKS * 3 }, (_, i) => chanceAt(i, 7, 5));
		dust.setAttribute('position', new BufferAttribute(lies, 3));
		this.specks = new Points(dust, made(SPECK, { transparent: true, depthWrite: false }));
		this.object.add(this.bed, this.rocks, this.roof, this.air, this.specks);
		for (const child of this.object.children) child.frustumCulled = false;
		this.object.name = 'under water';
		this.object.visible = false;
	}

	/** Air from the mouth, or what a jump takes down with it. */
	blow(x: number, y: number, z: number, time: number, many: number, wide = 0.1): void {
		const born = this.air.geometry.getAttribute('born') as BufferAttribute;
		for (let i = 0; i < many; i++) {
			const k = this.blown++ % BUBBLES;
			const roll = (n: number) => Math.random() * n - n / 2;
			born.setXYZW(
				k,
				x + roll(wide * 2),
				y + roll(wide),
				z + roll(wide * 2),
				time + Math.random() * 0.4
			);
		}
		born.needsUpdate = true;
	}

	update(
		eye: Vector3,
		level: number,
		drift: Vector2,
		still: number,
		light: Vector3,
		high: number
	): void {
		const { own, middle } = this;
		own.uLevel.value = level;
		own.uMud.value = still;
		own.uRun.value.copy(drift);
		own.uOwnLight.value.copy(light);
		own.uHigh.value = high;
		this.roof.position.set(eye.x, level, eye.z);
		if (!(Math.hypot(eye.x - middle.x, eye.z - middle.z) < MOVES)) this.lay(eye.x, eye.z, level);
	}

	/** The bed around a place, on the city's own grid so that it does not swim along. */
	private lay(x: number, z: number, level: number): void {
		Object.assign(this.middle, { x, z });
		const [x0, z0] = [
			Math.round(x / STEP) * STEP - WIDE / 2,
			Math.round(z / STEP) * STEP - WIDE / 2
		];
		const { bed } = this.waters;
		const at = this.bed.geometry.getAttribute('position') as BufferAttribute;
		const up = this.bed.geometry.getAttribute('normal') as BufferAttribute;
		const high = new Float32Array(SIDE * SIDE);
		for (let j = 0, i = 0; j < SIDE; j++)
			for (let k = 0; k < SIDE; k++, i++) {
				const [px, pz] = [x0 + k * STEP, z0 + j * STEP];
				// Behind a wall or a steep bank the ground stands up like a wall itself.
				const y = Math.min(bed.ground(px, pz), level + 2.5);
				high[i] = y + (chanceAt(px, pz, 3) - 0.5) * 0.07;
				at.setXYZ(i, px, high[i]!, pz);
			}
		for (let j = 0, i = 0; j < SIDE; j++)
			for (let k = 0; k < SIDE; k++, i++) {
				const e = high[i + (k < SIDE - 1 ? 1 : 0)]! - high[i - (k ? 1 : 0)]!;
				const s = high[i + (j < SIDE - 1 ? SIDE : 0)]! - high[i - (j ? SIDE : 0)]!;
				const long = Math.hypot(e, 2 * STEP, s);
				up.setXYZ(i, -e / long, (2 * STEP) / long, -s / long);
			}
		at.needsUpdate = up.needsUpdate = true;
		this.strew(x, z, level);
	}

	private strew(x: number, z: number, level: number): void {
		const { rocks, waters } = this;
		const reach = Math.floor(WIDE / 2 / CELL) - 2;
		const [cx, cz] = [Math.round(x / CELL), Math.round(z / CELL)];
		let n = 0;
		for (let j = -reach; j <= reach; j++)
			for (let i = -reach; i <= reach && n < STONES; i++) {
				const [u, v] = [(cx + i) * CELL, (cz + j) * CELL];
				const luck = chanceAt(u, v, 11);
				if (luck > 0.55 - 0.5 * this.own.uMud.value) continue;
				const [px, pz] = [u + chanceAt(u, v, 1) * CELL, v + chanceAt(u, v, 2) * CELL];
				const y = waters.bed.ground(px, pz);
				if (y > level - 0.1) continue;
				const size = 0.05 + 0.24 * chanceAt(u, v, 4) ** 4;
				turn.setFromAxisAngle(UP, chanceAt(u, v, 5) * 6.3);
				scale.set(size, size * (0.42 + 0.25 * luck), size * (0.65 + 0.3 * luck));
				at.set(px, y + size * 0.08, pz);
				rocks.setMatrixAt(n++, m.compose(at, turn, scale));
			}
		rocks.count = n;
		rocks.instanceMatrix.needsUpdate = true;
	}

	dispose(): void {
		for (const { geometry, material } of this.object.children as Mesh[]) {
			geometry.dispose();
			(material as ShaderMaterial).dispose();
		}
		this.rocks.dispose();
	}
}

const UP = new Vector3(0, 1, 0);
const m = new Matrix4();
const at = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
