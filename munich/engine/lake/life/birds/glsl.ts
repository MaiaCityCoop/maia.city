// The shaders of a bird: its corners follow the bones, its feathers are read from a picture that
// also knows how high each one lies, so the light catches their edges.
import { CORNERS } from '../../../people/library';
import { STUFF, TEXELS } from './maker';
import { BONES } from './skeleton';

const WIDTH = CORNERS * TEXELS * 7;

export const BIRD_HEAD = /* glsl */ `
uniform highp sampler2D uBirds;
uniform highp sampler2D uBones;
varying vec3 vPlume;
varying vec4 vStuff;
varying float vShade;
varying vec2 vOwn;
vec3 unpackNormal(float packedNormal) {
	int n = int(packedNormal);
	vec2 f = vec2(float(n % 2048), float(n / 2048)) / 2047.0 * 2.0 - 1.0;
	vec3 v = vec3(f.x, 1.0 - abs(f.x) - abs(f.y), f.y);
	if (v.y < 0.0) v.xz = (1.0 - abs(v.zx)) * vec2(v.x < 0.0 ? -1.0 : 1.0, v.z < 0.0 ? -1.0 : 1.0);
	return normalize(v);
}
mat4 birdBone(int bird, int bone) {
	int x = bone * 3;
	return transpose(mat4(texelFetch(uBones, ivec2(x, bird), 0), texelFetch(uBones, ivec2(x + 1, bird), 0),
		texelFetch(uBones, ivec2(x + 2, bird), 0), vec4(0.0, 0.0, 0.0, 1.0)));
}
`;

export const BIRD_BODY = /* glsl */ `
	int texel = cornerNow() * ${TEXELS};
	ivec2 birdAt = ivec2(texel % ${WIDTH}, texel / ${WIDTH});
	vec4 a = texelFetch(uBirds, birdAt, 0);
	vec4 b = texelFetch(uBirds, birdAt + ivec2(1, 0), 0);
	vec4 c = texelFetch(uBirds, birdAt + ivec2(2, 0), 0);
	int bird = int(aWhat.x);
	int bones = int(c.x);
	mat4 m = birdBone(bird, bones % 32);
	if (c.y > 0.004) m = m * (1.0 - c.y) + birdBone(bird, bones / 32) * c.y;
	placeNow = (m * vec4(a.xyz, 1.0)).xyz;
	normalNow = normalize(mat3(m) * unpackNormal(a.w));
	vPlume = b.xyz;
	int tint = int(c.z);
	vStuff = vec4(pow(vec3(float(tint / 65536), float((tint / 256) % 256), float(tint % 256)) / 255.0, vec3(2.2)), b.w);
	vShade = c.w;
	// How far its lids are shut, and whether it is still a chick.
	vOwn = texelFetch(uBones, ivec2(${BONES * 3}, bird), 0).xy;
`;

/** Read once per pixel; colour is kept as its square root, height is in the last channel. */
export const FEATHER = /* glsl */ `
uniform highp sampler2DArray uPlumage;
varying vec3 vPlume;
varying vec4 vStuff;
varying float vShade;
varying vec2 vOwn;
float gHigh;
int gStuff;
vec3 rainbow(float t) {
	return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
}
`;

