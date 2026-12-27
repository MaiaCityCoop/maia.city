// The one material of every vehicle. Each corner knows its stuff and its motion, each vehicle has
// three rows of numbers in a small texture; wheels, legs and lamps all move in here.
import {
	DataTexture,
	FloatType,
	type MeshDepthMaterial,
	MeshPhysicalMaterial,
	NearestFilter,
	RGBAFormat,
	type Texture
} from 'three';
import { sky } from '../../sky/uniforms';
import { weathered } from '../../surface';
import { MOTION, STUFF } from '../models/shape';
import { INSIDE_VIEWS } from './cabin';
import { COLOUR, DENTS, FACES_HEAD, GLOW, ROUGH } from './faces';
import { AXES, MIRRORED, STREET } from './street';
import { KINDS_OF_STUFF, stuffTable } from './stuff';

/** Rows of four numbers per vehicle: paint and lamps, motion, writing, the houses beside it. */
const ROWS = 4;
/** Lamps that are on, added up. */
export const LAMP = {
	low: 1,
	brake: 2,
	left: 4,
	right: 8,
	taxi: 16,
	cabin: 32,
	parked: 64,
	/** Another car stands close in front, so the beam ends at its bumper. */
	short: 128,
	/** The thin line of light that newer cars show by day. 256 is taken by move/paint.ts. */
	day: 512
} as const;

/** Numbers for each vehicle, read by the shader. */
export class Cards {
	readonly data: Float32Array;
	readonly texture: DataTexture;

	constructor(count: number) {
		const high = Math.max(Math.ceil((count * ROWS) / 192), 1);
		this.data = new Float32Array(192 * high * 4);
		this.texture = new DataTexture(this.data, 192, high, RGBAFormat, FloatType);
		this.texture.minFilter = this.texture.magFilter = NearestFilter;
		this.texture.needsUpdate = true;
	}

	/** Where the numbers of one vehicle begin. */
	at(id: number): number {
		return id * ROWS * 4;
	}
}

const VERTEX_HEAD = /* glsl */ `
attribute vec2 part;
attribute vec3 pivot;
uniform highp sampler2D uCards;
flat varying float vStuff;
flat varying vec4 vPaint;
flat varying vec4 vMove;
flat varying vec4 vText;
flat varying vec4 vSides;
varying vec3 vBody;
varying vec3 vSeen;
varying vec2 vPaper;
vec4 card(int row) {
	int i = int(getIndirectIndex(gl_DrawID)) * ${ROWS} + row;
	return texelFetch(uCards, ivec2(i % 192, i / 192), 0);
}
vec2 spin(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
/** Turns about the x axis: y towards z. */
void roll(inout vec3 p, inout vec3 n, vec3 at, float a) {
	p.yz = spin(p.yz - at.yz, a) + at.yz;
	n.yz = spin(n.yz, a);
}
/** Turns about the upright axis: z towards x. */
void steer(inout vec3 p, inout vec3 n, vec3 at, float a) {
	p.zx = spin(p.zx - at.zx, a) + at.zx;
	n.zx = spin(n.zx, a);
}
const vec2 HIP = vec2(0.66, -0.2);
const float THIGH = 0.44, SHIN = 0.45, PEDAL = 0.165;
/** A rider's leg: hip and pedal are given, the knee follows from the length of the bones. */
void leg(inout vec3 p, inout vec3 n, vec3 bb, float turn, bool shin) {
	vec2 foot = PEDAL * vec2(cos(turn), sin(turn)) + vec2(0.07, -0.05);
	vec2 way = foot - HIP;
	float d = min(length(way), THIGH + SHIN - 0.005);
	float down = atan(way.y, -way.x);
	float bend = acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2.0 * THIGH * d), -1.0, 1.0));
	float thigh = down + bend;
	vec2 knee = HIP + THIGH * vec2(-cos(thigh), sin(thigh));
	vec2 from = shin ? knee : HIP;
	vec2 rest = foot - knee;
	float a = shin ? atan(rest.y, -rest.x) : thigh;
	// The bone hangs straight down in the model; turning it by -a swings it forward.
	vec2 local = p.yz - bb.yz;
	p.yz = bb.yz + from + spin(local, -a);
	n.yz = spin(n.yz, -a);
}
`;

