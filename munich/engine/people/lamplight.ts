// The light of two thousand street lamps for the price of none: after the city is drawn, each lamp
// lays its pool over what is already in the picture. A box around the lamp asks every pixel in it
// how far it is away and which way it faces. Real lights could not be more than a handful.
import {
	BackSide,
	BoxGeometry,
	CustomBlending,
	AddEquation,
	DoubleSide,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Matrix4,
	Mesh,
	OneFactor,
	OrthographicCamera,
	Scene,
	ShaderMaterial,
	Vector3
} from 'three';
import type { Frame } from '../part';
import type { Pass } from '../render/pipeline';
import { paint, step } from '../render/quad';
import { shared } from '../surface';
import type { ThingKind } from './catalog';
import { LIGHT_AT } from './models/lamps';
import { LAMP_COLOUR, PER_THING } from './thing-glsl';
import type { Things } from './things';

/** Metres a lamp reaches, and how strong it is. */
const REACH: Partial<Record<ThingKind, readonly [number, number]>> = {
	mast: [27, 150],
	candelabra: [20, 60],
	cluster: [20, 66],
	hung: [18, 60]
};

/** One row per lamp: where its light is, how far it reaches, how strong, and when it comes on. */
function lampsOf(things: Things) {
	const at: number[] = [];
	const how: number[] = [];
	things.list.forEach((t, i) => {
		const reach = REACH[t.kind];
		if (!reach) return;
		const row = i * PER_THING * 4;
		// A mast holds its light over the carriageway, a hung lamp under its wire.
		const arm = t.kind === 'mast' ? 1.6 : 0;
		const up = t.kind === 'hung' ? -0.7 : LIGHT_AT[t.kind as keyof typeof LIGHT_AT];
		at.push(
			t.x + Math.sin(t.heading) * arm,
			things.rows[row + 1]! + up,
			t.z - Math.cos(t.heading) * arm,
			reach[0]
		);
		how.push(reach[1], t.extra);
	});
	return { at: new Float32Array(at), how: new Float32Array(how), count: how.length / 2 };
}
type Lamps = ReturnType<typeof lampsOf>;

const ON = 'smoothstep(0.15 + how.y * 0.4, 0.3 + how.y * 0.4, uNight)';

function perLamp(base: BoxGeometry | null, lamps: Lamps): InstancedBufferGeometry {
	const geometry = new InstancedBufferGeometry();
	if (base) {
		geometry.setIndex(base.index);
		geometry.setAttribute('position', base.getAttribute('position'));
	} else geometry.setIndex([0, 1, 3, 0, 3, 2]);
	geometry.setAttribute('at', new InstancedBufferAttribute(lamps.at, 4));
	geometry.setAttribute('how', new InstancedBufferAttribute(lamps.how, 2));
	geometry.instanceCount = lamps.count;
	if (!base) geometry.setDrawRange(0, 6);
	return geometry;
}

/** The shine around each lamp itself, as damp air and an eye's lens make it. */
export function halos(things: Things): Mesh {
	const material = new ShaderMaterial({
		uniforms: { uNight: shared.uNight },
		vertexShader: /* glsl */ `
			attribute vec4 at;
			attribute vec2 how;
			uniform float uNight;
			varying vec2 vAt;
			varying float vOn;
			void main() {
				vec2 corner = vec2(float(gl_VertexID % 2), float(gl_VertexID / 2)) * 2.0 - 1.0;
				vOn = ${ON};
				vec4 seen = viewMatrix * vec4(at.xyz, 1.0);
				float far = -seen.z;
				// Never smaller than a pixel or so, or the lights of the far city would flicker.
				float size = max(0.55, far * 0.0035);
				vOn *= min(1.0, 0.45 * 0.55 / size + 0.2);
				seen.xy += corner * size * step(0.01, vOn);
				seen.z += 0.45;
				vAt = corner;
				gl_Position = projectionMatrix * seen;
			}`,
		fragmentShader: /* glsl */ `
			varying vec2 vAt;
			varying float vOn;
			void main() {
				float d = length(vAt);
				if (d > 1.0) discard;
				float shine = pow(1.0 - d, 3.0);
				gl_FragColor = vec4(${LAMP_COLOUR} * shine * vOn * 1.4, 0.0);
			}`,
		blending: CustomBlending,
		blendEquation: AddEquation,
		blendSrc: OneFactor,
		blendDst: OneFactor,
		depthWrite: false,
		transparent: true,
		side: DoubleSide
	});
	const mesh = new Mesh(perLamp(null, lampsOf(things)), material);
	mesh.frustumCulled = false;
	mesh.matrixAutoUpdate = false;
	mesh.renderOrder = 5;
	return mesh;
}

