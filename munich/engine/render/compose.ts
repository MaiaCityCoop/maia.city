// Puts the half-sized looks back on the full picture: ambient light goes where the sky is hidden,
// and wet ground gets its reflection. The picture's alpha says how much of a pixel's light came
// straight from a lamp or the sun; of that only the closest corners take a little.
import type { ShaderMaterial, Texture } from 'three';
import { sky } from '../sky/uniforms';
import { eye } from './ambient';
import { SHARE_GLSL } from './gather/finer';
import { READ, step } from './quad';

export const compose = () =>
	step(
		/* glsl */ `
		${READ}
		${SHARE_GLSL}
		uniform sampler2D tLit, tMirror;
		uniform highp sampler2D tSeen, tDepth;
		uniform float uMirror, uBare;
		uniform vec3 uWalls;
		void main() {
			ivec2 p = ivec2(gl_FragCoord.xy);
			vec4 lit = texelFetch(tLit, p, 0);
			float far = metres(texelFetch(tDepth, p, 0).r);
			// Of the four small pixels around, those at the same distance count.
			vec2 at = (gl_FragCoord.xy - 0.5) * 0.5;
			ivec2 base = ivec2(floor(at));
			vec2 f = fract(at);
			ivec2 most = textureSize(tSeen, 0) - 1;
			vec2 seen = vec2(0.0);
			float all = 0.0;
			vec4 mirror = vec4(0.0);
			for (int i = 0; i < 4; i++) {
				ivec2 o = ivec2(i & 1, i >> 1);
				ivec2 q = clamp(base + o, ivec2(0), most);
				vec3 v = texelFetch(tSeen, q, 0).rgb;
				float near = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) + 0.02;
				float w = near / (0.004 + abs(v.g * far - 1.0));
				seen += vec2(v.r, max(v.b, uBare)) * w;
				if (uMirror > 0.5) mirror += texelFetch(tMirror, q, 0) * w;
				all += w;
			}
			seen /= all;
			mirror /= all;
			// In a joint, under a sill, at a wall's foot part of the wide sun is hidden as well.
			// Hidden sky is not black: the walls that hide it send the sun's light on (sky/walls.ts).
			vec3 around = mix(uWalls, vec3(1.0), seen.x) * seen.y;
			vec3 light = lit.rgb * mix(around, vec3(mix(1.0, seen.y, 0.33)), shareOf(lit.a));
			// The share goes along: the lamps' light step asks what the shade has dimmed (people/lamplight.ts).
			gl_FragColor = vec4(light * (1.0 - mirror.a) + mirror.rgb, lit.a);
		}`,
		{
			tLit: { value: null },
			tDepth: { value: null },
			tSeen: { value: null },
			tMirror: { value: null },
			uMirror: { value: 0 },
			uWalls: sky.uWalls,
			uBare: eye.uBare,
			uRange: eye.uRange
		}
	);

export function feed(
	{ uniforms }: ShaderMaterial,
	lit: Texture,
	depth: Texture,
	seen: Texture,
	mirror: Texture | null
): void {
	uniforms.tLit!.value = lit;
	uniforms.tDepth!.value = depth;
	uniforms.tSeen!.value = seen;
	uniforms.tMirror!.value = mirror;
	uniforms.uMirror!.value = mirror ? 1 : 0;
}