const MOVE = /* glsl */ `
vPaint = card(0);
vMove = card(1);
vText = card(2);
vSides = card(3);
vStuff = part.x;
vPaper = uv;
{
	int how = int(part.y + 0.5);
	vec3 p = transformed, n = objectNormal;
	if (how == ${MOTION.wheel} || how == ${MOTION.front} || how == ${MOTION.crank})
		roll(p, n, pivot, how == ${MOTION.crank} ? vMove.z : vMove.x);
	if (how == ${MOTION.wheel} || how == ${MOTION.front}) {
		// Rubber gives under the load: flat where it stands, and a little wider there.
		p.y -= 0.012;
		p.x += sign(p.x) * 0.014 * smoothstep(0.075, 0.0, p.y) * step(0.3, abs(p.x));
		p.y = max(p.y, 0.0);
	}
	if (how == ${MOTION.front} || how == ${MOTION.fork}) steer(p, n, how == ${MOTION.fork} ? pivot : vec3(pivot.x, 0.0, pivot.z), vMove.y);
	if (how == ${MOTION.thighL} || how == ${MOTION.shinL}) leg(p, n, pivot, vMove.z, how == ${MOTION.shinL});
	if (how == ${MOTION.thighR} || how == ${MOTION.shinR}) leg(p, n, pivot, vMove.z + 3.14159, how == ${MOTION.shinR});
	if (how == ${MOTION.taxi} && mod(floor(vPaint.w / 16.0), 2.0) < 0.5) p = pivot;
	transformed = p;
	objectNormal = n;
	vBody = p;
}
`;

const FRAGMENT_HEAD = /* glsl */ `
flat varying float vStuff;
flat varying vec4 vPaint;
flat varying vec4 vMove;
flat varying vec4 vText;
flat varying vec4 vSides;
varying vec3 vBody;
varying vec3 vSeen;
varying vec2 vPaper;
uniform vec4 uLooks[${KINDS_OF_STUFF}];
uniform vec4 uShines[${KINDS_OF_STUFF}];
uniform sampler2D uPaper;
uniform float uLamps;
${AXES}
${FACES_HEAD}
`;

/** The shadow of a vehicle: the same motion, so a leg's shadow follows the leg. */
export function vehicleDepth(cards: Cards, material: MeshDepthMaterial): MeshDepthMaterial {
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uCards = { value: cards.texture };
		shader.vertexShader = shader.vertexShader
			.replace('#include <batching_pars_vertex>', `#include <batching_pars_vertex>\n${VERTEX_HEAD}`)
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>\nvec3 objectNormal = vec3(0.0, 1.0, 0.0);\n${MOVE}`
			);
	};
	material.customProgramCacheKey = () => 'vehicle shadow';
	return material;
}

export type Paint = {
	material: MeshPhysicalMaterial;
	/** How bright lamps look: little by day, much more to an eye used to the night. */
	lamps: { value: number };
	paper: { value: Texture | null };
};

type Source = { vertexShader: string; fragmentShader: string };

/** Doors, wheels and wipers move, and every vehicle stands in its own place. */
function moved(shader: Source): void {
	shader.vertexShader = shader.vertexShader
		.replace('#include <batching_pars_vertex>', `#include <batching_pars_vertex>\n${VERTEX_HEAD}`)
		// The normal is used before the place is known, so both move first of all.
		.replace(
			'#include <beginnormal_vertex>',
			`#include <beginnormal_vertex>\n#include <begin_vertex>\n${MOVE}`
		)
		.replace(
			'vCity = (modelMatrix * cityAt).xyz;',
			`cityAt = batchingMatrix * cityAt;
			cityUp = mat3(batchingMatrix) * cityUp;
			vCity = (modelMatrix * cityAt).xyz;
			vSeen = (vCity - cameraPosition) * mat3(batchingMatrix);
			// The wheels have turned by now; from here on these numbers say where ahead is.
			vMove.yz = normalize(batchingMatrix[2].xz);`
		);
	const twice = shader.vertexShader.lastIndexOf('#include <begin_vertex>');
	shader.vertexShader = shader.vertexShader.slice(0, twice) + shader.vertexShader.slice(twice + 23);
}

