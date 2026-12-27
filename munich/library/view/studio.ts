// Good, quiet light for one thing at a time, as in a catalogue: a wide lamp from the upper left, a
// bright room around, nothing behind. A picture is the mean of several looks, each with the lamps
// and the pixels moved a little. That gives soft shadows and smooth edges on any graphics card.
//
// The lamps are spots far away and not suns: the city changes how three looks up a sun's shadow
// (engine/render/sunlight.ts), and a page may hold both.
import {
	AdditiveBlending,
	BackSide,
	BoxGeometry,
	Color,
	DepthTexture,
	HalfFloatType,
	Mesh,
	MeshBasicMaterial,
	NearestFilter,
	NoBlending,
	PerspectiveCamera,
	PlaneGeometry,
	PMREMGenerator,
	Scene,
	ShaderMaterial,
	ShadowMaterial,
	SpotLight,
	UnsignedIntType,
	Vector3,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Frame } from '../../engine/part';
import type { Shown } from '../../plugs/families';
import { airFor } from '../../engine/air';
import { DAY, sunAt } from '../../engine/sun';
import { share, shared } from '../../engine/surface';
import { type Box, type Seen, stand, tightened } from './frame';

const FULL = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** One look, added to the others. Where the depth is empty only the floor's shadow stands. */
const ADD = /* glsl */ `
uniform sampler2D tLit;
uniform highp sampler2D tDepth;
uniform float uShare;
varying vec2 vUv;
void main() {
	vec4 lit = texture2D(tLit, vUv);
	float there = step(texture2D(tDepth, vUv).r, 0.999999);
	// A long shadow runs out softly before the picture ends, or the wall would show its edges.
	vec2 rim = smoothstep(0.5, 0.3, abs(vUv - 0.5));
	float a = mix(clamp(lit.a, 0.0, 1.0) * rim.x * rim.y, 1.0, there);
	gl_FragColor = vec4(min(max(lit.rgb, 0.0), 24.0), a) * uShare;
}`;

/** The Khronos group's neutral curve: it is made for goods, so a red stays that red. */
const PRESENT = /* glsl */ `
uniform sampler2D tSum;
uniform bool uStraight;
varying vec2 vUv;
vec3 neutral(vec3 c) {
	float low = min(c.r, min(c.g, c.b));
	c -= low < 0.08 ? low - 6.25 * low * low : 0.04;
	float peak = max(c.r, max(c.g, c.b));
	if (peak < 0.76) return c;
	float next = 1.0 - 0.0576 / (peak - 0.52);
	c *= next / peak;
	return mix(c, vec3(next), 1.0 - 1.0 / (0.15 * (peak - next) + 1.0));
}
void main() {
	vec4 sum = texture2D(tSum, vUv);
	vec3 c = neutral(sum.rgb / max(sum.a, 1e-4));
	c = mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
	gl_FragColor = vec4(uStraight ? c : c * sum.a, sum.a);
}`;

/** The room the things mirror: a big soft window, a strip on the other side, a pale floor. */
function room(): Scene {
	const scene = new Scene();
	const box = new BoxGeometry(1, 1, 1);
	const put = (level: number, at: [number, number, number], size: [number, number, number]) => {
		const mesh = new Mesh(box, new MeshBasicMaterial({ color: new Color().setScalar(level) }));
		mesh.position.set(...at);
		mesh.scale.set(...size);
		scene.add(mesh);
		return mesh;
	};
	const walls = put(0.42, [0, 4, 0], [24, 14, 24]);
	(walls.material as MeshBasicMaterial).side = BackSide;
	put(0.5, [0, -2.9, 0], [24, 0.2, 24]);
	put(7, [-7, 7.5, 5], [5, 4, 5]);
	put(1.6, [0, 10.6, 0], [14, 0.2, 14]);
	put(3, [10, 3, -3], [0.4, 7, 3]);
	put(0.05, [6, 0, 11.5], [8, 3, 0.2]);
	return scene;
}

/** Evenly spread over a disc, turned by the golden angle. */
const disc = (i: number, of: number): [number, number] => {
	const [r, a] = [Math.sqrt((i + 0.5) / of), i * 2.399963];
	return [r * Math.cos(a), r * Math.sin(a)];
};

/** Pixels of the small picture that shows where a thing is. */
const MASK = 128;
/** The outline in a small picture; nothing if there is too little to tell, as of a wire. */
function seenIn({ data }: ImageData): Seen | null {
	let [left, right, top, count] = [1, -1, -1, 0];
	for (let i = 0; i < MASK * MASK; i++) {
		// Shadows on the floor are never this solid.
		if (data[i * 4 + 3]! < 250) continue;
		const u = ((i % MASK) + 0.5) / (MASK / 2) - 1;
		[left, right, count] = [Math.min(left, u), Math.max(right, u), count + 1];
		top = Math.max(top, 1 - (Math.floor(i / MASK) + 0.5) / (MASK / 2));
	}
	return count < MASK * 0.6 ? null : { left, right, top };
}

