// Spectators near enough to be bodies: skinned on the graphics card, clothed from the library, all
// in one drawing. Who they are is decided every frame from where the eye is.
import {
	type Camera,
	DoubleSide,
	Group,
	type IUniform,
	Matrix4,
	MeshStandardMaterial,
	Vector3
} from 'three';
import { also } from '../../lake/seehaus/skins';
import type { Quality } from '../../part';
import { CHUNK_HEAD, ChunkMesh } from '../../people/chunks';
import { graft, shadowOf } from '../../people/graft';
import type { Library } from '../../people/library';
import { LIGHT, RELIEF, ROUGH, SKIN } from '../../people/skin';
import { weathered } from '../../surface';
import { flood, floodlit } from '../build/flood';
import { FAN_VERTEX } from './fan.glsl';
import { COLOUR, GLOW, HEAD, PAINT_OF, PAINTED, shaved, UNDER_ROOF } from './paint.glsl';
import type { Table } from './table';

/** Metres up to which there are bodies, and how many of the nearest get the better models. */
export const REACH: Record<Quality, number> = { low: 11, medium: 20, high: 28 };
const MOST: Record<Quality, readonly [closest: number, fine: number, plain: number]> = {
	low: [1, 4, 24],
	medium: [3, 9, 50],
	high: [6, 16, 80]
};
/** Bodies at most: where people stand packed together the pictures begin sooner. */
const BODIES: Record<Quality, number> = { low: 90, medium: 380, high: 760 };
/** Metres up to which they throw shadows of their own, and how many of the nearest do. */
const SHADED = 14;
const SHADOWS: Record<Quality, number> = { low: 60, medium: 180, high: 320 };
/** Metres round the eye that stay empty. */
const LAP = 0.3;
const ROOM = 6000;
const BINS = 64;

const VERTEX = /* glsl */ `
${CHUNK_HEAD}
${FAN_VERTEX}
${PAINT_OF}
varying vec3 vTint;
varying vec3 vRest;
varying float vShade;
varying float vPaint;
varying float vSeed;
varying vec3 vUnder;
varying vec4 vLock;
varying vec3 vLimb;
varying vec4 vStand;
flat varying int vCode;
`;
const PLACED = /* glsl */ `
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x);
	Fan p = fanAt(id);
	vec3 place, turned;
	bodyAt(p, gazeOf(p), a, b, place, turned);
	placeNow = p.at + facing(place, p.heading);
	normalNow = facing(turned, p.heading);
`;

