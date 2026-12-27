// What grows on the river's edge, as shapes and one material: long grass that hangs over the water,
// and the willow scrub that settles on gravel the floods have left alone for some years.
import {
	BufferAttribute,
	BufferGeometry,
	Color,
	DoubleSide,
	MeshStandardMaterial,
	Vector3
} from 'three';
import type { Air } from '../part';
import { weathered } from '../surface';
import { dice } from './pictures';

/** Corners, normals, and for each corner: how far up its leaf it lies, and which leaf it is. */
class Leaves {
	private readonly at: number[] = [];
	private readonly up: number[] = [];
	private readonly leaf: number[] = [];
	private readonly mid: number[] = [];

	corner(p: Vector3, n: Vector3, t: number, pick: number, m: Vector3 = p): void {
		this.at.push(p.x, p.y, p.z);
		this.up.push(n.x, n.y, n.z);
		this.leaf.push(t, pick);
		this.mid.push(m.x, m.y, m.z);
	}
	geometry(): BufferGeometry {
		const g = new BufferGeometry();
		const put = (name: string, from: number[], size: number) =>
			g.setAttribute(name, new BufferAttribute(new Float32Array(from), size));
		put('position', this.at, 3);
		put('normal', this.up, 3);
		put('aLeaf', this.leaf, 2);
		put('aMid', this.mid, 3);
		return g;
	}
}

