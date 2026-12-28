// Trees, bridges and houses mirrored in the water. The material already reflects the sky; this
// step follows the reflected ray through the finished picture and, where it meets something, puts
// that in the sky's place. What the picture does not show stays sky, so nothing ever pops.
import {
	type Scene,
	type ShaderMaterial,
	type Texture,
	Vector2,
	Vector3,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import type { Frame } from '../part';
import type { Pass } from '../render/pipeline';
import { paint, READ, step } from '../render/quad';
import { LEVELS } from '../render/quality';
import { sky as heaven } from '../sky/uniforms';
import { shared } from '../surface';
import { ATLAS_GLSL, FIND_GLSL } from './glsl/atlas';
import { SKIN_GLSL } from './glsl/skin';
import type { WaterUniforms } from './material';

const TRACE = /* glsl */ `
/** Walks a ray from a place in the eye's own frame until the picture's depth is nearer. */
bool meets(vec3 from, vec3 way, float turn, out vec2 uv, out float away) {
	float reach = min(400.0, -from.z * 8.0 + 60.0);
	if (from.z + way.z * reach > -uRange.x * 2.0) reach = (-uRange.x * 2.0 - from.z) / way.z;
	vec3 to = from + way * reach;
	vec2 a = onScreen(from), b = onScreen(to);
	float nearA = 1.0 / -from.z, nearB = 1.0 / -to.z;
	// Only the part of the way that the picture shows is worth steps.
	vec2 d = b - a;
	float cut = 1.0;
	if (d.x > 1e-6) cut = min(cut, (1.0 - a.x) / d.x); else if (d.x < -1e-6) cut = min(cut, -a.x / d.x);
	if (d.y > 1e-6) cut = min(cut, (1.0 - a.y) / d.y); else if (d.y < -1e-6) cut = min(cut, -a.y / d.y);
	float last = 0.0, hit = -1.0, maybe = -1.0, least = 0.35;
	bool before = true;
	for (int i = 1; i <= STEPS; i++) {
		float t = (float(i) - 1.0 + turn) / float(STEPS);
		t *= cut * mix(t, 1.0, 0.25);
		float ray = 1.0 / mix(nearA, nearB, t);
		bool behind = ray > farAt(mix(a, b, t));
		if (behind && before) {
			// Somewhere since the last step the ray went behind something. Where exactly?
			float from_ = last, to_ = t;
			for (int k = 0; k < 6; k++) {
				float mid = 0.5 * (from_ + to_);
				if (1.0 / mix(nearA, nearB, mid) > farAt(mix(a, b, mid))) to_ = mid; else from_ = mid;
			}
			// It meets what it reaches; behind a nearer leaf it only passes, and goes on.
			float there = 1.0 / mix(nearA, nearB, to_);
			float past = there - farAt(mix(a, b, to_));
			if (past < 0.4 + there * 0.03) { hit = to_; break; }
			// Between trunks it slips through, and what stands behind them is hidden from the eye.
			// More of the same wood is a far better guess than the bright sky.
			if (past < least * there) { least = past / there; maybe = to_; }
		}
		before = !behind;
		last = t;
	}
	away = reach;
	if (hit < 0.0) hit = maybe;
	if (hit < 0.0) {
		// Nothing in the way: the ray ends in the sky, if the picture shows it there.
		uv = onScreen(way * 4000.0);
		if (way.z > -0.02 || uv.y > 1.0 || uv.y < 0.0 || uv.x < 0.0 || uv.x > 1.0) return false;
		away = 4000.0;
		return farAt(uv) >= uRange.y * 0.6;
	}
	uv = mix(a, b, hit);
	away = length(vec3((uv * 2.0 - 1.0) * uLens, -1.0) * farAt(uv) - from);
	return true;
}`;

const MIRROR = /* glsl */ `
${READ}
uniform sampler2D tColour;
uniform samplerCube tEnv;
uniform float uSkySteps;
uniform highp sampler2D tDepth;
uniform float uTime, uWet, uEnv;
uniform vec3 uThick;
uniform vec2 uLens;
uniform mat4 uEye;
uniform vec3 uFrom;
${ATLAS_GLSL}
${FIND_GLSL}
${SKIN_GLSL}
/** Which blur of the sky's picture belongs to a roughness: three's own rule. */
float skyStep(float rough) { return uSkySteps * rough * (2.0 - rough); }
float farAt(vec2 uv) { return metres(textureLod(tDepth, uv, 0.0).r); }
vec2 onScreen(vec3 p) { return p.xy / (-p.z * uLens) * 0.5 + 0.5; }
vec3 wayAt(vec2 uv) { return mat3(uEye) * vec3((uv * 2.0 - 1.0) * uLens, -1.0); }
${TRACE}
/** Light without the sky in it. All colours give way by one share, or blue would go first and leave
 * a rusty shore; the share least of the light always stays. */
vec3 without(vec3 lit, vec3 sky, float least) {
	vec3 spare = lit * (1.0 - least) / max(sky, vec3(1e-6));
	return lit - sky * clamp(min(spare.r, min(spare.g, spare.b)), 0.0, 1.0);
}
/** Share of the water's light that comes through the fog between it and the eye: the picture this is
 * laid over has its fog already, so a mirrored tree far off must be as pale as the water is. */
float through(float rise, float way) {
	float here = exp(-max(uFrom.y, 0.0) / uThick.z), k = rise / uThick.z;
	float thick = abs(k * way) < 1e-3 ? here * way : here * (1.0 - exp(-clamp(k * way, -60.0, 60.0))) / k;
	return exp(-uThick.y * thick);
}
void main() {
	vec4 lit = texelFetch(tColour, ivec2(gl_FragCoord.xy), 0);
	gl_FragColor = lit;
	float far = metres(texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r);
	if (far > 2500.0) return;
	vec3 way = wayAt(vUv);
	if (way.y > -1e-4) return;
	vec3 here = uFrom + way * far;
	vec2 at = here.xz, tile = tileAt(at);
	if (tile.x < -0.5) return;
	vec2 local = inTile(at);
	vec4 bed = bedAt(tile.x, local);
	if (bed.z < -0.3) return;
	bed.y += gnawed(at, bed.y, bed.z, bed.w);
	vec4 flow = flowAt(tile.x, local);
	// The mesh heaves by what the bake says, not by the ragged line of it.
	float swell = flow.z;
	flow.z = brokenAt(tile.x, local, at, bed.w);
	vec3 wave = eisbachWave(at);
	float still = stillness(bed.w);
	float deep = bed.w * uRise - bed.y;
	float free = clamp(deep / 0.5, 0.0, 1.0);
	float top = tile.y + bed.x + bed.w * uRise + heave(at, still, swell).z * free + wave.x;
	deep += max(wave.x, 0.0);
	// Whatever stands clear of the water's height is a boat, a bridge or a bather.
	if (deep < 0.0 || abs(here.y - top) > 0.07 + far * 0.003) return;
	vec2 pixel = 2.0 / vec2(textureSize(tDepth, 0));
	vec3 wx = wayAt(vUv + vec2(pixel.x * 0.5, 0.0)), wy = wayAt(vUv + vec2(0.0, pixel.y * 0.5));
	float down = uFrom.y - here.y;
	vec2 gx = uFrom.xz + wx.xz * down / max(-wx.y, 1e-4) - at;
	vec2 gy = uFrom.xz + wy.xz * down / max(-wy.y, 1e-4) - at;
	Skin skin = skinAt(at, gx, gy, flow.xy, flow.z, wave.y, still, deep, bed.z);
	skin = withWave(skin, at, wave);
	vec2 falls = vec2(bedAt(tile.x, local + vec2(0.5, 0.0)).x - bedAt(tile.x, local - vec2(0.5, 0.0)).x,
		bedAt(tile.x, local + vec2(0.0, 0.5)).x - bedAt(tile.x, local - vec2(0.0, 0.5)).x);
	vec2 slope = falls + skin.slope;
	vec3 up = normalize(vec3(-slope.x, 1.0, -slope.y));
	vec3 toEye = -normalize(way);
	up = upright(up, toEye);
	float rough = clamp(sqrt(0.003 + skin.lost * 1.6), 0.055, 0.42);
	float facing = clamp(dot(up, toEye), 0.0, 1.0);
	float most = 1.0 - 1.5 * rough;
	float shine = 0.0204 + (most - 0.0204) * pow(1.0 - facing, 5.0);
	shine *= smoothstep(0.0, 0.03, deep) * (1.0 - skin.foam * (0.62 + 0.38 * skin.bubbles)) * (1.0 - 0.9 * uWet) * (1.0 - uIce);
	if (shine < 0.004) return;
	// The picture knows one ray a pixel; waves that turn it too far would tear it into dots.
	vec3 mirrored = reflect(-toEye, upright(normalize(vec3(-slope.x * 0.65, 1.0, -slope.y * 0.65)), toEye));
	// A ray thrown down meets the next wave and goes up from there.
	vec3 sent = normalize(vec3(mirrored.x, max(mirrored.y, 0.015), mirrored.z));
	vec3 out_ = transpose(mat3(uEye)) * sent;
	vec3 from = transpose(mat3(uEye)) * (here - uFrom) + transpose(mat3(uEye)) * vec3(0.0, 0.03 + far * 0.002, 0.0);
	vec2 uv;
	float away;
	// Steps start a little differently from pixel to pixel; much of that would show as a grid, and
	// from far above as specks.
	float unlike = 0.3 * smoothstep(900.0, 250.0, far);
	if (!meets(from, out_, 0.5 + unlike * (turned(gl_FragCoord.xy) - 0.5), uv, away)) return;
	vec2 rim = smoothstep(vec2(0.0), vec2(0.06, 0.05), 0.5 - abs(uv - 0.5));
	float long_ = length(way) * far;
	float trust = rim.x * rim.y * through(way.y / length(way), long_);
	// Waves finer than a pixel draw the mirrored thing out into an upright streak.
	float smear = (rough + 0.35 * length(skin.slope)) * min(away / (far + away), 1.0) * 0.5 / uLens.y;
	// Seven looks cannot blur half the sky, they would only dot it; its own blurred picture can.
	if (away > 3000.0) trust *= smoothstep(0.2, 0.07, smear);
	if (trust < 0.01) return;
	smear = min(smear, 0.2);
	vec3 light = vec3(0.0);
	float all = 0.0;
	for (int i = -3; i <= 3; i++) {
		vec2 q = clamp(uv + vec2(0.0, (float(i) + (turned(gl_FragCoord.yx) - 0.5) * 0.3) * smear * 0.34), 0.001, 0.999);
		float w = 1.0 - abs(float(i)) * 0.2;
		light += w * sound(textureLod(tColour, q, 0.0).rgb, 12.0);
		all += w;
	}
	light /= all;
	vec3 soft = normalize(mix(mirrored, up, rough * rough * rough * rough));
	vec3 sky = textureLod(tEnv, soft, skyStep(rough)).rgb * uEnv;
	// Seen from above little of the light is mirrored, so little of it can be taken away.
	float least = mix(0.75, 0.2, smoothstep(0.03, 0.4, shine));
	// At the foot of a wall the sky was dimmed before it came here, and less of it is there to take.
	gl_FragColor.rgb = without(lit.rgb, shine * trust * sky, least) + shine * trust * light;
}`;

export class WaterMirror implements Pass {
	private material?: ShaderMaterial;
	private steps = -1;
	/** Set while no water is in sight: the step then only hands the picture on. */
	asleep = false;
	private readonly own = {
		tColour: { value: null as Texture | null },
		tDepth: { value: null as Texture | null },
		tEnv: { value: null as Texture | null },
		uEnv: { value: 1 },
		uSkySteps: { value: 0 },
		uRange: { value: new Vector2() },
		uLens: { value: new Vector2() },
		uEye: { value: null as unknown },
		uFrom: { value: new Vector3() }
	};
	private readonly plain = step(
		'uniform sampler2D tColour; void main() { gl_FragColor = texelFetch(tColour, ivec2(gl_FragCoord.xy), 0); }',
		{ tColour: this.own.tColour }
	);

	constructor(
		private readonly scene: Scene,
		private readonly water: WaterUniforms
	) {}

	/** Its code depends on how far rays walk. */
	private ready(steps: number): ShaderMaterial {
		if (this.material && steps === this.steps) return this.material;
		this.material?.dispose();
		this.steps = steps;
		this.material = step(
			MIRROR,
			{
				...this.water,
				...shared,
				uThick: heaven.uThick,
				...this.own
			},
			{ STEPS: steps }
		);
		return this.material;
	}

	idle({ quality }: Frame): boolean {
		return this.asleep || !this.scene.environment || !LEVELS[quality].mirror;
	}

	render(
		renderer: WebGLRenderer,
		{ colour, depth }: { colour: Texture; depth: Texture },
		to: WebGLRenderTarget,
		{ camera, quality }: Frame
	): void {
		const { own, scene } = this;
		own.tColour.value = colour;
		const sky = scene.environment;
		// Water mirrors whole rows of trees, wet streets only what stands on them: more steps.
		const steps = Math.round(LEVELS[quality].mirror * 1.6);
		if (this.asleep || !sky || !steps) {
			paint(renderer, this.plain, to);
			return;
		}
		own.tDepth.value = depth;
		own.tEnv.value = sky;
		own.uEnv.value = scene.environmentIntensity;
		own.uSkySteps.value = Math.max(sky.mipmaps.length - 1, 0);
		own.uRange.value.set(camera.near, camera.far);
		const lens = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
		own.uLens.value.set(lens * camera.aspect, lens);
		own.uEye.value = camera.matrixWorld;
		own.uFrom.value.setFromMatrixPosition(camera.matrixWorld);
		paint(renderer, this.ready(steps), to);
	}

	size(): void {}
	dispose(): void {
		this.material?.dispose();
		this.plain.dispose();
	}
}
