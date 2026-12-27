// The water of the fountain before the Friedensengel: a green mirror in the basin, one high jet, a
// ring of lower ones, and the curtain that falls from the bowl. From November to March it is off.
import {
	BufferAttribute,
	BufferGeometry,
	DoubleSide,
	Mesh,
	MeshStandardMaterial,
	Vector3
} from 'three';
import type { Frame } from '../../../part';
import { weathered } from '../../../surface';
import { ANGEL, fromAngel } from '../plan';
import { BASIN } from './angel';

/** Corners; how far a drop has come on its way (0 to 1, less than 0 for the mirror), where in its jet. */
type Sheet = { at: number[]; way: number[] };
const G = 9.81;

function mirror({ at, way }: Sheet): void {
	const n = 48;
	for (let i = 0; i < n; i++)
		for (const k of [i + 1, i, -1]) {
			const a = (k / n) * Math.PI * 2;
			const r = k < 0 ? 0 : BASIN.r;
			at.push(Math.cos(a) * r, 0, Math.sin(a) * r);
			way.push(-1, 0);
		}
}

/** A jet from `root` that leaves with `speed`; two crossed ribbons that widen as it breaks up. */
function jet({ at, way }: Sheet, root: Vector3, speed: Vector3, wide: number, parts = 10): void {
	const all = (speed.y + Math.sqrt(speed.y ** 2 + 2 * G * root.y)) / G;
	const p = (t: number) =>
		new Vector3(root.x + speed.x * t, root.y + speed.y * t - (G / 2) * t * t, root.z + speed.z * t);
	const flat = new Vector3(-speed.z, 0, speed.x);
	if (flat.lengthSq() < 0.01) flat.set(1, 0, 0);
	flat.normalize();
	for (const side of [flat, new Vector3(-flat.z, 0, flat.x)])
		for (let i = 0; i < parts; i++) {
			const [t, u] = [i / parts, (i + 1) / parts];
			const [a, b] = [p(t * all), p(u * all)];
			const grown = (v: number) => wide * (0.35 + 1.6 * v);
			const corner = (v: Vector3, w: number, s: number, q: number) => {
				at.push(v.x + side.x * w * s, v.y, v.z + side.z * w * s);
				way.push(q, s);
			};
			corner(a, grown(t), -1, t);
			corner(a, grown(t), 1, t);
			corner(b, grown(u), 1, u);
			corner(a, grown(t), -1, t);
			corner(b, grown(u), 1, u);
			corner(b, grown(u), -1, u);
		}
}

const HEAD = /* glsl */ `
varying vec2 vWay;
float drops(vec2 at) { return cityNoise(at) * 0.6 + cityNoise(at * 2.7 + 4.0) * 0.4; }
`;
const COLOUR = /* glsl */ `
	if (vWay.x < 0.0) {
		float rings = cityNoise(vCity.xz * 3.1 + uTime * 0.7) + cityNoise(vCity.xz * 7.3 - uTime * 1.1);
		diffuseColor = vec4(vec3(0.016, 0.034, 0.028) + 0.05 * smoothstep(1.35, 1.9, rings), 0.93);
	} else {
		float torn = drops(vec2(vWay.y * 2.6 + vCity.x * 3.0, vWay.x * 9.0 - uTime * 5.0) + vCity.z);
		float edge = 1.0 - smoothstep(0.35, 1.0, abs(vWay.y));
		float thick = smoothstep(0.28 + 0.34 * vWay.x, 0.72, torn * (0.55 + edge));
		diffuseColor = vec4(vec3(0.78, 0.84, 0.86), thick * edge * mix(0.8, 0.45, vWay.x));
	}`;

function water(): MeshStandardMaterial {
	const material = weathered(
		new MeshStandardMaterial({
			roughness: 0.12,
			transparent: true,
			side: DoubleSide,
			depthWrite: false
		}),
		{ soak: 0, snow: false, head: HEAD, colour: COLOUR }
	);
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		weather.call(material, shader, renderer);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec2 aWay;\nvarying vec2 vWay;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = aWay;');
	};
	return material;
}

export function fountain(): { object: Mesh; update(frame: Frame): void; dispose(): void } {
	const sheet: Sheet = { at: [], way: [] };
	mirror(sheet);
	jet(sheet, new Vector3(0, 1.8, 0), new Vector3(0.05, 9.6, 0), 0.16, 14);
	for (let i = 0; i < 12; i++) {
		const a = (i / 12) * Math.PI * 2;
		const out = new Vector3(Math.cos(a), 0, Math.sin(a));
		jet(
			sheet,
			out.clone().multiplyScalar(6.6).setY(0.1),
			out.clone().multiplyScalar(-1.9).setY(6.2),
			0.07
		);
		jet(
			sheet,
			out.clone().multiplyScalar(1.72).setY(1.76),
			out.clone().multiplyScalar(0.35).setY(0.05),
			0.3,
			5
		);
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(sheet.at), 3));
	g.setAttribute('aWay', new BufferAttribute(new Float32Array(sheet.way), 2));
	const up = new Float32Array(sheet.at.length).map((_, i) => (i % 3 === 1 ? 1 : 0));
	g.setAttribute('normal', new BufferAttribute(up, 3));
	const material = water();
	const object = new Mesh(g, material);
	const [x, z] = fromAngel(0, BASIN.out);
	object.position.set(x, ANGEL.lower + BASIN.level, z);
	object.name = 'fountain of the Friedensengel';
	return {
		object,
		update: ({ camera, air }) => {
			const far = camera.position.distanceTo(object.position);
			object.visible = air.season !== 'winter' && far < 400;
		},
		dispose: () => {
			g.dispose();
			material.dispose();
		}
	};
}
