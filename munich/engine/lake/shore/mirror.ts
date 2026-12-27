// What stands around the lake, upside down: the scene once more from under the water, at half the
// size, with every tree as its card. Where nothing stands the sky's own picture shows, so the
// water reads one picture for all it mirrors. Smaller copies of it serve rough and distant water.
import {
	DepthTexture,
	HalfFloatType,
	LinearFilter,
	LinearMipmapLinearFilter,
	Matrix4,
	NearestFilter,
	type Object3D,
	PerspectiveCamera,
	Plane,
	type Scene,
	ShaderMaterial,
	UnsignedIntType,
	Vector2,
	Vector3,
	Vector4,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Frame } from '../../part';
import { plants } from '../../plants/shade';
import { FULL } from '../../sky/skymap';
import { LEVEL } from '../place';
import { SKY_ROUND_GLSL, type SkyRound } from './skyround';

/** Wider than the view by this share, because waves show what lies beside it. */
const ROOM = 1.22;

const COMPOSE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tDrawn;
uniform highp sampler2D tDeep;
uniform mat4 uRay, uBack;
${SKY_ROUND_GLSL}
void main() {
	float deep = texture2D(tDeep, vUv).r;
	vec4 lit = texture2D(tDrawn, vUv);
	vec3 dir = normalize((uRay * vec4(vUv * 2.0 - 1.0, 1.0, 1.0)).xyz);
	vec4 there = uBack * vec4(vUv * 2.0 - 1.0, deep * 2.0 - 1.0, 1.0);
	// The alpha holds how far the mirrored thing is, as one over metres: 0 is the sky.
	if (deep >= 1.0) gl_FragColor = vec4(skyRound(dir, 0.0), 0.0);
	else gl_FragColor = vec4(min(lit.rgb, vec3(60.0)),
		1.0 / max(length(there.xyz / there.w), 0.5));
}`;

export class LakeMirror {
	private readonly drawn = new WebGLRenderTarget(4, 4, {
		type: HalfFloatType,
		minFilter: NearestFilter,
		magFilter: NearestFilter,
		depthTexture: new DepthTexture(4, 4, UnsignedIntType)
	});
	private readonly whole = new WebGLRenderTarget(4, 4, {
		type: HalfFloatType,
		minFilter: LinearMipmapLinearFilter,
		magFilter: LinearFilter,
		generateMipmaps: true,
		depthBuffer: false
	});
	private readonly camera = new PerspectiveCamera();
	private readonly compose: ShaderMaterial;
	private readonly quad: FullScreenQuad;
	private readonly hidden: Object3D[] = [];
	private readonly reach = new Vector4();
	private readonly eye = new Vector3();
	private readonly size = new Vector2();
	private readonly plane = new Plane();
	private readonly clip = new Vector4();
	private readonly corner = new Vector4();
	readonly uniforms = {
		tMirror: { value: this.whole.texture },
		/** World to the mirror's picture. */
		uMirror: { value: new Matrix4() },
		uMirrorEye: { value: new Vector3() },
		/** Pixels of the picture per unit of angle, near enough. */
		uMirrorFine: { value: 1 }
	};

	/** Living trees are for close looks; so is all that says it has no place in a mirror. */
	private readonly collect = (o: Object3D): void => {
		const out = o.parent?.name === 'stand' ? o.name !== 'cards' : o.userData.unmirrored;
		if (out) this.hidden.push(o);
	};

	constructor(
		private readonly renderer: WebGLRenderer,
		private readonly scene: Scene,
		sky: SkyRound
	) {
		this.compose = new ShaderMaterial({
			uniforms: {
				tDrawn: { value: this.drawn.texture },
				tDeep: { value: this.drawn.depthTexture },
				/** The picture to directions, and with its depth to places seen from its eye. */
				uRay: { value: new Matrix4() },
				uBack: { value: new Matrix4() },
				tSkyRound: sky.uniform
			},
			vertexShader: FULL,
			fragmentShader: COMPOSE,
			depthTest: false,
			depthWrite: false
		});
		this.quad = new FullScreenQuad(this.compose);
	}

	private fit(): void {
		const { x, y } = this.renderer.getDrawingBufferSize(this.size);
		const [w, h] = [Math.ceil((x * 0.5 * ROOM) / 2) * 2, Math.ceil((y * 0.5 * ROOM) / 2) * 2];
		if (this.drawn.width === w && this.drawn.height === h) return;
		this.drawn.setSize(w, h);
		this.whole.setSize(w, h);
	}

	/** The camera under the water, looking at the same spots from below. */
	private aim(from: PerspectiveCamera): void {
		const { camera, eye } = this;
		from.updateMatrixWorld();
		const e = from.matrixWorld.elements;
		eye.set(e[12]!, 2 * LEVEL - e[13]!, e[14]!);
		camera.position.copy(eye);
		camera.up.set(e[4]!, -e[5]!, e[6]!).normalize();
		// It looks along -z of the real camera, mirrored.
		camera.lookAt(eye.x - e[8]!, eye.y + e[9]!, eye.z - e[10]!);
		camera.updateMatrixWorld();
		const tan = Math.tan((from.fov * Math.PI) / 360) * ROOM;
		camera.fov = (Math.atan(tan) * 360) / Math.PI;
		camera.aspect = from.aspect;
		camera.near = 0.3;
		camera.far = from.far;
		camera.updateProjectionMatrix();
		const ray = this.compose.uniforms.uRay!.value as Matrix4;
		ray.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
		this.uniforms.uMirrorFine.value = this.drawn.height / (2 * tan);
	}

	/** Moves the near plane into the water, so the bed and the hulls under it stay out (Lengyel). */
	private cut(): void {
		const { camera, plane, clip, corner } = this;
		plane.normal.set(0, 1, 0);
		plane.constant = -(LEVEL - 0.03);
		plane.applyMatrix4(camera.matrixWorldInverse);
		clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
		const p = camera.projectionMatrix.elements;
		corner.set((Math.sign(clip.x) + p[8]!) / p[0]!, (Math.sign(clip.y) + p[9]!) / p[5]!, -1, 0);
		corner.w = (1 + p[10]!) / p[14]!;
		clip.multiplyScalar(2 / clip.dot(corner));
		p[2] = clip.x;
		p[6] = clip.y;
		p[10] = clip.z + 1;
		p[14] = clip.w;
		camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
	}

	/** Draws the picture; `not` are things a mirror of water must not show: itself, the sky. */
	render({ camera }: Frame, not: readonly Object3D[]): void {
		const { renderer, scene, uniforms, hidden, reach } = this;
		this.fit();
		this.aim(camera);
		this.cut();
		hidden.length = 0;
		for (const o of not) if (o.visible) hidden.push(o);
		scene.traverseVisible(this.collect);
		for (const o of hidden) o.visible = false;
		reach.copy(plants.uReach.value);
		plants.uReach.value.set(0, 0, 0, 0.01);
		plants.uEye.value.copy(this.eye);
		// Bare crowns are a haze of half clear pixels; this picture knows only all or nothing, and
		// the haze would become a solid ball. With an edge only the denser twigs are drawn.
		const leafy = plants.uLeafy.value;
		plants.uLeafy.value = Math.max(leafy, 0.5);
		const before = renderer.getRenderTarget();
		const shadows = renderer.shadowMap.autoUpdate;
		renderer.shadowMap.autoUpdate = false;
		renderer.setRenderTarget(this.drawn);
		renderer.clear();
		renderer.render(scene, this.camera);
		renderer.shadowMap.autoUpdate = shadows;
		plants.uReach.value.copy(reach);
		plants.uLeafy.value = leafy;
		plants.uEye.value.setFromMatrixPosition(camera.matrixWorld);
		for (const o of hidden) o.visible = true;
		uniforms.uMirrorEye.value.copy(this.eye);
		uniforms.uMirror.value.multiplyMatrices(
			this.camera.projectionMatrix,
			this.camera.matrixWorldInverse
		);
		const back = this.compose.uniforms.uBack!.value as Matrix4;
		back.extractRotation(this.camera.matrixWorld).multiply(this.camera.projectionMatrixInverse);
		renderer.setRenderTarget(this.whole);
		this.quad.render(renderer);
		renderer.setRenderTarget(before);
	}

	dispose(): void {
		this.drawn.dispose();
		this.whole.dispose();
		this.compose.dispose();
		this.quad.dispose();
	}
}
