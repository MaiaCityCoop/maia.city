// Five and a half thousand folding shells of grey plastic. Round the eye each one has its lip, its
// brackets and its number; farther off a back and a pan; from outside the stadium a whole row is one
// strip. A seat somebody sits on is folded down, all others stand up.
import {
	InstancedBufferAttribute,
	InstancedMesh,
	Matrix4,
	type MeshStandardMaterial,
	Quaternion,
	Vector3
} from 'three';
import { lot, type Place, place, placesIn } from '../plan/places';
import { COLOURS } from '../plan/things';
import { dOf, length, rowsAt, yOf } from '../plan/rows';
import { STANDS } from '../plan/stands';
import { Form, type V3 } from './form';
import { point } from './steps';

/** Metres round the eye with real shapes, and how many of them at most. */
const [CLOSE, MOST] = [20, 1100];
const UP = new Vector3(0, 1, 0);

/** Which part of a seat a corner belongs to: it folds, it may be missing. */
const PART = { stay: 0, pan: 1, back: 2 } as const;

/** Whoever sits looks along -z; the floor is at 0, the back leans behind the hips. */
function shell(fine: boolean): Form {
	const f = new Form();
	const [w, n] = [0.22, fine ? 4 : 1];
	const bend = (u: number) => 0.028 * (1 - (2 * u - 1) ** 2);
	const sheet = (rows: V3[][], part: number) => {
		f.of('seat', COLOURS.seat, 0.52, part);
		for (let r = 0; r + 1 < rows.length; r++)
			for (let c = 0; c + 1 < rows[r]!.length; c++)
				f.both(rows[r]![c]!, rows[r]![c + 1]!, rows[r + 1]![c + 1]!, rows[r + 1]![c]!);
	};
	const across = (make: (u: number) => V3) => Array.from({ length: n + 1 }, (_, i) => make(i / n));
	const x = (u: number) => -w + 2 * w * u;
	// The pan from its front lip back to the hinge, then the back up to its rolled edge.
	const pan: [number, number][] = fine
		? [
				[-0.25, 0.37],
				[-0.235, 0.405],
				[-0.12, 0.4],
				[0.13, 0.385]
			]
		: [
				[-0.24, 0.4],
				[0.13, 0.385]
			];
	sheet(
		pan.map(([z, y]) => across((u) => [x(u), y - (fine ? bend(u) : 0), z])).reverse(),
		PART.pan
	);
	const back: [number, number][] = fine
		? [
				[0.15, 0.4],
				[0.185, 0.5],
				[0.215, 0.7],
				[0.232, 0.765],
				[0.255, 0.75]
			]
		: [
				[0.15, 0.4],
				[0.23, 0.765]
			];
	sheet(
		back.map(([z, y]) => across((u) => [x(u), y, z + (fine ? bend(u) * 1.4 : 0)])),
		PART.back
	);
	if (!fine) return f;
	f.of('zinc', 0x7f8589, 0.5);
	for (const side of [-0.17, 0.17]) {
		f.bar([side, 0.02, 0.27], [side, 0.42, 0.17], [1, 0, 0], 0.045, 0.012);
		f.bar([side, 0.34, 0.19], [side, 0.37, -0.02], [1, 0, 0], 0.03, 0.012);
	}
	f.bar([-0.247, 0.34, 0.2], [0.247, 0.34, 0.2], [0, 1, 0], 0.045, 0.045, false);
	f.of('paint', 0xe4e4de, 0.6);
	f.quad([0.03, 0.7, 0.2], [-0.03, 0.7, 0.2], [-0.03, 0.735, 0.206], [0.03, 0.735, 0.206]);
	return f;
}

/** What a seat's own numbers do to it, before the city's code runs. */
export const SEAT_VERTEX = /* glsl */ `
	attribute vec4 aSeat;
	uniform vec4 uSeats;
	uniform float uFull;
	varying vec3 vSeat;
	vec3 seated(vec3 p) {
		float part = aFace.z;
		if (aFace.w < ${14.5} || part < 0.5) return p;
		// One in eighty has lost its back, one in ninety hangs open.
		if (part > 1.5) return aSeat.z > 0.9875 ? vec3(0.0) : p;
		float up = aSeat.x < uFull ? 0.0 : 1.36 - 0.12 * aSeat.y;
		if (aSeat.z < 0.011) up = -0.35;
		vec2 q = p.zy - vec2(0.13, 0.385);
		return vec3(p.x, 0.385 - q.x * sin(up) + q.y * cos(up), 0.13 + q.x * cos(up) + q.y * sin(up));
	}`;
export const SEAT_COLOUR = /* glsl */ `
	// Sun has bleached the shells unevenly; new ones are darker; rain leaves a grey bloom.
	float old = vSeat.y;
	diffuseColor.rgb *= 0.78 + 0.42 * old;
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.37, 0.385, 0.39), 0.3 * smoothstep(0.55, 1.0, old));
	diffuseColor.rgb *= 1.0 - 0.4 * step(0.985, fract(vSeat.x * 37.0));
	float grime = smoothstep(0.5, 0.85, cityNoise(here.xz * 13.0 + here.y * 9.0) * 0.5 + cityNoise(here.xz * 47.0 + here.y * 31.0) * 0.5) * (0.25 + 0.5 * vSeat.z);
	diffuseColor.rgb *= 1.0 - 0.3 * grime * near_;
	float drop_ = step(0.965, vSeat.z) * smoothstep(0.8, 0.84, cityNoise(here.xz * 53.0 + here.y * 41.0)) * near_;
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.62, 0.58), drop_);`;

