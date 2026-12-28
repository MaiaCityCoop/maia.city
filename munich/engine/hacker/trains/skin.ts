// The trains by daylight and at night. Their shape is the one of the S-Bahn in the tunnel
// (engine/under/trains); here its paint is chosen per train, the sky shines on it, and what is
// behind the panes is lit by its own lamps.
import { type BufferGeometry, BufferAttribute, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PARTS } from '../../render/gather/movers';
import { weathered } from '../../surface';

/** A carriage's own number is told with its colours, which are fewer than this. */
export const COLOURS = 4;
/** For whoever gathers frames: which carriage a corner belongs to. */
export const CARRIAGE = `mover = int(aCar.w) / ${COLOURS} * ${PARTS};`;

const HEAD = /* glsl */ `
varying vec3 vPaint;
varying vec4 vStuff;
varying vec3 vIn;
varying vec4 vRow;
varying vec2 vSign;
uniform float uLamps;
`;
const VERTEX_HEAD = /* glsl */ `
attribute vec3 aColour;
attribute vec4 aStuff;
attribute vec2 aHow;
attribute vec4 aCar;
varying vec3 vPaint;
varying vec4 vStuff;
varying vec3 vIn;
varying vec4 vRow;
varying vec2 vSign;
vec3 livery(vec3 c, float y, float which) {
	// The S-Bahn's red and the grey of its doors are where the other colours go.
	bool red = c.r > 0.3 && c.g < 0.03;
	bool leaf = abs(c.r - 0.645) < 0.03 && abs(c.g - 0.665) < 0.03;
	if (which < 0.5) return red ? vec3(0.42, 0.012, 0.01) : c;
	if (which < 1.5) return red ? (y < 1.1 ? vec3(0.02, 0.08, 0.2) : vec3(0.62, 0.64, 0.64)) : leaf ? vec3(0.03, 0.16, 0.34) : c;
	return red ? vec3(0.56, 0.57, 0.56) : leaf ? vec3(0.02, 0.17, 0.2) : c;
}
`;
const VERTEX = /* glsl */ `
#include <begin_vertex>
float colours = mod(aCar.w, ${COLOURS}.0);
vPaint = livery(aColour, position.y, colours);
vStuff = aStuff;
vIn = position;
vRow = vec4(aCar.x, aHow.x, colours, 0.0);
vSign = uv;
// Leaves of the doors on the platform's side come out and slide apart.
float leafOpen = abs(aHow.y) * (position.x > 0.0 ? aCar.y : aCar.z);
transformed.z += aHow.y * leafOpen * 0.62;
transformed.x += sign(position.x) * min(leafOpen * 4.0, 1.0) * 0.055;
`;
const COLOUR = /* glsl */ `
diffuseColor.rgb = vPaint;
float inside_ = vRow.y;
if (vRow.z > 0.5 && inside_ < 0.5 && vPaint.g > 0.3) {
	// Bands of colour along the light trains; the corners of the walls lie too far apart for them.
	bool third = vRow.z > 1.5;
	vec3 band = third ? vec3(0.02, 0.2, 0.23) : vec3(0.02, 0.09, 0.26);
	float on = third ? step(0.42, vIn.y) * step(vIn.y, 1.32) : step(vIn.y, 1.12);
	float thin = third ? step(1.4, vIn.y) * step(vIn.y, 1.46) : step(1.18, vIn.y) * step(vIn.y, 1.25);
	diffuseColor.rgb = mix(diffuseColor.rgb, band, max(on, thin) * step(abs(vIn.y - 1.0), 1.0));
}
// Brake dust climbs from below, rain draws it down in streaks.
float dirt = cityNoise(vec2(vIn.z * 2.6, vIn.y * 0.7) + vRow.w) * 0.5 + cityNoise(vec2(vIn.z * 9.0, vIn.y * 0.5)) * 0.5;
float dust = (1.0 - smoothstep(0.5, 1.9, vIn.y)) * 0.5 + smoothstep(3.1, 3.7, vIn.y) * 0.8;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.09, 0.07), (1.0 - inside_) * clamp(dust * (0.35 + dirt) + 0.1 * dirt, 0.0, 0.85));
// Little of the day comes in through the panes.
diffuseColor.rgb *= mix(1.0, 0.4, inside_);
`;
const GLOW = /* glsl */ `
int shines = int(vStuff.z + 0.5);
totalEmissiveRadiance += diffuseColor.rgb * inside_ * (0.5 + 3.4 * uLamps);
if (shines == 1) totalEmissiveRadiance += vPaint * (inside_ > 0.5 ? 2.0 + 5.0 * uLamps : 0.5);
if (shines == 2 && abs(vRow.x - 1.0) < 0.5) totalEmissiveRadiance += vec3(1.0, 0.93, 0.8) * (5.0 + 9.0 * uLamps);
if (shines == 3 && abs(vRow.x - 2.0) < 0.5) totalEmissiveRadiance += vec3(1.0, 0.02, 0.01) * (2.5 + 5.0 * uLamps);
if (shines == 5) {
	// Heads and shoulders stand dark before the light.
	float who = cityNoise(vec2(vIn.z * 1.9 + vRow.w * 7.0, 2.0));
	float dark = step(0.5, who) * (1.0 - smoothstep(2.3, 2.42, vIn.y + 0.3 * abs(fract(vIn.z * 1.9) - 0.5)));
	totalEmissiveRadiance += vec3(1.0, 0.88, 0.7) * (0.015 + 1.5 * uLamps) * (1.0 - 0.7 * dark);
}
if (shines == 4) {
	// Rows of amber dots; which words they make nobody can say.
	vec2 dot_ = vSign * vec2(46.0, 9.0);
	float word = step(0.32, cityNoise(vec2(floor(dot_.x) * 0.31, 3.0))) * step(0.42, cityHash(floor(dot_)));
	float rim = step(0.06, vSign.x) * step(vSign.x, 0.94) * step(0.2, vSign.y) * step(vSign.y, 0.82);
	totalEmissiveRadiance += vec3(1.0, 0.5, 0.06) * word * rim * 1.6;
}
`;

