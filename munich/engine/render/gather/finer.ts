// What the city's own surfaces have to know when frames are gathered. The picture on the screen has
// more pixels than the one that is drawn, so stones and leaves are painted as fine as the screen is;
// and with one sample in a pixel nothing can cover half of it, so whatever is cut out of a picture
// (leaves, hair, people far away) is there in some frames and not in others, as often as it should.
import {
	AddEquation,
	AdditiveBlending,
	ConstantAlphaFactor,
	CustomBlending,
	type Material,
	NormalBlending,
	OneFactor,
	OneMinusSrcAlphaFactor,
	ReverseSubtractEquation,
	ShaderChunk,
	SrcAlphaFactor,
	Vector2,
	Vector3,
	type WebGLProgramParametersWithUniforms,
	ZeroFactor
} from 'three';
import { type Drawn, drawn, GLIMPSE, glimpsed, LISTED_GLSL, LOST, WAYS } from './movers';

/** Only while the city itself is drawn; a mirror, a shadow, a picture for later are as they were. */
export const finer = {
	/** Pixels of the screen are so much smaller than the drawn ones, and that in steps of a picture's
	 * smaller copies. */
	uFiner: { value: new Vector2(1, 0) },
	/** 1 while there are frames to gather, and where the dice lie in this one. */
	uDice: { value: new Vector3(0, 0, 0) }
};

/** Whether this page gathers frames at all: then every surface is written for it from the start. */
let wanted = false;

const kinds = ['sampler2D', 'sampler3D', 'samplerCube', 'sampler2DArray'];
const HEAD = /* glsl */ `
uniform vec2 uFiner;
uniform vec3 uDice;
${kinds
	.map((kind) => {
		const at = kind === 'sampler2D' ? 'vec2' : 'vec3';
		return `vec4 finerLook(${kind} s, ${at} at) { return texture(s, at, uFiner.y); }
vec4 finerLook(${kind} s, ${at} at, float by) { return texture(s, at, by + uFiner.y); }`;
	})
	.join('\n')}
float finerLook(sampler2DShadow s, vec3 at) { return texture(s, at); }
float finerLook(samplerCubeShadow s, vec4 at) { return texture(s, at); }
#define texture finerLook
#define dFdx(v) (uFiner.x * dFdx(v))
#define dFdy(v) (uFiner.x * dFdy(v))
#define fwidth(v) (uFiner.x * fwidth(v))
float finerDice() {
	return fract(52.9829189 * fract(dot(gl_FragCoord.xy + uDice.yz, vec2(0.06711056, 0.00583715))));
}
`;
const CUT = /* glsl */ `#include <alphahash_fragment>
	if (diffuseColor.a < finerDice() * uDice.x) discard;`;
const NOISE = 'interleavedGradientNoise( gl_FragCoord.xy )';

/** For the steps that ask for the share of direct light, the picture's fourth number. Where frames are
 * gathered the mover's place is in it as well; and a drop of rain or water has written how much it
 * covers (GLIMPSE), which is what mixing it in would have left there under a grey sky. */
export const SHARE_GLSL = '\n#include <share_of>\n';
const chunks = ShaderChunk as unknown as Record<string, string>;
chunks.share_of = 'float shareOf(float a) { return a; }';
const SHARE = `float shareOf(float a) {
	return a < -1.0 || a >= ${2 * WAYS}.0 ? min(abs(a) / ${GLIMPSE}.0, 1.0) : a < 2.0 ? a : mod(a, 2.0);
}`;

/** To be called before anything is compiled. It holds for the whole page. */
export function installFiner(): void {
	if (wanted) return;
	wanted = true;
	const { shadowmap_pars_fragment: shadows } = ShaderChunk;
	if (!shadows.includes(NOISE)) throw new Error('the shadows are looked up differently now');
	chunks.share_of = SHARE;
	// The few looks for a shadow's edge fall elsewhere in every frame, so together they are many.
	ShaderChunk.shadowmap_pars_fragment = shadows.replaceAll(
		NOISE,
		'interleavedGradientNoise( gl_FragCoord.xy + uDice.yz )'
	);
}

