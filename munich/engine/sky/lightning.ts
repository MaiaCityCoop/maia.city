// Lightning in a storm. When and where it strikes follows from the time alone. A stroke is a
// jagged channel from the clouds to the ground that flickers two to four times, lights the cloud
// around it from inside and the city from above.
import {
	AdditiveBlending,
	BufferAttribute,
	BufferGeometry,
	DoubleSide,
	Mesh,
	ShaderMaterial
} from 'three';
import { sky } from './uniforms';

const EVERY = 5.2;
const SHAPES = 6;

const hash = (n: number) => {
	const v = Math.sin(n * 91.3458 + 4.1) * 47453.5453;
	return v - Math.floor(v);
};

export type Stroke = {
	/** 0 is dark, 1 the brightest moment. */
	power: number;
	/** Whether the channel itself glows, not only the cloud. */
	bolt: boolean;
	x: number;
	z: number;
	shape: number;
	turn: number;
};
export const noStroke = (): Stroke => ({ power: 0, bolt: false, x: 0, z: 0, shape: 0, turn: 0 });

/** The lightning at a second of a storm of a strength from 0 to 1. */
export function strokeAt(time: number, storm: number, out: Stroke): Stroke {
	const n = Math.floor(time / EVERY);
	const age = time - (n + hash(n) * 0.75) * EVERY;
	out.power = 0;
	out.bolt = hash(n + 0.7) < 0.75;
	if (age < 0 || hash(n + 0.1) > storm * 0.92) return out;
	const flickers = 2 + Math.floor(hash(n + 0.2) * 3);
	for (let i = 0, at = 0; i < flickers; i++) {
		if (age >= at) out.power += Math.exp(-(age - at) / 0.05) * (1 - 0.22 * i);
		at += 0.05 + 0.11 * hash(n + i * 0.13);
	}
	// The cloud glows on for a moment after the channel has gone out.
	out.power = Math.min(out.power + 0.16 * Math.exp(-age / 0.22), 1);
	// Steps of the golden angle: whichever way you look, one comes before long.
	const angle = n * 2.39996 + hash(n + 0.4) * 0.7;
	const away = 1500 + 3600 * hash(n + 0.5) ** 1.6;
	out.x = Math.cos(angle) * away;
	out.z = Math.sin(angle) * away;
	out.shape = Math.floor(hash(n + 0.6) * SHAPES);
	out.turn = hash(n + 0.8) * Math.PI * 2;
	return out;
}

type Point = [number, number, number];
type Lines = { a: number[]; b: number[]; corner: number[]; power: number[] };

/** Breaks a straight line where it bends most, again and again: a channel through air. */
function jagged(from: Point, to: Point, bend: number, seed: number): Point[] {
	let line = [from, to];
	for (let level = 0; level < 6; level++) {
		const next: Point[] = [line[0]!];
		for (let i = 1; i < line.length; i++) {
			const [p, q] = [line[i - 1]!, line[i]!];
			const away = bend / 1.85 ** level;
			const r = (k: number) => (hash(seed + level * 13.1 + i * 1.7 + k) - 0.5) * away;
			next.push(
				[(p[0] + q[0]) / 2 + r(0), (p[1] + q[1]) / 2 + r(3) * 0.4, (p[2] + q[2]) / 2 + r(6)],
				q
			);
		}
		line = next;
	}
	return line;
}

function add(lines: Lines, path: Point[], power: number, fades: boolean): void {
	for (let i = 1; i < path.length; i++) {
		const p = path[i - 1]!;
		const q = path[i]!;
		const here = fades ? power * (1 - i / path.length) : power;
		for (const [side, end] of [
			[-1, 0],
			[1, 0],
			[1, 1],
			[-1, 0],
			[1, 1],
			[-1, 1]
		]) {
			lines.a.push(...p);
			lines.b.push(...q);
			lines.corner.push(side!, end!);
			lines.power.push(here);
		}
	}
}