/** A weathered material of people in the light of this stadium. */
export function standing(m: MeshStandardMaterial): MeshStandardMaterial {
	return also(floodlit(m), 'crowd', (shader) => {
		Object.assign(shader.uniforms, flood);
		shader.fragmentShader = shader.fragmentShader
			// The masts' own code declares it too.
			.replace(/uniform float uFlood;\n(?=[\s\S]*uniform float uFlood;)/, '')
			.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${UNDER_ROOF}`);
	});
}

/** The distance within which there are at most so many, and never more than `far`. */
function within(bins: Uint16Array, most: number, far: number): number {
	let sum = 0;
	for (let b = 0; b < BINS; b++) if ((sum += bins[b]!) > most) return Math.min(b / 2, far);
	return far;
}

export class Near {
	readonly object = new Group();
	readonly bodies: ChunkMesh;
	readonly shadows: ChunkMesh;
	private readonly who = new Uint32Array(ROOM);
	private readonly off = new Float32Array(ROOM);
	private readonly bins = new Uint16Array(BINS + 1);
	/** The same for all round the eye, seen or not: those who throw shadows. */
	private readonly round = new Uint32Array(ROOM);
	private readonly away = new Float32Array(ROOM);
	private readonly rings = new Uint16Array(BINS + 1);
	private seen = 0;
	private about = 0;
	private readonly own = new Matrix4();
	private readonly eye = new Vector3();
	private readonly axes = [new Vector3(), new Vector3(), new Vector3()] as const;

	constructor(
		private readonly table: Table,
		private readonly library: Library,
		private readonly nearest: Uint16Array,
		private readonly shade: number,
		uniforms: Record<string, IUniform>
	) {
		const g = {
			...{ name: 'stadium crowd', uniforms, head: VERTEX, body: PLACED + PAINTED },
			...{ normal: RELIEF, light: LIGHT, clear: 0.05 }
		};
		const cloth = graft(
			weathered(new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide }), {
				...{ soak: 0.2, film: 0.6, snow: false, head: shaved(SKIN) + HEAD },
				...{ colour: COLOUR, rough: ROUGH, glow: GLOW }
			}),
			g
		);
		this.bodies = new ChunkMesh(standing(cloth), 16000);
		this.bodies.receiveShadow = true;
		this.shadows = new ChunkMesh(cloth, 1600).castOnly(shadowOf(g), 90);
		this.object.add(this.bodies, this.shadows);
	}

	/**
	 * `here` says whether somebody is there; `poles` are drawn at any distance. Answers how many
	 * metres the bodies reach: from there on the pictures take over.
	 */
	update(
		camera: Camera,
		parent: Matrix4,
		quality: Quality,
		here: (i: number) => boolean,
		walking: readonly number[],
		poles: readonly number[]
	): number {
		this.look(camera, parent);
		this.bodies.begin();
		this.shadows.begin();
		this.seen = this.about = 0;
		this.bins.fill(0);
		this.rings.fill(0);
		const reach = REACH[quality];
		const { x, y, z } = this.eye;
		for (const { from, to, min, max } of this.table.folk.cells) {
			if (x < min[0] - reach || x > max[0] + reach || z < min[2] - reach || z > max[2] + reach)
				continue;
			if (y < min[1] - reach || y > max[1] + reach) continue;
			for (let i = from; i < to; i++) if (here(i)) this.consider(i, camera, reach);
		}
		for (const i of walking) this.consider(i, camera, reach);
		const [closest, fine, plain] = MOST[quality].map((most, k) =>
			within(this.bins, most, [2.6, 7, 17][k]!)
		) as [number, number, number];
		const until = within(this.bins, BODIES[quality], reach);
		for (let k = 0; k < this.seen; k++) {
			const far = this.off[k]!;
			if (far < until)
				this.wear(this.who[k]!, far < closest ? 0 : far < fine ? 1 : far < plain ? 2 : 3);
		}
		const dark = within(this.rings, SHADOWS[quality], SHADED);
		for (let k = 0; k < this.about; k++)
			if (this.away[k]! < dark) this.shadows.put(this.round[k]!, this.library.pieces[this.shade]!);
		for (const i of poles) if (here(i)) this.flag(i, until);
		this.bodies.end();
		this.shadows.end();
		return until;
	}

	private look(camera: Camera, parent: Matrix4): void {
		this.own.copy(parent).invert().multiply(camera.matrixWorld);
		this.eye.setFromMatrixPosition(this.own);
		this.own.extractBasis(...this.axes);
	}
	private consider(i: number, camera: Camera, reach: number): void {
		const at = i * 24;
		const { rows } = this.table;
		const { eye } = this;
		const [dx, dy, dz] = [rows[at]! - eye.x, rows[at + 1]! + 0.9 - eye.y, rows[at + 2]! - eye.z];
		const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
		if (far > reach || this.seen === ROOM || this.about === ROOM) return;
		// Whoever looks from a place has nobody in their lap.
		if (dx * dx + dz * dz < LAP * LAP && Math.abs(dy) < 1.1) return;
		if (far < SHADED) {
			this.round[this.about] = i;
			this.away[this.about++] = far;
			this.rings[Math.floor(far * 2)]!++;
		}
		const [right, up, back] = this.axes;
		const deep = -(dx * back.x + dy * back.y + dz * back.z);
		if (deep < -1.2) return;
		const e = camera.projectionMatrix.elements;
		const across = Math.abs(dx * right.x + dy * right.y + dz * right.z) * e[0]!;
		const high = Math.abs(dx * up.x + dy * up.y + dz * up.z) * e[5]!;
		if (across > deep + 1.5 * e[0]! || high > deep + 1.7 * e[5]!) return;
		this.who[this.seen] = i;
		this.off[this.seen++] = far;
		this.bins[Math.min(Math.floor(far * 2), BINS)]!++;
	}
	private wear(i: number, less: 0 | 1 | 2 | 3): void {
		const { table, library, bodies, nearest } = this;
		for (let k = 0, n = table.countOf(i); k < n; k++) {
			const piece = table.pieceOf(i, k);
			bodies.put(i, library.pieces[less ? piece + less - 1 : nearest[piece] || piece]!);
		}
	}
	/** The last two pieces of whoever swings a flag, for those too far away to be a body. */
	private flag(i: number, until: number): void {
		for (let k = 0; k < this.seen; k++) if (this.who[k] === i && this.off[k]! < until) return;
		const n = this.table.countOf(i);
		for (let k = n - 2; k < n; k++)
			this.bodies.put(i, this.library.pieces[this.table.pieceOf(i, k) + 1]!);
	}

	dispose(): void {
		for (const mesh of [this.bodies, this.shadows]) {
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.customDepthMaterial?.dispose();
		}
	}
}