/** Writes it into a surface that is about to be compiled; steps over the whole picture stay out. */
export function refine(material: Material, shader: WebGLProgramParametersWithUniforms): void {
	if (!wanted) return;
	if (material.transparent) lets(material);
	if (!(material.depthTest || material.depthWrite)) return;
	Object.assign(shader.uniforms, finer);
	// A surface that is made out of another one comes by here for both.
	if (shader.fragmentShader.includes(HEAD)) return;
	const cut = material.alphaToCoverage
		? shader.fragmentShader.replace('#include <alphahash_fragment>', CUT)
		: shader.fragmentShader;
	shader.fragmentShader = HEAD + cut;
	const mover = drawn.get(material);
	if (mover && !material.transparent) listed(shader, mover);
}

/** What makes the program of a surface another than that of its like: three asks for it. */
export function refinedAs(material: Material): string {
	const { who = '', where = '' } = (wanted && drawn.get(material)) || {};
	return who + where;
}

/** Glass, rain and glow leave the picture's fourth number as it is: mixed with theirs, the place of
 * whoever is behind them would be that of somebody else. */
function lets(material: Material): void {
	const { blending, premultipliedAlpha: ready, blendSrcAlpha, blendDstAlpha } = material;
	if (blendSrcAlpha !== null || blendDstAlpha !== null) return;
	if (blending === NormalBlending || blending === AdditiveBlending) {
		material.blending = CustomBlending;
		material.blendEquation = AddEquation;
		material.blendSrc = ready ? OneFactor : SrcAlphaFactor;
		material.blendDst = blending === AdditiveBlending ? OneFactor : OneMinusSrcAlphaFactor;
	} else if (blending !== CustomBlending) return;
	const flows = drawn.has(material);
	const told = flows || glimpsed.has(material);
	material.blendSrcAlpha = told ? ConstantAlphaFactor : ZeroFactor;
	material.blendDstAlpha = OneFactor;
	if (told) material.blendAlpha = GLIMPSE;
	if (flows) material.blendEquationAlpha = ReverseSubtractEquation;
}

/** Writes beside the share of direct light, which is at most 1, whose way back a pixel has. Whoever
 * asks for the share takes the number off again (shareOf). */
function listed(
	shader: WebGLProgramParametersWithUniforms,
	{ who, uniforms, where = 'true' }: Drawn
): void {
	Object.assign(shader.uniforms, uniforms);
	// Of whom no other frame knows anything, a grain in their outline would stay one.
	const cut = CUT.replace('finerDice()', `(vMover > ${LOST - 0.5} ? 0.5 : finerDice())`);
	shader.vertexShader = LISTED_GLSL + after(shader.vertexShader, `${who} vMover = placeOf(mover);`);
	shader.fragmentShader = `flat varying float vMover;\n${after(
		shader.fragmentShader.replace(CUT, cut),
		// Only while frames are gathered: with several samples it would be mixed at every outline.
		`gl_FragColor.a = min(gl_FragColor.a, 1.0) + (${where} ? uDice.x * 2.0 * vMover : 0.0);`
	)}`;
}

const MAIN = /void\s+main\s*\(\s*\)/;
/** Does something more when a shader has done all its own. */
function after(text: string, more: string): string {
	if (!MAIN.test(text)) throw new Error('a surface that moves has no beginning');
	return `${text.replace(MAIN, 'void drawnAsEver()')}
void main() { drawnAsEver(); int mover = 0; ${more} }`;
}

/** For the frame that is about to be drawn: pixels of the screen for one of the picture. */
export function refines(times: number, round: number): void {
	finer.uFiner.value.set(1 / times, -Math.log2(times));
	const by = (round % 64) * 5.588238;
	finer.uDice.value.set(1, by, by);
}

/** The city is drawn; whatever comes now is painted as ever. */
export function plain(): void {
	finer.uFiner.value.set(1, 0);
	finer.uDice.value.set(0, 0, 0);
}
