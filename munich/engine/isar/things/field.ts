// Draws things where they lie: each kind once in full close by, once plainer down the path, and all
// kinds together as small blocks in the distance. Chosen anew only when the eye has moved.
import {
	BoxGeometry,
	BufferAttribute,
	type BufferGeometry,
	Color,
	DynamicDrawUsage,
	Euler,
	Group,
	InstancedMesh,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	Vector3
} from 'three';
import type { Frame } from '../../part';
import { made } from '../../render/queue';
import { weathered } from '../../surface';
import { fullness } from './air';
import { KINDS, type KindName, type Thing } from './kinds';

/** Metres the eye moves before things are chosen anew. */
const MOVE = 4;
const NAMES = Object.keys(KINDS) as KindName[];

/** One material for everything: colours and roughness come with the corners, a lamp's glass glows. */
export function stuff(): MeshStandardMaterial {
	const own = weathered(new MeshStandardMaterial({ vertexColors: true, roughness: 1 }), {
		soak: 0.3,
		head: 'varying vec2 vLook;',
		colour: /* glsl */ `
			float own_ = cityNoise(vCity.xz * 9.0 + vCity.y * 7.0) * 0.6 + cityNoise(vCity.xz * 41.0 + vCity.y * 37.0) * 0.4;
			diffuseColor.rgb *= 0.8 + 0.4 * own_;`,
		rough: 'roughnessFactor = min(vLook.x, 1.0);',
		glow: 'if (vLook.x > 1.5) totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * 7.0 * uNight;'
	});
	const weather = own.onBeforeCompile;
	own.onBeforeCompile = (shader, renderer) => {
		weather.call(own, shader, renderer);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec2 aLook;\nvarying vec2 vLook;')
			.replace(
				'#include <color_vertex>',
				/* glsl */ `vLook = aLook;
				vColor = vec4(color.rgb, 1.0);
				#ifdef USE_INSTANCING_COLOR
					vColor.rgb *= mix(vec3(1.0), instanceColor, aLook.y);
				#endif`
			);
	};
	own.customProgramCacheKey = () => 'things by the river';
	return own;
}

type Row = { mesh: InstancedMesh; most: number };
type Moulds = Map<KindName, readonly [near: BufferGeometry, plain: BufferGeometry]>;

function rowOf(name: string, shape: BufferGeometry, look: MeshStandardMaterial, most: number): Row {
	const mesh = new InstancedMesh(shape, look, most);
	mesh.name = name;
	mesh.instanceMatrix.setUsage(DynamicDrawUsage);
	mesh.setColorAt(0, new Color());
	mesh.instanceColor!.setUsage(DynamicDrawUsage);
	mesh.frustumCulled = false;
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.count = 0;
	mesh.visible = false;
	return { mesh, most };
}

/** A block with the corner colours the material expects; its middle is at its foot. */
function lump(): BufferGeometry {
	const g = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0).toNonIndexed();
	const n = g.getAttribute('position').count;
	g.setAttribute('color', new BufferAttribute(new Float32Array(n * 3).fill(1), 3));
	const look = new Float32Array(n * 2);
	for (let i = 0; i < n; i++) look.set([0.85, 1], i * 2);
	g.setAttribute('aLook', new BufferAttribute(look, 2));
	return g;
}

/** Moulds what a list asks for, one kind after the other. */
function* moulds(list: readonly Thing[]): Generator<void, Moulds> {
	const [out, used] = [new Map() as Moulds, new Set(list.map((t) => t.kind))];
	for (const name of NAMES) {
		if (!used.has(name)) continue;
		const near = KINDS[name].make(true).geometry();
		yield;
		out.set(name, [near, KINDS[name].make(false).geometry()]);
		yield;
	}
	return out;
}

export class Things {
	readonly object = new Group();
	private readonly look = stuff();
	private readonly rows = new Map<KindName, readonly [near: Row, plain: Row]>();
	private readonly far: Row;
	private readonly last = new Vector3(Infinity, 0, 0);
	private full = -1;
	private readonly m = new Matrix4();
	private readonly q = new Quaternion();
	private readonly e = new Euler(0, 0, 0, 'YXZ');
	private readonly at = new Vector3();
	private readonly size = new Vector3();
	private readonly tint = new Color();

	/** The same in pieces, for a picture that is running already. */
	static *laid(list: readonly Thing[]): Generator<void, Things> {
		return new Things(list, yield* moulds(list));
	}

	constructor(
		readonly list: readonly Thing[],
		shapes = made(moulds(list))
	) {
		this.object.name = 'things by the river';
		for (const [name, [fine, rough]] of shapes) {
			const { most } = KINDS[name];
			const near = rowOf(`${name} near`, fine, this.look, most[0]);
			const plain = rowOf(name, rough, this.look, most[1]);
			this.rows.set(name, [near, plain]);
			this.object.add(near.mesh, plain.mesh);
		}
		this.far = rowOf('things far away', lump(), this.look, 900);
		this.far.mesh.castShadow = false;
		this.object.add(this.far.mesh);
	}

	update({ camera, air, above }: Pick<Frame, 'camera' | 'air' | 'above'>): void {
		const eye = camera.position;
		const full = Math.round(fullness(air) * 24) / 24;
		if (eye.distanceTo(this.last) < MOVE && full === this.full) return;
		this.last.copy(eye);
		this.full = full;
		const rows = [...this.rows.values()].flat();
		for (const { mesh } of [...rows, this.far]) mesh.count = 0;
		if (above < 500)
			for (const thing of this.list) {
				if (thing.brought !== undefined && thing.brought >= full) continue;
				const { reach } = KINDS[thing.kind];
				const off = Math.hypot(thing.x - eye.x, thing.y - eye.y, thing.z - eye.z);
				if (off > reach[2]) continue;
				const [near, plain] = this.rows.get(thing.kind)!;
				if (off < reach[0] && this.lay(near, thing)) continue;
				if (off < reach[1] && this.lay(plain, thing)) continue;
				this.lay(this.far, thing, true);
			}
		for (const { mesh } of [...rows, this.far]) {
			mesh.visible = mesh.count > 0;
			mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
		}
	}

	private lay({ mesh, most }: Row, thing: Thing, lump = false): boolean {
		if (mesh.count >= most) return false;
		const { x, y, z, turn = 0, lean = 0, tip = 0, size = 1, tint = 0xffffff } = thing;
		// A bicycle runs along x, everything else looks along z: sideways is not the same for both.
		const [over, side] = thing.kind === 'bike' ? [lean, tip] : [tip, lean];
		this.q.setFromEuler(this.e.set(over, turn, side));
		this.at.set(x, y, z);
		this.tint.set(tint);
		if (lump) {
			const { bulk, colour } = KINDS[thing.kind];
			this.size.set(bulk[0], bulk[1], bulk[2]).multiplyScalar(size);
			if (colour !== null) this.tint.set(colour);
		} else {
			const wide = thing.wide ?? 1;
			this.size.set(size * wide, size, size);
		}
		mesh.setMatrixAt(mesh.count, this.m.compose(this.at, this.q, this.size));
		mesh.setColorAt(mesh.count++, this.tint);
		return true;
	}

	dispose(): void {
		for (const { mesh } of [...[...this.rows.values()].flat(), this.far]) {
			mesh.geometry.dispose();
			mesh.dispose();
		}
		this.look.dispose();
	}
}