const LIGHT = {
	vertex: /* glsl */ `
	attribute vec4 at;
	attribute vec2 how;
	uniform mat4 uView, uLens;
	uniform vec3 uEye;
	uniform float uNight;
	flat varying vec4 vLamp;
	flat varying float vPower;
	void main() {
		float on = ${ON};
		float far = distance(at.xyz, uEye);
		vLamp = at;
		vPower = how.x * on * smoothstep(1500.0, 900.0, far);
		vec3 place = at.xyz + position * 2.0 * at.w * step(0.01, vPower);
		gl_Position = uLens * uView * vec4(place, 1.0);
	}`,
	fragment: /* glsl */ `
	uniform sampler2D tColour;
	uniform highp sampler2D tDepth;
	uniform mat4 uBack;
	uniform vec2 uPixel;
	uniform vec3 uEye;
	uniform float uWet, uDim;
	flat varying vec4 vLamp;
	flat varying float vPower;
	vec3 cityAt(vec2 uv, float depth) {
		vec4 p = uBack * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
		return p.xyz / p.w;
	}
	void main() {
		vec2 uv = gl_FragCoord.xy * uPixel;
		float depth = textureLod(tDepth, uv, 0.0).r;
		if (depth >= 1.0) discard;
		vec3 p = cityAt(uv, depth);
		vec3 way = vLamp.xyz - p;
		float far = length(way);
		if (far > vLamp.w) discard;
		way /= far;
		// The way the surface faces, from its neighbours on the side that is nearer in depth.
		float l = textureLod(tDepth, uv - vec2(uPixel.x, 0.0), 0.0).r;
		float r = textureLod(tDepth, uv + vec2(uPixel.x, 0.0), 0.0).r;
		float d = textureLod(tDepth, uv - vec2(0.0, uPixel.y), 0.0).r;
		float u = textureLod(tDepth, uv + vec2(0.0, uPixel.y), 0.0).r;
		vec3 across = abs(l - depth) < abs(r - depth)
			? p - cityAt(uv - vec2(uPixel.x, 0.0), l) : cityAt(uv + vec2(uPixel.x, 0.0), r) - p;
		vec3 along = abs(d - depth) < abs(u - depth)
			? p - cityAt(uv - vec2(0.0, uPixel.y), d) : cityAt(uv + vec2(0.0, uPixel.y), u) - p;
		vec3 n = normalize(cross(across, along));
		vec3 eye = normalize(uEye - p);
		float facing = max(dot(n, way), 0.0);
		float edge = 1.0 - pow(far / vLamp.w, 4.0);
		float power = vPower * edge * edge / (far * far + 1.5);
		// The picture holds the surface under the night's own faint light; that gives its colour.
		vec3 seen = textureLod(tColour, uv, 0.0).rgb;
		float bright = max(dot(seen, vec3(0.3, 0.6, 0.1)), 1e-5);
		vec3 hue = mix(vec3(1.0), clamp(seen / bright, 0.0, 2.5), 0.65);
		float share = clamp(bright / uDim, 0.05, 0.62);
		vec3 light = hue * share * facing * 0.32;
		float shiny = uWet * smoothstep(0.7, 0.95, n.y);
		light += shiny * 0.9 * pow(max(dot(n, normalize(way + eye)), 0.0), 90.0);
		gl_FragColor = vec4(${LAMP_COLOUR} * light * power, 0.0);
	}`
};

export class LampLight implements Pass {
	private readonly copy = step(
		'uniform sampler2D tFrom; void main() { gl_FragColor = textureLod(tFrom, vUv, 0.0); }',
		{ tFrom: { value: null } }
	);
	private readonly material: ShaderMaterial;
	private readonly scene = new Scene();
	private readonly mesh: Mesh;
	/** three wants a camera; the boxes are placed with the frame's own. */
	private readonly nobody = new OrthographicCamera();

	/** `shown` says whether the layer is on; with it off the picture only passes through. */
	constructor(
		things: Things,
		private shown: () => boolean
	) {
		const u = { uView: { value: new Matrix4() }, uLens: { value: new Matrix4() } };
		this.material = new ShaderMaterial({
			uniforms: {
				...u,
				uBack: { value: new Matrix4() },
				uEye: { value: new Vector3() },
				uPixel: { value: { x: 1, y: 1 } },
				uDim: { value: 0.05 },
				uWet: shared.uWet,
				uNight: shared.uNight,
				tColour: { value: null },
				tDepth: { value: null }
			},
			vertexShader: LIGHT.vertex,
			fragmentShader: LIGHT.fragment,
			side: BackSide,
			depthTest: false,
			depthWrite: false,
			blending: CustomBlending,
			blendEquation: AddEquation,
			blendSrc: OneFactor,
			blendDst: OneFactor,
			toneMapped: false
		});
		this.mesh = new Mesh(perLamp(new BoxGeometry(), lampsOf(things)), this.material);
		this.mesh.frustumCulled = false;
		this.scene.add(this.mesh);
	}

	render: Pass['render'] = (renderer, { colour, depth }, to, frame: Frame) => {
		this.copy.uniforms.tFrom!.value = colour;
		paint(renderer, this.copy, to);
		if (frame.air.night < 0.02 || !this.shown()) return;
		const { camera } = frame;
		const u = this.material.uniforms;
		u.tColour!.value = colour;
		u.tDepth!.value = depth;
		(u.uView!.value as Matrix4).copy(camera.matrixWorldInverse);
		(u.uLens!.value as Matrix4).copy(camera.projectionMatrix);
		(u.uBack!.value as Matrix4).copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
		(u.uEye!.value as Vector3).copy(camera.position);
		const clear = renderer.autoClear;
		renderer.autoClear = false;
		renderer.setRenderTarget(to);
		renderer.render(this.scene, this.nobody);
		renderer.autoClear = clear;
	};

	size(width: number, height: number): void {
		const pixel = this.material.uniforms.uPixel!.value as { x: number; y: number };
		pixel.x = 1 / width;
		pixel.y = 1 / height;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.material.dispose();
		this.copy.dispose();
	}
}
