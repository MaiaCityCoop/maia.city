// Draws the picture of the skin on the graphics card, once: the hand is laid flat as its net says,
// and every pixel works out what lies there. One picture holds the relief, the other the colours.
import {
	BufferAttribute,
	BufferGeometry,
	GLSL3,
	LinearFilter,
	LinearMipmapLinearFilter,
	Mesh,
	OrthographicCamera,
	RawShaderMaterial,
	Scene,
	type Texture,
	Vector4,
	type WebGLRenderer,
	WebGLArrayRenderTarget,
	WebGLRenderTarget,
	DoubleSide,
	NoBlending,
	PlaneGeometry,
	RepeatWrapping
} from 'three';
import { type Brush, NAILS } from '../hand/form';
import { SHEET } from '../hand/sheets';
import { CLOTH_PAINT, WEAVES } from './cloth.glsl';
import { skinPaint } from './skin.glsl';

export type Sheet = { relief: Texture; tone: Texture; dispose(): void };

const VERTEX = /* glsl */ `
precision highp float;
in vec2 uv;
in vec4 hand;
in vec4 spot;
out vec4 vHand;
out vec4 vSpot;
void main() {
	vHand = hand;
	vSpot = spot;
	gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

export type Skin = { veins: number; folds: number; freckles: number };

/** `size` 1 is the full 2048 x 1024; half of it is enough for a small screen. */
export function drawSkin(
	renderer: WebGLRenderer,
	shape: BufferGeometry,
	brush: Brush,
	{ veins, folds, freckles }: Skin,
	size = 1
): Sheet {
	const [w, h] = [SHEET[0] * size, SHEET[1] * size];
	const target = new WebGLRenderTarget(w, h, {
		count: 2,
		depthBuffer: false,
		generateMipmaps: true,
		minFilter: LinearMipmapLinearFilter,
		magFilter: LinearFilter,
		anisotropy: 4
	});
	const flat = laidOut(shape, brush);
	const material = new RawShaderMaterial({
		glslVersion: GLSL3,
		vertexShader: VERTEX,
		fragmentShader: skinPaint(NAILS),
		uniforms: { uAge: { value: new Vector4(veins, folds, freckles, 0) } },
		depthTest: false,
		depthWrite: false,
		blending: NoBlending,
		side: DoubleSide
	});
	const mesh = new Mesh(flat, material);
	mesh.frustumCulled = false;
	const scene = new Scene();
	scene.add(mesh);
	const camera = new OrthographicCamera();
	const [before, clear] = [renderer.getRenderTarget(), renderer.autoClear];
	renderer.autoClear = false;
	renderer.setRenderTarget(target);
	renderer.clear();
	renderer.render(scene, camera);
	renderer.setRenderTarget(before);
	renderer.autoClear = clear;
	material.dispose();
	flat.dispose();
	return {
		relief: target.textures[0]!,
		tone: target.textures[1]!,
		dispose: () => target.dispose()
	};
}

/** Pixels by which every strip goes on beyond its edge, so smaller copies mix in nothing else. */
const HEM = 7;

/** The net laid flat, with a hem around every strip that repeats its edge. */
function laidOut(shape: BufferGeometry, brush: Brush): BufferGeometry {
	const uv = shape.attributes.uv!;
	const index = Array.from(shape.index!.array);
	const [at, hand, spot]: [number[], number[], number[]] = [[], [], []];
	const copy = (i: number, u: number, v: number): number => {
		at.push(uv.getX(i) + u / SHEET[0], uv.getY(i) + v / SHEET[1]);
		hand.push(...brush.hand.slice(i * 3, i * 3 + 3), brush.back[i]!);
		spot.push(...brush.spot.slice(i * 4, i * 4 + 4));
		return at.length / 2 - 1;
	};
	for (let i = 0; i < brush.hand.length / 3; i++) copy(i, 0, 0);
	const edges = new Map<string, [number, number, number]>();
	for (let t = 0; t < index.length; t += 3)
		for (let k = 0; k < 3; k++) {
			const [a, b, c] = [index[t + k]!, index[t + ((k + 1) % 3)]!, index[t + ((k + 2) % 3)]!];
			const key = a < b ? `${a} ${b}` : `${b} ${a}`;
			if (edges.has(key)) edges.delete(key);
			else edges.set(key, [a, b, c]);
		}
	const hem: number[] = [];
	for (const [a, b, c] of edges.values()) {
		const [x, y] = [(uv.getX(b) - uv.getX(a)) * SHEET[0], (uv.getY(b) - uv.getY(a)) * SHEET[1]];
		const long = Math.hypot(x, y) || 1;
		const inner =
			(uv.getX(c) - uv.getX(a)) * SHEET[0] * -y + (uv.getY(c) - uv.getY(a)) * SHEET[1] * x;
		const k = ((inner > 0 ? -1 : 1) * HEM) / long;
		const [e, f] = [(x / long) * HEM, (y / long) * HEM];
		const p = copy(a, -y * k - e, x * k - f);
		const q = copy(b, -y * k + e, x * k + f);
		hem.push(a, b, q, a, q, p);
	}
	const flat = new BufferGeometry();
	flat.setAttribute('uv', new BufferAttribute(new Float32Array(at), 2));
	flat.setAttribute('position', new BufferAttribute(new Float32Array((at.length / 2) * 3), 3));
	flat.setAttribute('hand', new BufferAttribute(new Float32Array(hand), 4));
	flat.setAttribute('spot', new BufferAttribute(new Float32Array(spot), 4));
	flat.setIndex([...hem, ...index]);
	return flat;
}

/** All weaves in one stack of pictures. */
export function drawCloth(renderer: WebGLRenderer, size = 512): WebGLArrayRenderTarget {
	const target = new WebGLArrayRenderTarget(size, size, WEAVES, {
		depthBuffer: false,
		generateMipmaps: true,
		minFilter: LinearMipmapLinearFilter,
		magFilter: LinearFilter,
		wrapS: RepeatWrapping,
		wrapT: RepeatWrapping,
		anisotropy: 4
	});
	const layer = { value: 0 };
	const material = new RawShaderMaterial({
		glslVersion: GLSL3,
		vertexShader: `precision highp float; in vec2 uv; in vec3 position; out vec2 vUv;
			void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`,
		fragmentShader: CLOTH_PAINT,
		uniforms: { uLayer: layer },
		depthTest: false,
		depthWrite: false,
		blending: NoBlending
	});
	const mesh = new Mesh(new PlaneGeometry(1, 1), material);
	mesh.frustumCulled = false;
	const scene = new Scene().add(mesh);
	const camera = new OrthographicCamera();
	const before = renderer.getRenderTarget();
	for (let i = 0; i < WEAVES; i++) {
		layer.value = i;
		renderer.setRenderTarget(target, i);
		renderer.render(scene, camera);
	}
	renderer.setRenderTarget(before);
	material.dispose();
	mesh.geometry.dispose();
	return target;
}