/** Something to look at, and the room it takes. */
export type Sight = { object: Shown; box: Box };

export class Studio {
	private readonly scene = new Scene();
	private readonly camera = new PerspectiveCamera(22, 1, 0.1, 100);
	private readonly lamp = new SpotLight(0xfff6ea, 2.1);
	private readonly dome = new SpotLight(0xeaf2ff, 0.95);
	private readonly floor = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.62 }));
	private readonly look = new WebGLRenderTarget(4, 4, {
		type: HalfFloatType,
		minFilter: NearestFilter,
		magFilter: NearestFilter
	});
	private readonly sum = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
	private readonly bytes = new WebGLRenderTarget(4, 4, { depthBuffer: false });
	private readonly add = this.step(ADD, { tLit: null, tDepth: null, uShare: 1 });
	private readonly present = this.step(PRESENT, { tSum: null, uStraight: false });
	private readonly quad = new FullScreenQuad();
	private readonly at = new Vector3();

	constructor(private readonly renderer: WebGLRenderer) {
		const blur = new PMREMGenerator(renderer);
		const inside = room();
		this.scene.environment = blur.fromScene(inside, 0.03).texture;
		this.scene.environmentIntensity = 0.52;
		blur.dispose();
		this.look.depthTexture = new DepthTexture(4, 4, UnsignedIntType);
		this.add.blending = AdditiveBlending;
		this.add.premultipliedAlpha = true;
		this.floor.rotation.x = -Math.PI / 2;
		this.floor.receiveShadow = true;
		this.floor.material.depthWrite = false;
		for (const light of [this.lamp, this.dome]) {
			light.castShadow = true;
			light.decay = 0;
			light.penumbra = 0;
			// The dome's map is coarse on purpose: its shadows have to run into each other.
			light.shadow.mapSize.setScalar(light === this.lamp ? 1024 : 256);
			light.shadow.radius = light === this.lamp ? 4 : 7;
			this.scene.add(light, light.target);
		}
		this.scene.add(this.floor);
	}

	private step(fragmentShader: string, values: Record<string, unknown>): ShaderMaterial {
		return new ShaderMaterial({
			vertexShader: FULL,
			fragmentShader,
			uniforms: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])),
			blending: NoBlending,
			depthTest: false,
			depthWrite: false,
			toneMapped: false
		});
	}

	/** Puts a lamp far out along a direction and fits its shadow to the thing. */
	private aim(light: SpotLight, dir: Vector3, radius: number, high: number): void {
		const far = radius * 9;
		light.target.position.set(0, high / 2, 0);
		light.position.copy(light.target.position).addScaledVector(dir.normalize(), far);
		light.angle = Math.asin(1.25 / 9);
		light.shadow.camera.near = far - radius * 1.4;
		light.shadow.camera.far = far + radius * 1.9;
		// three only looks whether the angle has changed; without this the first thing's depth stays.
		light.shadow.camera.updateProjectionMatrix();
		light.shadow.normalBias = radius * 0.004;
		light.shadow.bias = -0.0004;
		light.target.updateMatrixWorld();
	}

	private lit(i: number, of: number, box: Box): void {
		const { low, high } = box;
		const wide = Math.hypot(Math.max(-low[0], high[0]), Math.max(-low[2], high[2]));
		const radius = Math.max(Math.hypot(wide, high[1] / 2), 0.02);
		const [u, v] = disc(i, of);
		this.aim(this.lamp, this.at.set(-0.62 + u * 0.24, 0.95, 0.62 + v * 0.24), radius, high[1]);
		// The dome's looks go all over the sky, which leaves a soft dark where a thing meets the floor.
		const [p, q] = disc((i * 7 + 3) % of, of);
		this.aim(this.dome, this.at.set(p * 1.25, 0.8, q * 1.25), radius, high[1]);
		this.floor.scale.setScalar(radius * 14);
	}

	/** The world a thing stands in while it is looked at here: a mild noon without any weather. */
	private still(time: number): Frame {
		const sun = sunAt(DAY.summer, 13);
		const air = { ...airFor('summer', 'clear', 13, sun), wet: 0, snow: 0, wind: 1.2 };
		const { camera, at } = this;
		return {
			...{ dt: 1 / 60, time, camera, look: at, above: camera.position.y },
			...{ sun, air, quality: 'high' as const }
		};
	}

	/** Draws the mean of some looks at a thing, turned by some degrees, into `sum`. */
	private expose({ object, box }: Sight, size: Size, turn: number, time: number): void {
		const { renderer, scene, camera, look, sum, add, quad } = this;
		const { width, height, looks } = size;
		look.setSize(width, height);
		sum.setSize(width, height);
		const { pose } = stand(box, turn, width / height);
		camera.fov = pose.fov;
		camera.aspect = width / height;
		camera.position.set(...pose.eye);
		const far = camera.position.length();
		camera.near = Math.max(far * 0.02, 0.01);
		camera.far = far * 6;
		camera.lookAt(this.at.set(...pose.look));
		// The same thing may be standing open at this moment, and goes back there afterwards.
		const { parent, visible } = object;
		const heading = object.rotation.y;
		object.rotation.y = (turn * Math.PI) / 180;
		object.visible = true;
		scene.add(object);
		const frame = this.still(time);
		share(frame);
		shared.uCloudDark.value = 0;
		object.update?.(frame, renderer);
		renderer.setRenderTarget(sum);
		renderer.setClearColor(0x000000, 0);
		renderer.clear();
		quad.material = add;
		add.uniforms.tLit!.value = look.texture;
		add.uniforms.tDepth!.value = look.depthTexture;
		add.uniforms.uShare!.value = 1 / looks;
		for (let i = 0; i < looks; i++) {
			const [x, y] = disc(i, looks);
			camera.setViewOffset(width, height, x * 0.6, y * 0.6, width, height);
			this.lit(i, looks, box);
			renderer.setRenderTarget(look);
			renderer.clear();
			renderer.render(scene, camera);
			renderer.setRenderTarget(sum);
			renderer.autoClear = false;
			quad.render(renderer);
			renderer.autoClear = true;
		}
		scene.remove(object);
		parent?.add(object);
		object.visible = visible;
		object.rotation.y = heading;
	}

	/** A thing that is placed by its own `update` has no size before the first one. */
	wake({ update }: Shown): void {
		const frame = this.still(0);
		share(frame);
		update?.(frame, this.renderer);
	}

	/** The room a thing really takes: some boxes are far too wide, for wings that are folded. */
	async measure(object: Shown, box: Box): Promise<Box> {
		const size = { width: MASK, height: MASK, looks: 1 };
		const front = seenIn(await this.picture({ object, box }, size, 0));
		const side = seenIn(await this.picture({ object, box }, size, 90));
		return front && side ? tightened(box, front, side) : box;
	}

	/** Straight onto the renderer's own canvas, for the one thing that turns. */
	draw(sight: Sight, size: Size, turn: number, time: number): void {
		this.settled(() => {
			this.expose(sight, size, turn, time);
			this.show(null, false);
		});
	}

	/** Into plain bytes, while the canvas may be showing something else. */
	async picture(sight: Sight, size: Size, turn: number, time = 0): Promise<ImageData> {
		const { bytes, renderer } = this;
		const { width, height } = size;
		const data = new Uint8Array(width * height * 4);
		bytes.setSize(width, height);
		this.settled(() => {
			this.expose(sight, size, turn, time);
			this.show(bytes, true);
		});
		await renderer.readRenderTargetPixelsAsync(bytes, 0, 0, width, height, data);
		// The card counts rows from below.
		const out = new Uint8ClampedArray(data.length);
		for (let y = 0; y < height; y++)
			out.set(data.subarray(y * width * 4, (y + 1) * width * 4), (height - 1 - y) * width * 4);
		return new ImageData(out, width, height);
	}

	private show(to: WebGLRenderTarget | null, straight: boolean): void {
		const { renderer, present, quad, sum } = this;
		present.uniforms.tSum!.value = sum.texture;
		present.uniforms.uStraight!.value = straight;
		quad.material = present;
		renderer.setRenderTarget(to);
		quad.render(renderer);
	}

	/** Leaves the renderer as it was, for the opened thing's own picture steps share it. */
	private settled(work: () => void): void {
		const { renderer } = this;
		const [target, clear, reset] = [
			renderer.getRenderTarget(),
			renderer.autoClear,
			renderer.info.autoReset
		];
		const scissor = renderer.getScissorTest();
		const [colour, alpha] = [renderer.getClearColor(new Color()), renderer.getClearAlpha()];
		renderer.setScissorTest(false);
		try {
			work();
		} finally {
			renderer.setRenderTarget(target);
			renderer.autoClear = clear;
			renderer.info.autoReset = reset;
			renderer.setScissorTest(scissor);
			renderer.setClearColor(colour, alpha);
		}
	}

	dispose(): void {
		for (const target of [this.look, this.sum, this.bytes]) target.dispose();
		for (const material of [this.add, this.present, this.floor.material]) material.dispose();
		this.floor.geometry.dispose();
		for (const light of [this.lamp, this.dome]) light.dispose();
		this.scene.environment?.dispose();
		this.quad.dispose();
	}
}

/** Pixels of a picture, and how many looks go into it. */
export type Size = { width: number; height: number; looks: number };
