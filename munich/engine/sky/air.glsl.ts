// How air, mist and fog lie between the eye and what it sees. The full-screen step uses it for the
// city, the clouds for themselves and the reflections for the sky, so all three dissolve alike.
import { AIR } from './atmosphere';
import { SKY_GLSL } from './skymap';

/** The share of the clear sky's light that a picture shows by day. */
export const BEHIND = 0.6;

export const AIR_GLSL = /* glsl */ `
${SKY_GLSL}
uniform vec3 uThick, uGrey, uShine, uLightDir;
uniform float uLid;
/** Air of a height scale between a height and a way along a ray: the integral of its density. */
float layer(float from, float rise, float way, float scale) {
	float here = exp(-max(from, 0.0) / scale), k = rise / scale;
	if (abs(k * way) < 1e-3) return here * way;
	return here * (1.0 - exp(-clamp(k * way, -60.0, 60.0))) / k;
}
/** Light lost on the way: red, green, blue for clear air; w for fog, which is grey. */
vec4 lossOf(vec3 eye, vec3 dir, float way) {
	vec3 clear = vec3(${AIR.rayleigh.join(', ')}) * layer(eye.y, dir.y, way, 8000.0)
		+ ${AIR.mieLoss} * layer(eye.y, dir.y, way, 1200.0);
	// Distance reads as air only if there is more of it than there is; straight down there is not.
	float much = mix(uThick.x, 0.75, smoothstep(0.1, 0.7, -dir.y));
	return vec4(clear * much, uThick.y * layer(eye.y, dir.y, way, uThick.z));
}
/** The clear sky as the eye sees it behind clouds: by day darker than its map, whose light also has
 * to fill the streets, for in photographs every cloud is brighter than the blue beside it. Nor does
 * the blue go white over the roofs: air that is clear enough for heaps holds little haze. */
vec3 behindClouds(vec3 dir) {
	float day = smoothstep(-0.1, 0.15, uSunDir.y), noon = smoothstep(0.1, 0.45, uSunDir.y);
	float low = noon * (1.0 - smoothstep(0.0, 0.4, dir.y));
	vec3 at = normalize(vec3(dir.x, dir.y + 0.08 * low, dir.z));
	return skyAt(at, 0.78) * mix(1.0, ${BEHIND} - 0.1 * low, day);
}
/** What clear air adds on the way, and what fog adds. */
vec3 airLight(vec3 dir) {
	vec3 level = normalize(vec3(dir.x, max(dir.y, 0.006), dir.z));
	return mix(skyAt(level, 0.55), uGrey, uLid);
}
vec3 fogLight(vec3 dir) {
	float c = dot(dir, uLightDir);
	return mix(airLight(dir), uGrey, 0.75) + uShine * (hazePhase(c, 0.75) * 0.7 + hazePhase(c, 0.2) * 0.3);
}
/** The picture behind the air. */
vec3 throughAir(vec3 behind, vec3 eye, vec3 dir, float way) {
	vec4 loss = lossOf(eye, dir, way);
	vec3 all = loss.rgb + loss.w;
	vec3 light = (airLight(dir) * loss.rgb + fogLight(dir) * loss.w) / max(all, vec3(1e-7));
	return mix(light, behind, exp(-all));
}
/** For the sky itself, whose picture holds the clear air already: only the fog in front of it. */
vec3 throughFog(vec3 behind, vec3 eye, vec3 dir, float way) {
	return mix(fogLight(dir), behind, exp(-uThick.y * layer(eye.y, dir.y, way, uThick.z)));
}
`;