export const FEATHER_COLOUR = /* glsl */ `
	gStuff = int(vStuff.w + 0.5);
	vec3 plume = vStuff.rgb;
	gHigh = 0.5;
	vec3 toEye = normalize(cameraPosition - vCity);
	float facingEye = abs(dot(normalize(vUpward), toEye));
	if (vPlume.z >= 0.0) {
		vec4 read = texture(uPlumage, vPlume);
		plume *= read.rgb * read.rgb;
		gHigh = read.a;
		// Down at the edge of a body scatters the light behind it: a bird has no hard outline.
		float rim = pow(1.0 - facingEye, 3.0);
		plume *= 1.0 + 0.5 * rim;
		if (gStuff == ${STUFF.sheen}) {
			// Head of a drake: green, violet where one looks along it, and shining only in the sun.
			float turn = max(dot(normalize(vUpward), normalize(toEye + uSun)), 0.0);
			vec3 shimmer = mix(vec3(0.022, 0.018, 0.055), vec3(0.008, 0.06, 0.034),
				smoothstep(0.25, 0.62, 0.55 * facingEye + 0.45 * turn));
			shimmer = mix(shimmer, vec3(0.022, 0.24, 0.085), smoothstep(0.55, 0.98, turn));
			plume = mix(plume, shimmer * (0.5 + 0.9 * gHigh), step(plume.r * 1.3, plume.g));
		}
	} else if (gStuff == ${STUFF.skin}) {
		// Scales across the leg.
		plume *= 0.82 + 0.3 * smoothstep(0.1, 0.5, abs(fract(vPlume.y * 22.0 + floor(vPlume.x * 5.0) * 0.5) - 0.5));
	} else if (gStuff == ${STUFF.horn}) {
		plume *= 0.93 + 0.1 * cityNoise(vPlume.xy * vec2(40.0, 8.0));
	} else if (gStuff == ${STUFF.web}) {
		plume *= 0.72 + 0.2 * abs(sin(vPlume.x * 9.42));
	} else if (gStuff == ${STUFF.eye}) {
		// The ball looks out to the side: a black pupil, the iris round it, dark again at its edge.
		float out_ = abs(sin(vPlume.y * 3.14159) * cos(vPlume.x * 6.28318));
		float from = acos(min(out_, 1.0));
		plume *= mix(0.55, 1.15, smoothstep(1.25, 0.8, from)) * smoothstep(0.4, 0.55, from);
		plume += 0.004;
		// The lids come from above and below and meet under the middle.
		float high = cos(vPlume.y * 3.14159);
		if (vOwn.x > 0.02 && (high > 1.0 - 1.35 * vOwn.x || high < -1.0 + 0.7 * vOwn.x)) {
			plume = vec3(0.19, 0.15, 0.12) * (0.8 + 0.25 * high);
			gStuff = ${STUFF.skin};
		}
	}
	if (vOwn.y > 0.0) {
		// Down and first feathers are grey-brown, and the bill is not coloured yet.
		vec3 down = vPlume.z >= 0.0 ? vec3(0.27, 0.225, 0.185) : vec3(0.1, 0.095, 0.1);
		plume = mix(plume, down * (0.55 + 0.6 * gHigh) * (0.5 + 0.5 * dot(plume, vec3(0.4))), vOwn.y);
	}
	diffuseColor.rgb = plume * vShade;
`;

export const FEATHER_ROUGH = /* glsl */ `
	roughnessFactor = gStuff == ${STUFF.eye} ? 0.04 : gStuff == ${STUFF.horn} ? 0.38 : gStuff == ${STUFF.skin}
		? 0.55 : gStuff == ${STUFF.web} ? 0.5 : gStuff == ${STUFF.sheen} ? 0.42 : 0.74;
`;

/** The lie of the feathers bends the normal, by three.js' own way of reading bumps on a screen. */
export const BIRD_NORMAL = /* glsl */ `
	if (vPlume.z >= 0.0) {
		vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition);
		vec2 overX = dFdx(vPlume.xy), overY = dFdy(vPlume.xy);
		vec2 d = vec2(texture(uPlumage, vec3(vPlume.xy + overX, vPlume.z)).a,
			texture(uPlumage, vec3(vPlume.xy + overY, vPlume.z)).a);
		d = (d - gHigh) * 0.0042;
		vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
		float area = dot(sx, r1);
		vec3 bend = sign(area) * (d.x * r1 + d.y * r2);
		vec3 bent = abs(area) * normal + bend;
		// Where a pixel covers many feathers their edges cancel out.
		normal = normalize(mix(normal, normalize(bent), smoothstep(0.006, 0.0015, length(sx) + length(sy))));
	}
`;