/** Lacquer, panes and lamps, and the street that they mirror. */
function lacquered(shader: Source): void {
	shader.fragmentShader = shader.fragmentShader
		.replace(
			'#include <metalnessmap_fragment>',
			'#include <metalnessmap_fragment>\nmetalnessFactor = shine.x * (1.0 - cityLying);'
		)
		.replace(
			'#include <lights_physical_fragment>',
			`#include <lights_physical_fragment>
			material.clearcoat = shine.y * (1.0 - cityLying) * (1.0 - soiled * 0.8);
			material.clearcoatRoughness += soiled * 0.35;
			// Three times what real lacquer gives back: the film curve swallows most of every faint
			// reflection, and a black car would lose the street it stands in.
			// Panes stay as they are, or nobody could look through one at a slant.
			bool pane1 = stuff == ${STUFF.glass} || stuff == ${STUFF.pane};
			bool lens1 = stuff >= ${STUFF.headlight} && stuff <= ${STUFF.right};
			material.clearcoatF0 = vec3(pane1 || lens1 ? 0.05 : mix(0.16, 0.1, uNight));
			material.clearcoatF90 = pane1 || lens1 ? 0.5 : 0.9;
			// A windscreen of a tram leans back: only its top finds the sky, or it would turn to milk.
			if (stuff == ${STUFF.pane} && vPaper.x > 0.5) {
				float high = smoothstep(1.95, 2.42, vBody.y);
				material.clearcoatF0 = vec3(mix(0.022, 0.055, high));
				material.clearcoatF90 = mix(0.2, 0.42, high);
			}`
		)
		.replace('#include <clearcoat_normal_fragment_maps>', DENTS)
		.replace(
			'#include <envmap_physical_pars_fragment>',
			`#include <envmap_physical_pars_fragment>\n${STREET}\n#ifdef USE_ENVMAP\n${INSIDE_VIEWS}\n#endif`
		)
		.replace('#include <lights_fragment_maps>', MIRRORED)
		.replace('float cityLying = ', 'float cityLying = (lamp(64.0) ? 1.0 : 0.25) * ');
}

export function vehiclePaint(cards: Cards): Paint {
	const material = new MeshPhysicalMaterial({ roughness: 0.4, metalness: 0, clearcoat: 1 });
	material.clearcoatRoughness = 0.04;
	weathered(material, {
		soak: 0.08,
		film: 0.08,
		head: FRAGMENT_HEAD,
		colour: COLOUR,
		rough: ROUGH,
		glow: GLOW
	});
	const { looks, shines } = stuffTable();
	const lamps = { value: 1 };
	const paper = { value: null as Texture | null };
	const base = material.onBeforeCompile.bind(material);
	material.onBeforeCompile = (shader, renderer) => {
		base(shader, renderer);
		Object.assign(shader.uniforms, {
			uCards: { value: cards.texture },
			uLooks: { value: looks },
			uShines: { value: shines },
			uLamps: lamps,
			uPaper: paper,
			uLand: sky.uLand,
			uFill: sky.uFill
		});
		moved(shader);
		lacquered(shader);
	};
	const key = material.customProgramCacheKey();
	material.customProgramCacheKey = () => `vehicle ${key}`;
	return { material, lamps, paper };
}
