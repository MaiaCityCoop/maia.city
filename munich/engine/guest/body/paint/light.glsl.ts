// How light falls on a body one sees from its own eyes. The sun's shadow maps are too coarse for
// fingers, so every bone is a round bar here, and each point asks which bars stand between it and
// the light. Red light walks some millimetres through living skin before it comes out again: that
// softens the edge of its shadows and lets a thin hand glow against the sun.
import { BARS, PALMS } from '../bars';
import { WRIST } from '../bones';
import { CASCADES } from '../../../render/cascades';

export const LIGHT = /* glsl */ `
varying vec3 vBodyAt;
varying vec3 vRestAt;
flat varying float vStuff;
uniform vec4 uBar[${BARS * 2}];
uniform vec4 uGroup[${BARS / 8}];
uniform mat3 uToBody;
uniform float uRoof;
vec3 bodySmooth;
/** The light before anything stood in its way; below 0 when nobody asked. */
vec3 bodyFull = vec3(-1.0);
float bodySkin, bodyDeep, bodyFuzz;

/**
 * The first of the four bars a point of the palm or the back of a hand lies on. They stand for the
 * whole flat hand, and light that grazes it from the little finger would be lost in them.
 */
int ownBars() {
	float down = ${WRIST[1].toFixed(4)} - vRestAt.y;
	bool cloth = vStuff > 1.5 && vStuff < 8.5;
	if (cloth || down < -0.015 || down > 0.105 || abs(vRestAt.x) < 0.14) return -8;
	return vRestAt.x > 0.0 ? ${PALMS[0]} : ${PALMS[1]};
}
/** Light from one direction past the bars: soft, because a finger's shadow is soft at its edge. */
float pastBars(vec3 at, vec3 way) {
	float open = 1.0;
	int own = ownBars();
	for (int g = 0; g < ${BARS / 8}; g++) {
		vec3 to = uGroup[g].xyz - at;
		float along = dot(to, way);
		// Eight bars at a time are left out when their ball does not come near the ray.
		if (along < -uGroup[g].w || dot(to, to) - along * along > uGroup[g].w * uGroup[g].w) continue;
		for (int i = g * 8; i < g * 8 + 8; i++) {
			vec4 a = uBar[i * 2], b = uBar[i * 2 + 1];
			if (a.w <= 0.0 || (i >= own && i < own + 4)) continue;
			vec3 e = b.xyz - a.xyz, w = at - a.xyz;
			float ee = dot(e, e), ew = dot(e, w), ed = dot(e, way), dw = dot(way, w);
			float bottom = max(ee - ed * ed, 1e-7);
			float t = clamp((ew - ed * dw) / bottom, 0.0, 1.0);
			float s = max(dot(a.xyz + e * t - at, way), 0.0);
			t = clamp(dot(at + way * s - a.xyz, e) / ee, 0.0, 1.0);
			s = max(dot(a.xyz + e * t - at, way), 0.0);
			float d = length(at + way * s - a.xyz - e * t);
			float r = mix(a.w, b.w, t);
			// A point on a bar must not be shaded by that very bar.
			float begun = smoothstep(r * 0.55, r * 1.35, s);
			float soft = 0.0012 + s * 0.05;
			open *= 1.0 - begun * smoothstep(r + soft, r - soft, d);
		}
	}
	return open;
}
/** How much of the sky the bars leave to a point that faces "out1". */
float openSky(vec3 at, vec3 out1) {
	float open = 1.0;
	int own = ownBars();
	for (int g = 0; g < ${BARS / 8}; g++) {
		vec3 to = uGroup[g].xyz - at;
		float far = uGroup[g].w * 2.0;
		if (dot(to, to) > far * far) continue;
		for (int i = g * 8; i < g * 8 + 8; i++) {
			vec4 a = uBar[i * 2], b = uBar[i * 2 + 1];
			if (a.w <= 0.0 || (i >= own && i < own + 4)) continue;
			vec3 e = b.xyz - a.xyz;
			float t = clamp(dot(at - a.xyz, e) / dot(e, e), 0.0, 1.0);
			vec3 v = a.xyz + e * t - at;
			float d = length(v), r = mix(a.w, b.w, t);
			float q = clamp(r / d, 0.0, 1.0);
			// The part of the half dome a bar hides, and nothing for the bar one stands on.
			float hides = clamp(dot(out1, v / d) * 0.85 + 0.15, 0.0, 1.0) * q * q * 1.15;
			open *= 1.0 - clamp(hides, 0.0, 0.94) * smoothstep(1.0, 1.25, d / r);
		}
	}
	return open;
}
`;