/** One metre of long grass, bent over towards x, where the bank falls to the water. */
export function tuft(): BufferGeometry {
	const roll = dice(5);
	const out = new Leaves();
	const [p, q, side, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
	for (let i = 0; i < 26; i++) {
		const turn = roll() * Math.PI * 2;
		const root = new Vector3(Math.cos(turn) * roll() * 0.34, 0, Math.sin(turn) * roll() * 0.34);
		const [long, bend, pick] = [0.55 + 0.5 * roll(), 0.7 + 1.5 * roll(), roll()];
		const lean = new Vector3(Math.cos(turn) * 0.7 + 0.75, 0, Math.sin(turn) * 0.8).normalize();
		side.set(-lean.z, 0, lean.x);
		n.set(lean.x * 0.35, 0.9, lean.z * 0.35).normalize();
		const on = (t: number, to: Vector3) => {
			const a = 0.15 + bend * t;
			const [out_, high] = [(Math.cos(0.15) - Math.cos(a)) / bend, (Math.sin(a) - 0.149) / bend];
			return to
				.copy(root)
				.addScaledVector(lean, out_ * long)
				.setY(high * long);
		};
		const wide = 0.007 + 0.006 * roll();
		for (let k = 0; k < 2; k++) {
			const [a, b] = [k * 0.55, k ? 1 : 0.55];
			const [wa, wb] = [wide * (1 - a * a * 0.9), k ? 0 : wide * (1 - b * b * 0.9)];
			const put = (t: number, w: number) =>
				out.corner(on(t, p).clone().addScaledVector(side, w), n, t, pick, on(t, q));
			put(a, -wa);
			put(a, wa);
			put(b, wb);
			if (k) continue;
			put(a, -wa);
			put(b, wb);
			put(b, -wb);
		}
	}
	return out.geometry();
}

/** Picks from here on are wood and not leaves. */
const WOOD = 2;

/** A bent rod as thin as a pencil, three-sided, from its root to where its last leaves are. */
function rodOf(out: Leaves, on: (t: number, v: Vector3) => Vector3, pick: number): void {
	const [a, b] = [new Vector3(), new Vector3()];
	const ring = [0, 2.1, 4.2].map((w) => new Vector3(Math.cos(w), 0, Math.sin(w)));
	for (let k = 0; k < 3; k++) {
		const [t, u] = [k / 3, (k + 1) / 3];
		on(t, a);
		on(u, b);
		const [wa, wb] = [0.0052 - 0.0044 * t, 0.0052 - 0.0044 * u];
		ring.forEach((p, i) => {
			const q = ring[(i + 1) % 3]!;
			const n = p.clone().add(q).normalize();
			const at = (from: Vector3, way: Vector3, w: number) => from.clone().addScaledVector(way, w);
			const put = (v: Vector3, up: number, mid: Vector3) =>
				out.corner(v, n, up, WOOD + pick, mid.clone());
			put(at(a, p, wa), t, a);
			put(at(b, p, wb), u, b);
			put(at(a, q, wa), t, a);
			put(at(a, q, wa), t, a);
			put(at(b, p, wb), u, b);
			put(at(b, q, wb), u, b);
		});
	}
}

/** A willow bush a metre high: rods from one root, narrow leaves all along them. */
export function willow(): BufferGeometry {
	const roll = dice(17);
	const out = new Leaves();
	const [p, along, side, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
	for (let rod = 0; rod < 34; rod++) {
		const turn = rod * 2.4 + roll();
		const lean = 0.15 + 0.85 * Math.sqrt(roll());
		const long = 0.75 + 0.35 * roll();
		const to = new Vector3(Math.cos(turn) * lean, 0, Math.sin(turn) * lean);
		const on = (t: number, v: Vector3) =>
			v.set(to.x * t * long * 0.85, (t - 0.32 * lean * t * t) * long, to.z * t * long * 0.85);
		if (rod % 2 === 0) rodOf(out, on, roll());
		for (let k = 0; k < 20; k++) {
			const t = 0.16 + (0.84 * (k + roll())) / 20;
			on(t, p);
			const spin = roll() * Math.PI * 2;
			along.set(
				Math.cos(spin) * 0.8 + to.x * 0.4,
				0.75 * roll(),
				Math.sin(spin) * 0.8 + to.z * 0.4
			);
			along.normalize().multiplyScalar(0.058 + 0.04 * roll());
			side.set(-along.z, 0.3 * (roll() - 0.5) * along.length(), along.x).multiplyScalar(0.17);
			// Leaves are lit as the round bush they make up, not one by one.
			n.set(p.x * 1.2, p.y * 0.8 + 0.12, p.z * 1.2).normalize();
			const pick = roll();
			const mid = p.clone().addScaledVector(along, 0.5);
			const [a, b, tip] = [mid.clone().add(side), mid.clone().sub(side), p.clone().add(along)];
			for (const v of [p, a, tip, p, tip, b]) out.corner(v, n, t, pick, mid);
		}
	}
	return out.geometry();
}

const BEND = /* glsl */ `
	{
		vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
		float far_ = distance(root, cameraPosition);
		// Far off a leaf stands for its neighbours, or the bush would sparkle and fade away.
		float swell = clamp(far_ / uGrown - 0.5, 0.0, 5.0);
		// In winter the leaves are gone and the rods stand bare.
		transformed = aMid + (transformed - aMid) * (aLeaf.y < 1.5 ? uFull * (1.0 + swell) : 1.0 + 0.4 * swell);
		float gust = sin(uTime * 1.7 + root.x * 0.3 + root.z * 0.21) + 0.5 * sin(uTime * 4.3 + root.x + dot(aMid, vec3(3.0, 2.0, 4.0)));
		transformed.xz += vec2(0.004, 0.003) * gust * min(length(uWind), 12.0) * aLeaf.x * aLeaf.x;
		vLeaf = aLeaf;
	}`;

export type Scrub = {
	material: MeshStandardMaterial;
	/** Colours of the year; the bare willow loses its leaves altogether. */
	dress: (living: Color, dead: Color, share: number, full?: number) => void;
};

/** grown: metres from which on the leaves begin to swell; deep: light that is left inside. */
export function scrub(grown: number, deep: number): Scrub {
	const own = {
		uGrown: { value: grown },
		uLiving: { value: new Color() },
		uDead: { value: new Color() },
		uShare: { value: 0 },
		uDeep: { value: deep },
		uFull: { value: 1 }
	};
	const material = weathered(new MeshStandardMaterial({ roughness: 0.75, side: DoubleSide }), {
		soak: 0.25,
		film: 0.45,
		head: 'varying vec2 vLeaf;\nuniform vec3 uLiving, uDead;\nuniform float uShare, uDeep;',
		colour: /* glsl */ `
			vec3 leafy = mix(uLiving, uDead, max(step(1.0 - uShare, vLeaf.y), 0.4 * smoothstep(0.8, 1.0, vLeaf.x)));
			// Deep inside little light arrives.
			leafy *= (0.7 + 0.6 * fract(vLeaf.y * 7.3)) * mix(uDeep, 1.15, smoothstep(0.05, 0.75, vLeaf.x));
			vec3 bark = mix(vec3(0.09, 0.075, 0.055), vec3(0.24, 0.19, 0.095), smoothstep(0.2, 0.9, vLeaf.x));
			diffuseColor.rgb = vLeaf.y < 1.5 ? leafy : bark;`
	});
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		weather.call(material, shader, renderer);
		Object.assign(shader.uniforms, own);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute vec2 aLeaf;\nattribute vec3 aMid;\nvarying vec2 vLeaf;\nuniform float uTime, uGrown, uFull;\nuniform vec2 uWind;'
			)
			.replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}`);
		// Both sides of a leaf are lit alike: the light shines through.
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <normal_fragment_begin>',
			'#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal = normalize(vNormal);\n#endif'
		);
	};
	return {
		material,
		dress: (living, dead, share, full = 1) => {
			own.uFull.value = full;
			own.uLiving.value.copy(living);
			own.uDead.value.copy(dead);
			own.uShare.value = share;
		}
	};
}

type Look = readonly [living: string, dead: string, share: number, leaves: boolean];
/** A willow's leaves are silver beneath; in November they are yellow, then the rods stand bare. */
export const WILLOW: Record<Air['season'], Look> = {
	spring: ['#6f8038', '#87904e', 0.2, true],
	summer: ['#566832', '#727f52', 0.28, true],
	autumn: ['#8b8236', '#96702a', 0.45, true],
	winter: ['#6b5a3c', '#7a5a33', 0.5, false]
};
