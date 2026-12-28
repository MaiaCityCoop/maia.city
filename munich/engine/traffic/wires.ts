// The overhead line of the trams: one contact wire over every track, held by thin cables between
// the houses, or by masts where no house stands near.
import {
	BufferAttribute,
	CylinderGeometry,
	Group,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	InstancedMesh,
	Matrix4,
	Mesh,
	DoubleSide,
	MeshStandardMaterial,
	ShaderMaterial
} from 'three';
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Walls } from '../../city/outlines';
import type { Frame } from '../part';
import { made } from '../render/queue';
import { weathered } from '../surface';
import { town } from './look/beside';
import { WIRE } from './models/tram';
import { parking } from './network/lanes';
import { even, lengthOf } from './network/line';
import { along, Near } from './network/near';
import { KERB } from './network/paths';
import type { Plan } from './network/plan';
import { inGiesing, inRegion } from './network/streets';

type P3 = [number, number, number];
export type Line = { wires: P3[][]; masts: P3[] };

/** Metres between two cables across the street, and how far a cable reaches for a hold. */
const APART = 34;
const FAR = 24;
/** Heights over the ground: hooks in the walls and the tops of masts, and masts themselves. */
const HOOK = 7.6;
const MAST = 8.2;
/** A mast for whoever walks into it: its radius and height. */
export const POLE = [0.11, MAST] as const;

export const layWires = (...given: Parameters<typeof wiring>): Line => made(wiring(...given));

/** Everything near which no mast may stand: where somebody drives, and where cars are parked. */
function* taken(plan: Plan): Generator<void, { near: Near; lots: Near }> {
	const [near, lots] = [new Near(), new Near()];
	const nets = [plan.net, plan.quiet];
	const lanes = nets.flatMap((net) => [...net.lanes, ...net.links]);
	for (const l of [...lanes, ...plan.routes]) {
		for (const s of along(l.line, 0)) near.add(s);
		yield;
	}
	const beside = (line: Pt[], off: number) => {
		for (const s of along(line, 0)) lots.add({ ...s, x: s.x - s.dz * off, z: s.z + s.dx * off });
	};
	// Nor in the middle of the cars parked at the kerb.
	for (const e of nets.flatMap((net) => net.graph.edges)) {
		for (const off of parking(e)) beside(even(e.line, 0.8), off);
		yield;
	}
	// Where few cars drive the lanes say little of how wide the roadway is.
	for (const { line, width } of plan.quiet.graph.edges) {
		const step = width / Math.ceil(width / 1.6);
		for (let off = -width / 2; off <= width / 2; off += step) beside(even(line, 1.6), off);
		yield;
	}
	return { near, lots };
}

/** The same in small pieces, for whoever has a picture to keep moving. */
export function* wiring(
	plan: Plan,
	tracks: Pt[][],
	height: HeightAt,
	walls: Walls
): Generator<void, Line> {
	town.walls = walls;
	const wires: P3[][] = [];
	const masts: P3[] = [];
	const { near, lots } = yield* taken(plan);
	const held = new Near();
	const inside = (x: number, z: number) => (walls.roof(x, z) ?? -1) > 8;
	/** Looks sideways for a wall, or for a free place to put up a mast. */
	const hold = ([x, z]: Pt, [dx, dz]: Pt): P3 | null => {
		let post: Pt | null = null;
		for (let d = 1.6; d < FAR; d += 0.4) {
			const p: Pt = [x + dx * d, z + dz * d];
			if (inside(...p)) return [p[0], height(...p) + HOOK, p[1]];
			const open = near.around(...p, 1.9).next().done && lots.around(...p, 1.35).next().done;
			const free = open && !walls.blocks(p[0], p[1], 0.4);
			if (!post && free) post = p;
			if (post && d > 13) break;
		}
		if (!post) return null;
		const at = masts.find((m) => Math.hypot(m[0] - post[0], m[2] - post[1]) < 7);
		if (at) return [at[0], at[1] + HOOK, at[2]];
		const foot: P3 = [post[0], height(...post) - 0.05, post[1]];
		masts.push(foot);
		return [foot[0], foot[1] + HOOK, foot[2]];
	};
	const long = tracks.filter((track) => lengthOf(track) >= 4).map((track) => even(track, 5));
	// Two places apart: the centre, and the streets round the stadium.
	for (const line of [inRegion, inGiesing].flatMap((here) => long.map((t) => t.filter(here)))) {
		if (line.length < 2) continue;
		const over = ([x, z]: Pt): P3 => [x, height(x, z) - KERB + WIRE, z];
		wires.push(line.map(over));
		let since = APART * 0.6;
		for (const s of along(line, 0)) {
			since += 5;
			yield;
			if (since < APART || !held.around(s.x, s.z, 5.9).next().done) continue;
			const [a, b] = [hold([s.x, s.z], [-s.dz, s.dx]), hold([s.x, s.z], [s.dz, -s.dx])];
			if (!a || !b) continue;
			since = 0;
			for (let k = -20; k <= 20; k += 4) held.add({ ...s, x: s.x + s.dx * k, z: s.z + s.dz * k });
			wires.push(cable(a, b, over([s.x, s.z])));
		}
	}
	return { wires, masts };
}

