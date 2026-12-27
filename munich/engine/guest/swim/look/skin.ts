// The body's own material once more, for water: what is under the surface is seen through it, bent
// upwards and tinted, and what has been in it stays dark and shiny until it is dry. The water is
// drawn as one closed sheet, so a hand below it is lifted to its depth and laid over it.
import { type MeshStandardMaterial, Vector3, Vector4 } from 'three';
import { bodyMaterial, type Inks } from '../../body/paint/material';

export type Wet = {
	/** Height of the water, 1 while one is in it, up to which height of the body it is wet, how wet. */
	uSurf: { value: Vector4 };
	/** What a metre of this water swallows, and the light it sends back. */
	uSwallow: { value: Vector3 };
	uOwnLight: { value: Vector3 };
};
export const newWet = (): Wet => ({
	uSurf: { value: new Vector4(0, 0, 0, 0) },
	uSwallow: { value: new Vector3(0.66, 0.4, 0.5) },
	uOwnLight: { value: new Vector3(0.1, 0.13, 0.1) }
});

const PLACE = /* glsl */ `
#include <project_vertex>
{
	vec3 wetAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
	vUnder = uSurf.x - wetAt.y;
	vAhead = -(viewMatrix * vec4(wetAt, 1.0)).z;
	float over = cameraPosition.y - uSurf.x;
	if (uSurf.y > 0.5 && vUnder > 0.0 && over > 0.01) {
		// Water bends the ray: everything in it seems a quarter less deep.
		vec3 seenAt = vec3(wetAt.x, uSurf.x - vUnder * 0.76, wetAt.z);
		gl_Position = projectionMatrix * viewMatrix * vec4(seenAt, 1.0);
		vec3 skinAt = mix(cameraPosition, seenAt, over / (cameraPosition.y - seenAt.y));
		vec4 onSkin = projectionMatrix * viewMatrix * vec4(skinAt, 1.0);
		float far = distance(cameraPosition, skinAt);
		// As deep as the surface, a hand nearer for its waves, and in order among themselves.
		vec4 nearer = projectionMatrix * vec4(0.0, 0.0, -max(far - 0.05 - 0.05 * far, 0.07), 1.0);
		float deep = min(onSkin.z / onSkin.w, nearer.z / nearer.w) + 0.0012 * distance(cameraPosition, wetAt);
		gl_Position.z = deep * gl_Position.w;
	}
}`;

const SOAKS = /* glsl */ `
#include <roughnessmap_fragment>
// The chest lies right under the chin: a hand from the eye it would be a sheet of threads. The
// sleeves stay: in rest they hang beside the trunk, below the chest.
bool chest = abs(vRestAt.x) < 0.14 || vRestAt.y > 1.2;
if (uSurf.y > 0.5 && vStuff > 1.5 && chest && vAhead < 0.34) discard;
if (uSurf.y > 0.5 && vAhead < 0.07) discard;
// So would a bare one, dark in its own shadow. In rest the arms hang beside it.
bool lies = uSurf.y > 0.5 && cameraPosition.y - uSurf.x < 0.45;
if (lies && vAhead < 0.6 && abs(vRestAt.x) < 0.135 && vRestAt.y > 0.95) discard;
float soaked = uSurf.w * smoothstep(uSurf.z + 0.06, uSurf.z - 0.04,
	vRestAt.y + 0.05 * sin(vRestAt.x * 41.0 + vRestAt.z * 57.0));
bool onSkin = vStuff < 1.5;
// Wet cloth lets the light in and clings; on skin the water stands as a film and in beads.
diffuseColor.rgb *= mix(1.0, onSkin ? 0.9 : 0.5, soaked);`;

const FILM = /* glsl */ `
#include <metalnessmap_fragment>
roughnessFactor = mix(roughnessFactor, onSkin ? 0.2 : 0.42, soaked * (onSkin ? 0.85 : 0.7));`;

const THROUGH = /* glsl */ `
#include <opaque_fragment>
{
	float over = cameraPosition.y - uSurf.x;
	if (uSurf.y > 0.5 && over > 0.01) {
		vec3 ray = normalize(vCity - cameraPosition);
		float down = max(-ray.y, 0.02);
		float path = max(vUnder, 0.0) * (1.0 + 0.75 / max(down, 0.3));
		vec3 through = exp(-uSwallow * path * 1.5);
		vec3 seen = gl_FragColor.rgb * through + uOwnLight * (1.0 - through);
		float mirrors = 0.02 + 0.98 * pow(1.0 - down, 5.0);
		float shows = (1.0 - mirrors) * exp(-path * 0.75);
		float under = smoothstep(0.0, 0.006, vUnder);
		// Where the skin of the water meets an arm it climbs a little and shines.
		float rim = smoothstep(0.012, 0.0, abs(vUnder - 0.002)) * 0.35;
		gl_FragColor = vec4(mix(gl_FragColor.rgb * (1.0 + rim), seen, under), mix(1.0, shows, under));
	} else if (uSurf.y > 0.5) {
		// The light itself has come down through the water and lost its red on the way.
		gl_FragColor.rgb *= exp(-uSwallow * 0.8 * max(vUnder, 0.0));
	}
}`;

export function wetMaterial(inks: Inks, wet: Wet): MeshStandardMaterial {
	const material = bodyMaterial(inks);
	const inner = material.onBeforeCompile;
	material.transparent = true;
	material.onBeforeCompile = (shader, renderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, wet);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nuniform vec4 uSurf;\nvarying float vUnder, vAhead;'
			)
			.replace('#include <project_vertex>', PLACE);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				uniform vec4 uSurf;
				uniform vec3 uSwallow, uOwnLight;
				varying float vUnder, vAhead;`
			)
			.replace('#include <roughnessmap_fragment>', SOAKS)
			.replace('#include <metalnessmap_fragment>', FILM)
			.replace('#include <opaque_fragment>', THROUGH);
	};
	material.customProgramCacheKey = () => 'guest body wet';
	return material;
}
