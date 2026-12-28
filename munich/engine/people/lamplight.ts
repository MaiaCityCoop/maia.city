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
import { SHARE_GLSL } from '../render/gather/finer';
import { eye } from '../render/ambient';
import type { Pass } from '../render/pipeline';
import { paint, step } from '../render/quad';
import { shared } from '../surface';
import type { Thing, ThingKind } from './catalog';
import { sky } from '../sky/uniforms';
import { LIGHT_AT } from './models/lamps';
import { LAMP_COLOUR, PER_THING } from './thing-glsl';
import type { Things } from './things';

/** Metres a lamp reaches, and how strong it is. */
const REACH: Partial<Record<ThingKind, readonly [number, number]>> = {
	mast: [27, 150],
	candelabra: [24, 72],
	cluster: [24, 78],
	hung: [18, 60]
};

/** A street lamp is no bare bulb: its glass sends little straight down and most of it out to the
 * sides, so that the paving between two lamps is nearly as bright as at their feet, and only the rest
 * goes level at the houses or up. */
const THROWN = { foot: 0.62, most: 2.4, level: 0.4, from: 0.3 };

/** How much of its light a lamp sends one way against a bare bulb; `down` is the cosine of the angle
 * to straight down. The shader below has the same sum. */
export function thrown(down: number): number {
	const t = Math.min(Math.max(down / THROWN.from, 0), 1);
	const out = Math.min(THROWN.foot / Math.max(down, 0.05) ** 3, THROWN.most);
	return THROWN.level + (out - THROWN.level) * t * t * (3 - 2 * t);
}
const THROWS = /* glsl */ `
	float thrown(float down) {
		float s = max(down, 0.05);
		float sides = min(${THROWN.foot} / (s * s * s), ${THROWN.most.toFixed(1)});
		return mix(${THROWN.level}, sides, smoothstep(0.0, ${THROWN.from}, down));
	}`;

/** Metres a lamp hung on a wire is over the street. */
const HUNG = 6;

/** One row per lamp: where its light is and how far it reaches; how strong it is, when it comes on
 * and how high over the ground it hangs. Whoever draws both the shine and the light of the same lamps
 * hands these to both, and they lie on the card once. */
export type Lamps = { at: InstancedBufferAttribute; how: InstancedBufferAttribute; count: number };
type Held = Pick<Things, 'rows'> & {
	list: readonly Pick<Thing, 'kind' | 'x' | 'z' | 'heading' | 'extra'>[];
};
export function lampsOf(things: Held | Lamps): Lamps {
	if ('count' in things) return things;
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
		how.push(reach[1], t.extra, up > 0 ? up : HUNG);
	});
	return {
		at: new InstancedBufferAttribute(new Float32Array(at), 4),
		how: new InstancedBufferAttribute(new Float32Array(how), 3),
		count: how.length / 3
	};
}

const ON = 'smoothstep(0.15 + how.y * 0.4, 0.3 + how.y * 0.4, uNight)';

function perLamp(base: BoxGeometry | null, lamps: Lamps): InstancedBufferGeometry {
	const geometry = new InstancedBufferGeometry();
	if (base) {
		geometry.setIndex(base.index);
		geometry.setAttribute('position', base.getAttribute('position'));
	} else geometry.setIndex([0, 1, 3, 0, 3, 2]);
	geometry.setAttribute('at', lamps.at);
	geometry.setAttribute('how', lamps.how);
	geometry.instanceCount = lamps.count;
	if (!base) geometry.setDrawRange(0, 6);
	return geometry;
}