function dressed(m: MeshStandardMaterial, name: string, lamps: { value: number }) {
	const before = m.onBeforeCompile;
	m.onBeforeCompile = (shader, gl) => {
		before.call(m, shader, gl);
		shader.uniforms.uLamps = lamps;
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
			.replace('#include <begin_vertex>', VERTEX);
	};
	const key = m.customProgramCacheKey();
	m.customProgramCacheKey = () => `${name} ${key}`;
	return m;
}

export function trainSkins() {
	const lamps = { value: 0 };
	const body = dressed(
		weathered(new MeshStandardMaterial({ roughness: 0.4, side: 2 }), {
			...{ soak: 0.05, film: 0.25, snow: true, head: HEAD, colour: COLOUR, glow: GLOW },
			rough: 'roughnessFactor = clamp(vStuff.x + 0.35 * dust, 0.04, 1.0);'
		}),
		'train',
		lamps
	);
	const panes = dressed(
		weathered(new MeshStandardMaterial({ roughness: 0.05, transparent: true, depthWrite: false }), {
			...{ soak: 0, film: 0.1, snow: false, head: HEAD },
			colour: 'diffuseColor = vec4(vec3(0.012, 0.014, 0.015), 0.5);'
		}),
		'train panes',
		lamps
	);
	return { body, panes, lamps };
}

/** What one sees of a carriage from far away: its skin, and panes one cannot look through. */
export function shell(body: BufferGeometry, panes: BufferGeometry): BufferGeometry {
	const how = body.getAttribute('aHow');
	const all = body.getIndex()!.array;
	const keep: number[] = [];
	for (let i = 0; i < all.length; i += 3)
		if (how.getX(all[i]!) < 0.5) keep.push(all[i]!, all[i + 1]!, all[i + 2]!);
	const skin = body.clone().setIndex(keep);
	const glass = panes.clone();
	const stuff = glass.getAttribute('aStuff');
	// At night the lamps behind them show: glow 5 is a pane one cannot look through.
	for (let i = 0; i < stuff.count; i++) stuff.setXYZ(i, 0.08, 0, 5);
	const out = mergeGeometries([skin, glass]);
	out.setAttribute('aHow', new BufferAttribute(out.getAttribute('aHow').array, 2));
	return out;
}
