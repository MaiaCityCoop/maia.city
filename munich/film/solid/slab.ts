// A camera that looks straight down on a square and sees only what is between the knee and the eyes
// of whoever walks there. A wall has no breadth from above, so it looks a little from the side,
// once along x and once along z; the depth says where each point really is.
import {
	Camera,
	DepthTexture,
	FloatType,
	Matrix4,
	NearestFilter,
	type Scene,
	ShaderMaterial,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { HeightAt } from '../../city/height';

/** Points along one side of a tile, metres over the ground that count, and how far it leans. */
export const SIDE = 512;
export const [KNEE, EYES] = [0.42, 1.6];
const LEAN = 0.3;
/** The ground of one picture may differ by so much; a steeper square is taken in four. */
const FLAT = 0.5;
const LEAST = 4;

export class Slab {
	private readonly target = new WebGLRenderTarget(SIDE, SIDE, {
		depthTexture: new DepthTexture(SIDE, SIDE, FloatType),
		minFilter: NearestFilter,
		magFilter: NearestFilter
	});
	private readonly read = new WebGLRenderTarget(SIDE, SIDE, { depthBuffer: false });
	private readonly bytes = new Uint8Array(SIDE * SIDE * 4);
	private readonly camera = new Camera();
	/** Metres over the ground at each point, 0 where nothing is. */
	private readonly out = new Float32Array(SIDE * SIDE);
	private readonly copy = new FullScreenQuad(
		new ShaderMaterial({
			uniforms: { uDepth: { value: this.target.depthTexture } },
			vertexShader:
				'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
			fragmentShader: `varying vec2 v; uniform highp sampler2D uDepth;
				void main() { float d = texture2D(uDepth, v).r; gl_FragColor = vec4(d, d < 1.0 ? 1.0 : 0.0, 0.0, 1.0); }`,
			depthTest: false,
			depthWrite: false,
			toneMapped: false
		})
	);

	constructor(
		private readonly renderer: WebGLRenderer,
		private readonly scene: Scene
	) {
		this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false;
	}

	/** Patches to which a look is confined, to see whose they are. */
	private only?: readonly Patch[];

	/** Every point of the square round (x, z) with something in it, north-west first, row by row. */
	look(
		x: number,
		z: number,
		size: number,
		height: HeightAt,
		only?: readonly Patch[]
	): Float32Array {
		this.out.fill(0);
		this.only = only;
		const { renderer } = this;
		const { autoUpdate } = renderer.shadowMap;
		renderer.shadowMap.autoUpdate = false;
		for (const lean of [0, 1] as const) this.part([x, z, size], [x, z, size], lean, height);
		renderer.shadowMap.autoUpdate = autoUpdate;
		renderer.setRenderTarget(null);
		return this.out;
	}

	private part(all: Square, at: Square, lean: 0 | 1, height: HeightAt): void {
		const [x, z, size] = at;
		let [low, high] = [Infinity, -Infinity];
		for (let i = 0; i <= 4; i++)
			for (let j = 0; j <= 4; j++) {
				const y = height(x + (i / 4 - 0.5) * size, z + (j / 4 - 0.5) * size);
				[low, high] = [Math.min(low, y), Math.max(high, y)];
			}
		if (high - low > FLAT && size > LEAST) {
			const q = size / 4;
			for (const [i, j] of [
				[-1, -1],
				[1, -1],
				[-1, 1],
				[1, 1]
			] as const)
				this.part(all, [x + i * q, z + j * q, size / 2], lean, height);
			return;
		}
		const far = size / 2 + 0.5;
		const here = (p: Patch) =>
			Math.abs(p.x - x) < far + p.wide / 2 && Math.abs(p.z - z) < far + p.deep / 2;
		if (this.only && !this.only.some(here)) return;
		const from = high + KNEE;
		this.shoot(all, at, lean, from, Math.max(low + EYES, from + 0.25), height);
	}

	private shoot(
		[X, Z, all]: Square,
		[x, z, size]: Square,
		lean: 0 | 1,
		low: number,
		high: number,
		height: HeightAt
	): void {
		const { renderer, target, camera, out, bytes, read } = this;
		const n = Math.round((size / all) * SIDE);
		const h = size / 2;
		// East is right and north is up; the near plane is the top of the slab.
		camera.matrixWorld.set(1, 0, 0, x, 0, 0, 1, high, 0, -1, 0, z, 0, 0, 0, 1);
		camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
		const middle = (high - low) / 2;
		const k = 2 / (high - low);
		const [a, b] = lean ? [0, LEAN] : [LEAN, 0];
		camera.projectionMatrix.copy(
			new Matrix4().set(
				...([1 / h, 0, a / h, (a * middle) / h] as const),
				...([0, 1 / h, b / h, (b * middle) / h] as const),
				...([0, 0, -k, -1] as const),
				...([0, 0, 0, 1] as const)
			)
		);
		camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
		target.viewport.set(0, 0, n, n);
		target.scissor.set(0, 0, n, n);
		target.scissorTest = true;
		renderer.setRenderTarget(target);
		renderer.clear();
		renderer.render(this.scene, camera);
		renderer.setRenderTarget(read);
		this.copy.render(renderer);
		renderer.readRenderTargetPixels(read, 0, 0, n, n, bytes);
		const step = all / SIDE;
		for (let j = 0; j < n; j++)
			for (let i = 0; i < n; i++) {
				const p = (j * n + i) * 4;
				if (!bytes[p + 1]) continue;
				const deep = (bytes[p]! / 255) * (high - low);
				const [u, v] = [(i + 0.5) * step - h, (j + 0.5) * step - h];
				const wx = x + u - a * (middle - deep);
				const wz = z - (v - b * (middle - deep));
				const [c, r] = [
					Math.floor((wx - X) / step + SIDE / 2),
					Math.floor((wz - Z) / step + SIDE / 2)
				];
				if (c < 0 || r < 0 || c >= SIDE || r >= SIDE) continue;
				const over = high - deep - height(wx, wz);
				const cell = r * SIDE + c;
				if (over > out[cell]!) out[cell] = over;
			}
	}
}
type Patch = { x: number; z: number; wide: number; deep: number };
type Square = readonly [x: number, z: number, size: number];