/** The shine around each lamp itself, as damp air and an eye's lens make it. */
export function halos(things: Held | Lamps): Mesh {
	const material = new ShaderMaterial({
		uniforms: { uNight: shared.uNight },
		vertexShader: /* glsl */ `
			attribute vec4 at;
			attribute vec3 how;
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

/** How far light wraps about round things: 0 not at all, 1 to the very back. */
const WRAP = '0.35';
/** Metres to each side over which a surface's slope is taken. */
const SPREAD = '0.025';
/**
 * The way a surface faces, from the depths around it. Close by a cheek or an arm is a dozen flat
 * triangles, and each would catch the lamp for itself. So there the ways of four places close by
 * count as well, as far as they lie on the same thing. The more they differ the rounder the thing
 * is, and light wraps a little about it (w); on paving and walls they agree and nothing changes.
 */
const ROUND = /* glsl */ `
	/** From the neighbour on one side to the one on the other, or from p where one is over an edge. */
	vec3 along_(vec2 uv, vec3 p, vec2 off) {
		vec3 a = cityAt(uv - off, textureLod(tDepth, uv - off, 0.0).r);
		vec3 b = cityAt(uv + off, textureLod(tDepth, uv + off, 0.0).r);
		float left = distance(a, p), right = distance(b, p);
		return left < right * 0.6 ? p - a : right < left * 0.6 ? b - p : b - a;
	}
	vec3 wayOut(vec2 uv, vec3 p, vec2 off) {
		return normalize(cross(along_(uv, p, vec2(off.x, 0.0)), along_(uv, p, vec2(0.0, off.y))));
	}
	vec4 facesAt(vec2 uv, vec3 p, float spread) {
		vec2 off = max(uPixel, spread * vec2(uPixel.x / uPixel.y, 1.0));
		vec3 n = wayOut(uv, p, off);
		// Farther off nobody sees a facet.
		if (off.y < uPixel.y * 4.0) return vec4(n, 0.0);
		vec3 sum = n;
		float all = 1.0;
		for (int i = 0; i < 4; i++) {
			vec2 at = uv + off * 0.8 * vec2(i < 2 ? 1.0 : -1.0, (i & 1) == 0 ? 1.0 : -1.0);
			vec3 q = cityAt(at, textureLod(tDepth, at, 0.0).r);
			vec3 m = wayOut(at, q, off * 0.8);
			float same = step(abs(dot(q - p, n)), ${SPREAD} * 0.8) * smoothstep(0.2, 0.7, dot(m, n));
			sum += m * same;
			all += same;
		}
		float whole = length(sum);
		return vec4(sum / whole, ${WRAP} * smoothstep(0.0004, 0.01, 1.0 - whole / all));
	}`;
const LIGHT = {
	vertex: /* glsl */ `
	attribute vec4 at;
	attribute vec3 how;
	uniform mat4 uView, uLens;
	uniform vec3 uEye;
	uniform float uNight;
	flat varying vec4 vLamp;
	flat varying float vPower, vFoot, vSpread;
	void main() {
		float on = ${ON};
		float far = distance(at.xyz, uEye);
		// Counted from the eye: a kilometre from the city's middle a number holds no tenth of a
		// millimetre any more, and the slopes taken from it laid a weave over every wall.
		vLamp = vec4(at.xyz - uEye, at.w);
		vFoot = how.z;
		vSpread = ${SPREAD} * 0.5 * uLens[1][1];
		vPower = how.x * on * smoothstep(1500.0, 900.0, far);
		vec3 place = at.xyz + position * 2.0 * at.w * step(0.01, vPower);
		gl_Position = uLens * uView * vec4(place, 1.0);
	}`,
	fragment: /* glsl */ `
	${SHARE_GLSL}
	uniform sampler2D tColour;
	uniform highp sampler2D tDepth, tSeen;
	uniform mat4 uBack;
	uniform vec2 uPixel;
	uniform vec3 uWalls;
	uniform float uWet, uWhiteWall, uBare;
	flat varying vec4 vLamp;
	flat varying float vPower, vFoot, vSpread;
	/** What a pixel shows, in metres from the eye. */
	vec3 cityAt(vec2 uv, float depth) {
		vec4 p = uBack * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
		return p.xyz / p.w;
	}
	${THROWS}
	${ROUND}
	void main() {
		vec2 uv = gl_FragCoord.xy * uPixel;
		float depth = textureLod(tDepth, uv, 0.0).r;
		if (depth >= 1.0) discard;
		vec3 p = cityAt(uv, depth);
		vec3 way = vLamp.xyz - p;
		float far = length(way);
		if (far > vLamp.w) discard;
		way /= far;
		vec4 turned = facesAt(uv, p, vSpread / length(p));
		vec3 n = turned.xyz;
		vec3 eye = normalize(-p);
		float facing = max((dot(n, way) + turned.w) / (1.0 + turned.w), 0.0);
		float edge = 1.0 - pow(far / vLamp.w, 4.0);
		float power = thrown(way.y) * edge * edge / (far * far + 1.5);
		// The picture holds the surface under the light of the hour, from sky and walls; against what
		// white would send back at this very spot, that gives its colour. Its alpha says what share of
		// that light was not dimmed by the shade of the spot (render/compose.ts): skin and hair bring
		// their own, and would seem twice as white if the shade were taken off them once more.
		vec4 here = textureLod(tColour, uv, 0.0);
		vec3 seen = here.rgb;
		float bright = max(dot(seen, vec3(0.3, 0.6, 0.1)), 1e-5);
		vec3 hue = mix(vec3(1.0), clamp(seen / bright, 0.0, 2.5), 0.65);
		vec2 open = textureLod(tSeen, uv, 0.0).rb;
		open.y = max(open.y, uBare);
		float dim = mix(uWalls.g, 1.0, open.x) * max(open.y, 0.2);
		float white = uWhiteWall * mix(dim, mix(1.0, open.y, 0.33), clamp(shareOf(here.a), 0.0, 1.0));
		float share = clamp(bright / white, 0.05, 0.62);
		// The paving under the lamp sends on what falls on it: walls, eaves and coats are lit from
		// below, the more the nearer, and the upper floors sink into the dark.
		vec3 pool = vec3(vLamp.x, vLamp.y - vFoot, vLamp.z) - p;
		float low = length(pool);
		float back = (0.5 + 0.5 * dot(n, pool / low)) * 0.17 * edge / (low * low + 26.0);
		float shiny = uWet * smoothstep(0.7, 0.95, n.y);
		vec3 light = hue * share * (facing * 0.46 * power + back);
		light += power * shiny * 0.9 * pow(max(dot(n, normalize(way + eye)), 0.0), 90.0);
		gl_FragColor = vec4(${LAMP_COLOUR} * light * vPower, 0.0);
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
		things: Held | Lamps,
		private shown: () => boolean
	) {
		const u = { uView: { value: new Matrix4() }, uLens: { value: new Matrix4() } };
		this.material = new ShaderMaterial({
			uniforms: {
				...u,
				uBack: { value: new Matrix4() },
				uEye: { value: new Vector3() },
				uPixel: { value: { x: 1, y: 1 } },
				uWhiteWall: sky.uWhiteWall,
				uWalls: sky.uWalls,
				uBare: eye.uBare,
				tSeen: { value: null },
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

	/** By day no lamp is lit. */
	idle({ air }: Frame): boolean {
		return air.night < 0.02 || !this.shown();
	}

	render: Pass['render'] = (renderer, { colour, depth, seen }, to, frame: Frame) => {
		this.copy.uniforms.tFrom!.value = colour;
		paint(renderer, this.copy, to);
		if (this.idle(frame)) return;
		const { camera } = frame;
		const u = this.material.uniforms;
		u.tColour!.value = colour;
		u.tDepth!.value = depth;
		u.tSeen!.value = seen;
		(u.uView!.value as Matrix4).copy(camera.matrixWorldInverse);
		(u.uLens!.value as Matrix4).copy(camera.projectionMatrix);
		(u.uBack!.value as Matrix4)
			.copy(camera.matrixWorld)
			.setPosition(0, 0, 0)
			.multiply(camera.projectionMatrixInverse);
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