/** Takes the place of three's own answer to one lamp. */
export const ANSWER = /* glsl */ `
void bodyLight(const in IncidentLight lamp, const in vec3 at, const in vec3 facing, const in vec3 eye,
	const in vec3 coat, const in PhysicalMaterial material, inout ReflectedLight light) {
	float free = pastBars(vBodyAt, uToBody * lamp.direction);
	IncidentLight here = lamp;
	here.color *= free;
	vec3 full = bodyFull.x < 0.0 ? lamp.color : bodyFull;
	bodyFull = vec3(-1.0);
	if (bodySkin < 0.5) {
		RE_Direct_Physical(here, at, facing, eye, coat, material, light);
		// The short hairs of cloth catch light that only grazes it.
		float rim = pow(1.0 - saturate(dot(facing, eye)), 3.0);
		light.directDiffuse += here.color * saturate(dot(facing, lamp.direction) * 0.7 + 0.3)
			* rim * bodyFuzz * material.diffuseColor * RECIPROCAL_PI;
		return;
	}
	float fine = dot(facing, lamp.direction), broad = dot(bodySmooth, lamp.direction);
	// Red has come from farther away, so it knows less of the small folds and of the edge.
	vec3 turn = mix(vec3(fine), vec3(broad), vec3(0.72, 0.36, 0.2));
	vec3 wide = vec3(0.3, 0.14, 0.09);
	vec3 soft = clamp((turn + wide) / ((1.0 + wide) * (1.0 + wide)), 0.0, 1.0);
	light.directDiffuse += soft * here.color * BRDF_Lambert(material.diffuseContribution) * 0.96;
	// Two films of grease: a dull one and a thin one that shines.
	vec3 dull = BRDF_GGX(lamp.direction, eye, facing, material);
	PhysicalMaterial film = material;
	film.roughness = material.roughness * 0.62;
	vec3 shine = BRDF_GGX(lamp.direction, eye, facing, film);
	light.directSpecular += saturate(fine) * here.color * mix(dull, shine, 0.22);
	float behind = saturate(0.35 - broad * 0.75);
	if (behind > 0.0) {
		vec3 lost = exp(-bodyDeep * 1000.0 * vec3(0.135, 0.52, 0.78));
		light.directDiffuse += behind * full * free * lost * vec3(0.72, 0.38, 0.27) * RECIPROCAL_PI;
	}
}
#undef RE_Direct
#define RE_Direct bodyLight
`;

/**
 * In a tram the sky comes through the windows alone, and lamps along the ceiling light everybody:
 * the same light that move/paint.ts gives to the seats, so that a hand belongs to them.
 */
export const ROOF = (up: string) => /* glsl */ `
	float under = mix(0.3, 0.72, smoothstep(0.35, 1.45, ${up}));
	reflectedLight.indirectDiffuse *= under;
	reflectedLight.indirectSpecular *= under * 0.7;
	vec3 roof = vec3(0.0);
#if NUM_HEMI_LIGHTS > 0
	roof += hemisphereLights[0].skyColor + hemisphereLights[0].groundColor;
#endif
#ifdef USE_ENVMAP
	roof += getIBLIrradiance(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
#endif
	roof *= RECIPROCAL_PI * 0.14;
	float upward = normalize(inverseTransformDirection(normal, viewMatrix)).y;
	if (uRoof > 1.5) roof += vec3(1.0, 0.92, 0.8) * (0.05 + 0.5 * uNight) * (0.7 + 0.3 * upward);
	// In a hall with a light of its own whoever knows that light says how strong it is.
	if (uRoof > 2.0) roof += vec3(1.0, 0.9, 0.74) * (uRoof - 2.0) * (0.7 + 0.3 * upward);
	roof *= diffuseColor.rgb;
`;