function boltLines(shape: number): Lines {
	const lines: Lines = { a: [], b: [], corner: [], power: [] };
	const seed = shape * 101.3 + 3;
	const foot: Point = [(hash(seed) - 0.5) * 0.5, 0, (hash(seed + 1) - 0.5) * 0.5];
	const trunk = jagged([0, 1, 0], foot, 0.34, seed);
	add(lines, trunk, 1, false);
	for (let i = 0; i < 9; i++) {
		const p = trunk[Math.floor((0.12 + 0.7 * hash(seed + i * 3.3)) * trunk.length)]!;
		const long = 0.1 + 0.3 * hash(seed + i * 5.1);
		const angle = hash(seed + i * 7.7) * 6.28;
		const tip: Point = [
			p[0] + Math.cos(angle) * long * 0.8,
			Math.max(p[1] - long * 0.9, 0.03),
			p[2] + Math.sin(angle) * long * 0.8
		];
		add(lines, jagged(p, tip, long * 0.5, seed + i * 11), 0.34, true);
	}
	return lines;
}

const DRAW = {
	vertex: /* glsl */ `
	attribute vec3 to;
	attribute vec2 corner;
	attribute float power;
	uniform vec3 uFoot;
	uniform vec2 uScreen;
	uniform float uTall, uTurn;
	varying vec2 vAcross;
	varying float vPower;
	vec4 seen(vec3 p) {
		float c = cos(uTurn), s = sin(uTurn);
		vec3 at = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c) * uTall;
		return projectionMatrix * viewMatrix * vec4(at + uFoot, 1.0);
	}
	void main() {
		vec4 a = seen(position), b = seen(to);
		vec2 way = normalize((b.xy / b.w - a.xy / a.w) * uScreen + 1e-5);
		gl_Position = corner.y > 0.5 ? b : a;
		// A few pixels of glow around a channel that is itself thinner than a pixel.
		float wide = (2.0 + 4.5 * power) * max(uScreen.y / 1080.0, 0.6);
		gl_Position.xy += vec2(-way.y, way.x) * corner.x * wide / uScreen * 2.0 * gl_Position.w;
		vAcross = corner;
		vPower = power * smoothstep(1.0, 0.8, position.y);
	}`,
	fragment: /* glsl */ `
	varying vec2 vAcross;
	varying float vPower;
	uniform float uPower;
	void main() {
		float off = abs(vAcross.x);
		float core = smoothstep(0.3, 0.05, off) * 26.0 + exp(-off * off * 5.0) * 1.6 * (1.0 - off);
		gl_FragColor = vec4(vec3(0.74, 0.84, 1.0) * core * vPower * uPower, 1.0);
	}`
};

export class Lightning {
	readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
	readonly now = noStroke();
	private starts: number[] = [0];

	constructor() {
		const all: Lines = { a: [], b: [], corner: [], power: [] };
		for (let i = 0; i < SHAPES; i++) {
			const lines = boltLines(i);
			for (const key of ['a', 'b', 'corner', 'power'] as const)
				all[key] = all[key].concat(lines[key]);
			this.starts.push(all.power.length);
		}
		const geometry = new BufferGeometry();
		const put = (name: string, data: number[], size: number) =>
			geometry.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
		put('position', all.a, 3);
		put('to', all.b, 3);
		put('corner', all.corner, 2);
		put('power', all.power, 1);
		const material = new ShaderMaterial({
			uniforms: {
				uFoot: { value: sky.uFlash.value.clone() },
				uScreen: sky.uScreen,
				uTall: { value: 1000 },
				uTurn: { value: 0 },
				uPower: { value: 0 }
			},
			vertexShader: DRAW.vertex,
			fragmentShader: DRAW.fragment,
			blending: AdditiveBlending,
			transparent: true,
			depthWrite: false,
			side: DoubleSide
		});
		this.mesh = new Mesh(geometry, material);
		this.mesh.name = 'lightning';
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 1002;
		this.mesh.visible = false;
	}

	/** Returns how brightly the city is lit by it: near strokes far more than distant ones. */
	update(time: number, storm: number, base: number): number {
		const now = strokeAt(time, storm, this.now);
		const u = this.mesh.material.uniforms;
		this.mesh.visible = now.power > 0.01 && now.bolt;
		sky.uFlash.value.set(now.x, base + 350, now.z, now.power * 2.6);
		if (now.power <= 0) return 0;
		u.uFoot!.value.set(now.x, -5, now.z);
		u.uTall!.value = base + 260;
		u.uTurn!.value = now.turn;
		u.uPower!.value = now.power;
		const from = this.starts[now.shape]!;
		this.mesh.geometry.setDrawRange(from, this.starts[now.shape + 1]! - from);
		return now.power * Math.min(1800 / Math.hypot(now.x, now.z), 1);
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}
}
