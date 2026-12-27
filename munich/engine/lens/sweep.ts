// The open shutter: the picture drawn out along the way the camera itself went meanwhile. Every
// pixel knows from its depth where it was when the shutter opened. Eight looks close together, the
// outer ones weaker, and then eight over the whole way are as many as sixty-four: no noise has to be
// hidden, and no pattern can stay.
import {
	Matrix4,
	PerspectiveCamera,
	type Texture,
	Vector2,
	Vector3,
	Vector4,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import type { Stand, Taken } from '../../film/lens';
import type { Frame } from '../part';
import { paint, picture, READ, step } from '../render/quad';
import { SANE } from './focus.glsl';

const LOOKS = 8;
const RAD = Math.PI / 180;

/** Puts a camera where a shot stands, tipped as it is. */
export function pose(camera: PerspectiveCamera, { eye, look, fov, roll }: Stand): void {
	camera.position.set(...eye);
	camera.lookAt(...look);
	if (roll) camera.rotateZ(roll);
	if (camera.fov !== fov) {
		camera.fov = fov;
		camera.updateProjectionMatrix();
	}
	camera.updateMatrixWorld();
}

const SWEEP = /* glsl */ `
${READ}
${SANE}
uniform sampler2D tColour;
uniform highp sampler2D tDepth;
uniform vec2 uPixel;
/** Tangents of half the view now and when the shutter opened. */
uniform vec4 uLens;
uniform mat4 uThen;
/** What goes along: a ball in front of the camera, which way is up, how far it went. */
uniform vec4 uAlong;
uniform vec3 uUp, uWent;
/** Where on the way the first look lies, how far on the next one, and whether the outer count less. */
uniform vec3 uShare;

vec3 placeAt(vec2 at) {
	float far = metres(textureLod(tDepth, at, 0.0).r);
	return vec3((at * 2.0 - 1.0) * uLens.xy * far, -far);
}
/** 1 for a vehicle or a person the camera goes with, but not for the ground under them. */
float goes(vec3 p) {
	if (uAlong.w <= 0.0) return 0.0;
	vec3 d = p - uAlong.xyz;
	return step(dot(d, d), uAlong.w * uAlong.w) * step(0.07, dot(d, uUp));
}
void main() {
	vec3 p = placeAt(vUv);
	float own = goes(p);
	vec3 then = (uThen * vec4(p, 1.0)).xyz - uWent * own;
	vec2 way = then.xy / max(-then.z, 0.05) / uLens.zw * 0.5 + 0.5 - vUv;
	way *= min(1.0, 0.05 / max(length(way), 1e-6));
	if (length(way / uPixel) < 0.5) {
		gl_FragColor = vec4(sane(textureLod(tColour, vUv, 0.0).rgb), 1.0);
		return;
	}
	vec3 sum = vec3(0.0);
	float all = 0.0;
	for (int i = 0; i < ${LOOKS}; i++) {
		vec2 look = clamp(vUv + way * (uShare.x + uShare.y * float(i)), 0.0, 1.0);
		float w = 1.0 - uShare.z * abs(float(i) * 2.0 / ${LOOKS - 1}.0 - 1.0) * ${(LOOKS - 1) / LOOKS};
		// What goes along gives nothing to the street that streams past it, nor the street to it.
		if (uAlong.w > 0.0) w *= 1e-3 + step(abs(goes(placeAt(look)) - own), 0.5);
		sum += w * sane(textureLod(tColour, look, 0.0).rgb);
		all += w;
	}
	gl_FragColor = vec4(sum / all, 1.0);
}`;

export class Sweep {
	private readonly u = {
		tColour: { value: null as Texture | null },
		tDepth: { value: null as Texture | null },
		uRange: { value: new Vector2(0.3, 9000) },
		uPixel: { value: new Vector2() },
		uLens: { value: new Vector4() },
		uThen: { value: new Matrix4() },
		uAlong: { value: new Vector4() },
		uUp: { value: new Vector3() },
		uWent: { value: new Vector3() },
		uShare: { value: new Vector3() }
	};
	private readonly draw = step(SWEEP, this.u);
	private readonly half = picture();
	private readonly before = new PerspectiveCamera();
	private readonly at = new Vector3();
	private full: [number, number] = [4, 4];

	size(width: number, height: number): void {
		this.full = [width, height];
		this.u.uPixel.value.set(1 / width, 1 / height);
	}

	render(
		renderer: WebGLRenderer,
		from: { colour: Texture; depth: Texture },
		to: WebGLRenderTarget,
		{ camera }: Pick<Frame, 'camera'>,
		{ opened, along }: Pick<Taken, 'opened' | 'along'>
	): void {
		const { u, half } = this;
		half.setSize(...this.full);
		this.went(camera, opened!, along);
		u.uRange.value.set(camera.near, camera.far);
		u.tDepth.value = from.depth;
		u.tColour.value = from.colour;
		u.uShare.value.set(-(LOOKS - 1) / LOOKS ** 2, 2 / LOOKS ** 2, 1);
		paint(renderer, this.draw, half);
		u.tColour.value = half.texture;
		u.uShare.value.set(0.5 / LOOKS, 1 / LOOKS, 0);
		paint(renderer, this.draw, to);
	}

	/** The camera when the shutter opened, as seen from the camera now. */
	private went(camera: PerspectiveCamera, opened: Stand, along: Taken['along']): void {
		const { u, before, at } = this;
		const up = Math.tan((camera.fov / 2) * RAD);
		before.aspect = camera.aspect;
		pose(before, opened);
		const was = Math.tan((before.fov / 2) * RAD);
		u.uLens.value.set(up * camera.aspect, up, was * camera.aspect, was);
		u.uThen.value.multiplyMatrices(before.matrixWorldInverse, camera.matrixWorld);
		u.uAlong.value.w = 0;
		if (!along) return;
		at.set(...along.at).applyMatrix4(camera.matrixWorldInverse);
		u.uAlong.value.set(at.x, at.y, at.z, along.within);
		u.uUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
		u.uWent.value.set(...along.moved);
		const far = u.uWent.value.length();
		u.uWent.value.transformDirection(before.matrixWorldInverse).multiplyScalar(far);
	}

	dispose(): void {
		this.draw.dispose();
		this.half.dispose();
	}
}