/** Behind three's own ambient light: what the body itself hides of the sky. */
export const SHADE = /* glsl */ `
{
	float open = openSky(vBodyAt, uToBody * bodySmooth);
	vec3 seen = bodySkin > 0.5 ? pow(vec3(open), vec3(0.72, 0.98, 1.08)) : vec3(open);
	reflectedLight.indirectDiffuse *= seen * bodyHollow;
	reflectedLight.indirectSpecular *= open * bodyHollow;
	reflectedLight.directDiffuse *= mix(1.0, bodyHollow, 0.6);
	reflectedLight.directSpecular *= bodyHollow;
	if (uRoof > 0.5) {
		${ROOF('vBodyAt.y')}
		reflectedLight.indirectDiffuse += roof * seen * bodyHollow;
	}
}
`;

/**
 * How much sun reaches a place in the air close to the body. The city's own question looks for
 * whatever stands in the way in eight places over more than a metre, and takes the sun for free when
 * it finds nothing: an arm is so thin that it was found in one pixel and missed in the next, and
 * every shadow of a limb was full of white dots. Here the search is closest in the middle, and what
 * it finds only says how soft the edge is.
 */
export const SUN = /* glsl */ `
#include <shadowmap_pars_fragment>
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
float sunPast( sampler2DShadow map, int i, vec3 at, float turn ) {
	float texel = uCascadeSize[ i ].x, deep = uCascadeSize[ i ].y;
	float perMetre = 1.0 / ( texel * uCascadeSize[ i ].z );
	const mat2 golden = mat2( -0.73736888, 0.67549029, -0.67549029, -0.73736888 );
	vec2 spin = vec2( cos( turn ), sin( turn ) );
	float found = 0.0, sum = 0.0;
	for ( int k = 0; k < 6; k ++ ) {
		float far = ( float( k ) + 0.5 ) / 6.0;
		vec2 o = spin * ( far * far * uSunWide * 60.0 );
		spin = golden * spin;
		float there = textureLod( tBlockers, sunTile( at.xy + o * perMetre, i ), 0.0 ).r;
		if ( there < at.z - 0.02 / deep ) {
			sum += there;
			found += 1.0;
		}
	}
	float wide = texel * 1.5;
	if ( found > 0.5 ) wide = clamp( ( at.z - sum / found ) * deep * uSunWide, wide, uSunWide * 60.0 );
	float off = ( texel * 0.35 + 0.003 ) / deep + 3e-5, lit = 0.0;
	for ( int k = 0; k < 9; k ++ ) {
		vec2 o = spin * ( sqrt( ( float( k ) + 0.5 ) / 9.0 ) * wide );
		spin = golden * spin;
		lit += textureLod( map, vec3( sunTile( at.xy + o * perMetre, i ), at.z - off ), 0.0 );
	}
	return lit / 9.0;
}
float sunOnBody( sampler2DShadow map, vec3 at ) {
	float noise = interleavedGradientNoise( gl_FragCoord.xy );
	for ( int i = 0; i < ${CASCADES}; i ++ ) {
		vec3 there = ( uCascade[ i ] * vec4( at, 1.0 ) ).xyz;
		vec2 off = abs( there.xy - 0.5 );
		if ( max( off.x, off.y ) < 0.485 - noise * 0.05 && there.z < 1.0 )
			return sunPast( map, i, vec3( there.xy, max( there.z, 0.0 ) ), noise * PI2 );
	}
	return 1.0;
}
#endif
`;
