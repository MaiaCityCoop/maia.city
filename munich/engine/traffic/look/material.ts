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
import { weathered } from '../../surface';
import { MOTION, STUFF } from '../models/shape';
import { KINDS_OF_STUFF, stuffTable } from './stuff';

/** Rows of four numbers per vehicle: paint and lamps, motion, writing. */
const ROWS = 3;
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
	short: 128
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
vStuff = part.x;
vPaper = uv;
{
	int how = int(part.y + 0.5);
	vec3 p = transformed, n = objectNormal;
	if (how == ${MOTION.wheel} || how == ${MOTION.front} || how == ${MOTION.crank})
		roll(p, n, pivot, how == ${MOTION.crank} ? vMove.z : vMove.x);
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
varying vec3 vBody;
varying vec3 vSeen;
varying vec2 vPaper;
uniform vec4 uLooks[${KINDS_OF_STUFF}];
uniform vec4 uShines[${KINDS_OF_STUFF}];
uniform sampler2D uPaper;
uniform float uLamps;
bool lamp(float bit) { return mod(floor(vPaint.w / bit), 2.0) > 0.5; }
vec4 papers = vec4(0.0);
/** What stands behind a dark window: seat backs, head rests and the light from the other side. */
vec3 cabin(vec3 at, vec3 way) {
	float seat = 0.0;
	for (int i = 0; i < 2; i++) {
		float z = vText.w - float(i) * 0.95;
		float t = (z - at.z) / (abs(way.z) < 1e-3 ? 1e-3 : way.z);
		if (t < 0.0) continue;
		vec3 h = at + way * t;
		vec2 head = vec2(abs(h.x) - 0.36, h.y - vText.z);
		float rest = 1.0 - smoothstep(0.03, 0.05, length(max(abs(head) - vec2(0.09, 0.05), 0.0)));
		vec2 low = max(abs(head + vec2(0.0, 0.62)) - vec2(0.17, 0.42), 0.0);
		float back = 1.0 - smoothstep(0.05, 0.08, length(low));
		seat = max(seat, max(rest, back) * step(abs(h.x), 0.75));
	}
	return mix(vec3(0.026, 0.028, 0.03), vec3(0.007), seat);
}
/** Into a bus or a tram: seats below, light from the windows across, poles to hold on to. */
vec3 saloon(vec3 at, vec3 way) {
	float side = abs(way.x) < 1e-3 ? 1e-3 : way.x;
	float t = ((way.x > 0.0 ? 1.05 : -1.05) - at.x) / side;
	vec3 far = at + way * max(t, 0.0);
	float across = smoothstep(1.05, 1.15, far.y) * smoothstep(2.4, 2.3, far.y) * smoothstep(0.03, 0.06, abs(fract(far.z / 1.4) - 0.5) - 0.02);
	vec3 half1 = at + way * max((0.45 * sign(way.x) - at.x) / side, 0.0);
	float seats = step(half1.y, 1.45) * step(0.25, fract(half1.z / 0.8));
	float pole = 1.0 - smoothstep(0.012, 0.03, abs(fract(half1.z / 2.1) - 0.5) * 2.1);
	vec3 c = mix(vec3(0.02, 0.021, 0.023), vec3(0.16, 0.18, 0.2), across);
	c = mix(c, vec3(0.012, 0.02, 0.05), seats);
	return mix(c, vec3(0.2, 0.16, 0.02), pole * 0.7);
}
`;

const COLOUR = /* glsl */ `
int stuff = int(vStuff + 0.5);
vec4 look = uLooks[stuff], shine = uShines[stuff];
diffuseColor.rgb = look.rgb;
if (stuff == ${STUFF.paint} || stuff == ${STUFF.shirt}) diffuseColor.rgb = vPaint.rgb;
if (stuff == ${STUFF.glass} && vText.z > 0.0)
	diffuseColor.rgb = cabin(vBody, normalize(vSeen));
if (stuff == ${STUFF.pane}) diffuseColor.rgb = saloon(vBody, normalize(vSeen));
// Jeans, black, sand and grey; hair from blond to black, or a helmet.
float whose = vMove.w * 5.0;
if (stuff == ${STUFF.trousers})
	diffuseColor.rgb = whose < 2.0 ? look.rgb : whose < 3.2 ? vec3(0.012) : whose < 4.0 ? vec3(0.26, 0.2, 0.13) : vec3(0.1);
if (stuff == ${STUFF.helmet})
	diffuseColor.rgb = whose < 1.0 ? vec3(0.25, 0.15, 0.06) : whose < 2.6 ? look.rgb : whose < 3.6 ? vec3(0.05, 0.025, 0.012)
		: whose < 4.3 ? vec3(0.5) : vec3(0.02, 0.05, 0.11);
// A headlight is a dark housing with a row of small lenses; far away they run together.
float led = 0.55;
if (stuff == ${STUFF.headlight}) {
	float cell = abs(vBody.x) / 0.115 + 0.5;
	float near = 1.0 - smoothstep(0.15, 0.5, fwidth(cell));
	led = mix(led, smoothstep(0.4, 0.26, abs(fract(cell) - 0.5)), near);
	diffuseColor.rgb *= mix(0.16, 1.1, led);
}
if (stuff == ${STUFF.box}) diffuseColor.rgb = fract(whose) < 0.4 ? look.rgb : fract(whose) < 0.6 ? vec3(0.02, 0.05, 0.12)
	: fract(whose) < 0.8 ? vec3(0.02, 0.09, 0.06) : vec3(0.3);
if (stuff == ${STUFF.plate} || stuff == ${STUFF.display} || stuff == ${STUFF.number} || stuff == ${STUFF.sign}) {
	vec2 cell = stuff == ${STUFF.plate}
		? vec2(mod(vText.y, 4.0), 24.0 + floor(vText.y / 4.0))
		: vec2(mod(vText.x, 2.0) * 2.0, floor(vText.x / 2.0));
	vec2 wide = stuff == ${STUFF.plate} ? vec2(1.0, 1.0) : vec2(2.0, 1.0);
	if (stuff == ${STUFF.number}) wide = vec2(0.5, 1.0);
	if (stuff == ${STUFF.sign}) { cell = vec2(0.0, 31.0); wide = vec2(1.0); }
	papers = texture2D(uPaper, vec2((cell.x + vPaper.x * wide.x) / 4.0, 1.0 - (cell.y + 1.0 - vPaper.y) / 32.0));
	if (stuff == ${STUFF.plate} || stuff == ${STUFF.sign}) diffuseColor.rgb = papers.rgb;
}
`;

const ROUGH = /* glsl */ `
roughnessFactor = look.a;
if (stuff == ${STUFF.paint} && lamp(16.0)) shine.x = 0.0;
`;

/** Lamps shine by themselves. Their strength follows the eye, which opens at night. */
const GLOW = /* glsl */ `
{
	vec3 lit = vec3(0.0);
	float blink = step(0.5, fract(uTime * 1.45 + vMove.w));
	if (stuff == ${STUFF.headlight} && lamp(1.0))
		lit = vec3(1.0, 0.94, 0.84) * uLamps * mix(0.28, 3.6, led);
	if (stuff == ${STUFF.taillight}) {
		if (lamp(1.0)) lit = vec3(1.0, 0.012, 0.01) * uLamps * 0.22;
		if (lamp(2.0)) lit = vec3(1.0, 0.016, 0.012) * uLamps * 0.9;
	}
	if ((stuff == ${STUFF.left} && lamp(4.0)) || (stuff == ${STUFF.right} && lamp(8.0)))
		lit = vec3(1.0, 0.3, 0.01) * uLamps * 1.1 * blink;
	if (stuff == ${STUFF.display} || stuff == ${STUFF.number}) lit = papers.rgb * uLamps * 0.5;
	if (stuff == ${STUFF.sign}) lit = papers.rgb * (uNight * 0.9 + 0.03) * step(1.0, vPaint.w);
	if (stuff == ${STUFF.pane} && lamp(32.0)) {
		// Lit from inside: bright under the ceiling, darker by the seats, a post now and then.
		float high = smoothstep(0.9, 2.6, vBody.y);
		float body = cityNoise(vec2(vBody.z * 2.3 + vMove.w * 40.0, floor(vBody.x)));
		float heads = smoothstep(1.35, 1.75, vBody.y + body * 0.5);
		lit = vec3(1.0, 0.9, 0.74) * uNight * 0.55 * (0.25 + 0.75 * high) * mix(0.3, 1.0, heads);
	}
	totalEmissiveRadiance += lit;
}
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
			uPaper: paper
		});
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
				vSeen = (vCity - cameraPosition) * mat3(batchingMatrix);`
			);
		const twice = shader.vertexShader.lastIndexOf('#include <begin_vertex>');
		shader.vertexShader =
			shader.vertexShader.slice(0, twice) + shader.vertexShader.slice(twice + 23);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <metalnessmap_fragment>',
				'#include <metalnessmap_fragment>\nmetalnessFactor = shine.x * (1.0 - cityLying);'
			)
			.replace(
				'#include <lights_physical_fragment>',
				'#include <lights_physical_fragment>\nmaterial.clearcoat = shine.y * (1.0 - cityLying);'
			)
			.replace('float cityLying = ', 'float cityLying = (lamp(64.0) ? 1.0 : 0.25) * ');
	};
	const key = material.customProgramCacheKey();
	material.customProgramCacheKey = () => `vehicle ${key}`;
	return { material, lamps, paper };
}