/** A cable hangs from both holds and carries the wire at its lowest point. */
function cable(a: P3, b: P3, wire: P3): P3[] {
	const low: P3 = [wire[0], wire[1] + 0.35, wire[2]];
	const half = (from: P3): P3[] =>
		[0, 0.35, 0.7].map((t) => {
			const dip = 0.18 * Math.sin(t * Math.PI);
			return [0, 1, 2].map((k) => from[k]! + (low[k]! - from[k]!) * t - (k === 1 ? dip : 0)) as P3;
		});
	return [...half(a), low, ...half(b).reverse()];
}

const material = () =>
	new ShaderMaterial({
		uniforms: { uPixel: { value: 0.001 }, uLight: { value: 1 } },
		vertexShader: /* glsl */ `
		attribute vec3 from;
		attribute vec3 to;
		uniform float uPixel;
		varying float vSolid;
		varying float vSide;
		void main() {
			vec4 a = viewMatrix * vec4(from, 1.0), b = viewMatrix * vec4(to, 1.0);
			// Both ends stay in front of the eye, or the ribbon would turn inside out.
			float near = -0.4;
			if (a.z > near && b.z > near) { gl_Position = vec4(2.0); return; }
			if (a.z > near) a = mix(a, b, (near - a.z) / (b.z - a.z));
			if (b.z > near) b = mix(b, a, (near - b.z) / (a.z - b.z));
			vec4 p = mix(a, b, position.y);
			vec3 way = normalize(b.xyz - a.xyz);
			vec3 side = normalize(cross(way, p.xyz));
			float far = length(p.xyz);
			float pixel = far * uPixel;
			float wide = 0.009;
			// Never thinner than a pixel: a far wire gets fainter instead.
			vSolid = clamp(wide * 2.0 / pixel, 0.0, 1.0) * smoothstep(420.0, 160.0, far);
			vSide = position.x;
			p.xyz += side * position.x * (max(wide, pixel * 0.5) + pixel * 0.5);
			gl_Position = projectionMatrix * p;
			if (vSolid < 0.03) gl_Position = vec4(2.0);
		}`,
		fragmentShader: /* glsl */ `
		uniform float uLight;
		varying float vSolid;
		varying float vSide;
		void main() {
			float edge = smoothstep(1.0, 0.45, abs(vSide));
			gl_FragColor = vec4(vec3(0.035, 0.034, 0.033) * uLight, vSolid * edge);
		}`,
		side: DoubleSide,
		transparent: true,
		depthWrite: false
	});

export class Wires {
	readonly object = new Group();
	private readonly wires: Mesh<InstancedBufferGeometry, ShaderMaterial>;
	private readonly masts: InstancedMesh<CylinderGeometry, MeshStandardMaterial>;

	constructor({ wires, masts }: Line) {
		const pieces = wires.flatMap((w) => w.slice(1).map((p, i) => [w[i]!, p] as const));
		const g = new InstancedBufferGeometry();
		const corners = new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]);
		g.setAttribute('position', new BufferAttribute(corners, 3));
		g.setIndex([0, 1, 2, 0, 2, 3]);
		const put = (name: string, k: 0 | 1) =>
			g.setAttribute(
				name,
				new InstancedBufferAttribute(Float32Array.from(pieces.flatMap((p) => p[k])), 3)
			);
		put('from', 0);
		put('to', 1);
		g.instanceCount = pieces.length;
		this.wires = new Mesh(g, material());
		this.wires.frustumCulled = false;
		this.wires.renderOrder = 4;
		const pole = new CylinderGeometry(0.07, POLE[0], MAST, 10).translate(0, MAST / 2, 0);
		const paint = new MeshStandardMaterial({ color: 0x5c6462, roughness: 0.6, metalness: 0.1 });
		this.masts = new InstancedMesh(
			pole,
			weathered(paint, { soak: 0.1 }),
			Math.max(masts.length, 1)
		);
		this.masts.count = masts.length;
		const m = new Matrix4();
		masts.forEach((p, i) => this.masts.setMatrixAt(i, m.makeTranslation(...p)));
		this.masts.castShadow = this.masts.receiveShadow = true;
		this.masts.computeBoundingSphere();
		this.object.name = 'overhead';
		this.object.add(this.wires, this.masts);
	}

	update({ sun, air, above }: Frame, pixel: number): void {
		// From high above nobody sees a wire.
		this.wires.visible = above < 260;
		this.masts.visible = above < 700;
		const { uniforms } = this.wires.material;
		uniforms.uPixel!.value = pixel;
		uniforms.uLight!.value =
			Math.max(Math.min(sun.altitude / 25, 1), 0) * 0.9 + 0.1 - air.night * 0.08;
	}

	dispose(): void {
		this.wires.geometry.dispose();
		this.wires.material.dispose();
		this.masts.dispose();
		this.masts.geometry.dispose();
		this.masts.material.dispose();
	}
}