export const seatShared = {
	/** Where the eye is, and how far real shapes reach. */
	uSeats: { value: { x: 0, y: 0, z: 0, w: CLOSE } },
	uFull: { value: 0 }
};

/** Every seat, a few rows at a time. */
export function* everySeat(): Generator<unknown, Place[]> {
	const out: Place[] = [];
	for (const stand of STANDS) {
		if (stand.kind !== 'seat') continue;
		for (let row = 0; row < stand.rows; row++) {
			for (let n = 0, m = placesIn(stand, row); n < m; n++) {
				const p = place(stand, row, n);
				if (p) out.push(p);
			}
			if (row % 6 === 5) yield;
		}
	}
	return out;
}

export class Seats {
	readonly near: InstancedMesh;
	readonly wide: InstancedMesh;
	private readonly at: Float32Array;
	private readonly how: Float32Array;
	private readonly matrices: Float32Array;
	private readonly nearHow: InstancedBufferAttribute;
	private last = new Vector3(1e9, 0, 0);

	constructor(seats: readonly Place[], near: MeshStandardMaterial, wide: MeshStandardMaterial) {
		this.at = new Float32Array(seats.length * 3);
		this.how = new Float32Array(seats.length * 4);
		this.near = new InstancedMesh(shell(true).build(), near, MOST);
		this.wide = new InstancedMesh(shell(false).build(), wide, seats.length);
		const m = new Matrix4();
		const q = new Quaternion();
		const one = new Vector3(1, 1, 1);
		seats.forEach((p, i) => {
			this.at.set([p.x, p.y, p.z], i * 3);
			this.how.set([lot(p, 1), lot(p, 91), lot(p, 92), 0], i * 4);
			// No two were screwed on quite alike.
			q.setFromAxisAngle(UP, -p.face + 0.03 * (lot(p, 93) - 0.5));
			this.wide.setMatrixAt(i, m.compose(new Vector3(p.x, p.y, p.z), q, one));
		});
		this.matrices = this.wide.instanceMatrix.array as Float32Array;
		this.wide.geometry.setAttribute('aSeat', new InstancedBufferAttribute(this.how, 4));
		this.nearHow = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
		this.near.geometry.setAttribute('aSeat', this.nearHow);
		this.near.count = 0;
		for (const mesh of [this.near, this.wide]) {
			mesh.frustumCulled = false;
			mesh.receiveShadow = true;
			mesh.matrixAutoUpdate = false;
		}
		this.near.name = 'seats near';
		this.wide.name = 'seats';
		this.near.castShadow = true;
	}

	/** Real shapes go where the eye is. */
	see(eye: Vector3, reach: number): void {
		const close = CLOSE * reach;
		Object.assign(seatShared.uSeats.value, { x: eye.x, y: eye.y, z: eye.z, w: close });
		if (this.last.distanceToSquared(eye) < 1) return;
		this.last.copy(eye);
		const { at, how, near, nearHow } = this;
		let n = 0;
		const most = (close + 1.5) ** 2;
		for (let i = 0; i < at.length / 3 && n < MOST; i++) {
			const [dx, dy, dz] = [at[i * 3]! - eye.x, at[i * 3 + 1]! - eye.y, at[i * 3 + 2]! - eye.z];
			if (dx * dx + dy * dy + dz * dz > most) continue;
			near.instanceMatrix.array.set(this.matrices.subarray(i * 16, i * 16 + 16), n * 16);
			nearHow.array.set(how.subarray(i * 4, i * 4 + 4), n * 4);
			n++;
		}
		near.count = n;
		near.visible = n > 0;
		near.instanceMatrix.needsUpdate = nearHow.needsUpdate = true;
	}

	dispose(): void {
		for (const m of [this.near, this.wide]) {
			m.geometry.dispose();
			m.dispose();
		}
	}
}

/** From outside the stadium: a strip for the backs of every row, cut at the stairs. */
export function strips(f: Form): void {
	for (const stand of STANDS.filter((s) => s.kind === 'seat')) {
		f.of('paint', 0x83878a, 0.6);
		for (let row = 0; row < stand.rows; row++) {
			const [d, y] = [dOf(stand, row) + 0.68, yOf(stand, row)];
			const ends = [
				0.2,
				...stand.aisles.flatMap((a) => [a.s - a.wide / 2, a.s + a.wide / 2]),
				length(stand) - 0.2
			];
			for (let i = 0; i + 1 < ends.length; i += 2) {
				const [s, t] = [ends[i]!, ends[i + 1]!];
				if (row >= rowsAt(stand, s + 0.1)) continue;
				f.quad(
					point(stand, s, d, y + 0.35),
					point(stand, t, d, y + 0.35),
					point(stand, t, d + 0.08, y + 0.78),
					point(stand, s, d + 0.08, y + 0.78)
				);
			}
		}
	}
}
