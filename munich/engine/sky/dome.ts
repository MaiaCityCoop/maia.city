// The sky behind everything: air, sun, moon, the clouds' picture, the Alps and the land beyond the
// map. It is drawn as part of the city, last and at the greatest depth, so it costs only the pixels
// that show it and every roof keeps its smooth edge against it.
import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from 'three';
import { AIR_GLSL } from './air.glsl';
import { ALPS_GLSL, alpsTexture } from './alps';
import { LAND_GLSL } from './land.glsl';
import { cloud, sky } from './uniforms';

/** One triangle over the whole picture, at the far end of the depth range. A box around the eye has
 * corners beside it, and with the eye turned by just 45 degrees they tore the sky: a red wedge as
 * tall as the houses. */
const FAR_AWAY = /* glsl */ `
varying vec3 vDir;
void main() {
	vec4 seen = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
	vDir = transpose(mat3(viewMatrix)) * (seen.xyz / seen.w);
	gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

const DRAW = /* glsl */ `
varying vec3 vDir;
${AIR_GLSL}
${LAND_GLSL}
${ALPS_GLSL}
uniform vec3 uEye, uLow, uMoonDir;
uniform float uMoonGlow, uClear;
uniform sampler2D uCloudView;
uniform vec2 uScreen;
uniform bool uCloudy;

vec3 sunDisc(vec3 dir, vec3 colour) {
	float off = acos(clamp(dot(dir, uSunDir), -1.0, 1.0)) / 0.00465;
	float soft = max(fwidth(off), 0.02);
	if (off > 1.0 + soft * 2.0) return vec3(0.0);
	float rim = sqrt(max(1.0 - min(off, 1.0) * min(off, 1.0), 0.0));
	return colour * (0.4 + 0.6 * rim) * smoothstep(1.0 + soft, 1.0 - soft, off);
}
/** A little larger than life, as the eye remembers it; lit from where the sun is. */
vec4 moonDisc(vec3 dir) {
	vec3 side = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), up = cross(side, uMoonDir);
	vec2 at = vec2(dot(dir, side), dot(dir, up)) / 0.0072;
	float r = length(at);
	if (r > 1.1 || dot(dir, uMoonDir) < 0.0) return vec4(0.0);
	vec3 n = side * at.x + up * at.y - uMoonDir * sqrt(max(1.0 - r * r, 0.0));
	float lit = smoothstep(-0.05, 0.25, dot(n, uSunDir));
	float seas = smoothstep(0.35, 0.7, landNoise(at * 1.7 + 4.2) * 0.7 + landNoise(at * 5.0) * 0.3);
	float soft = max(fwidth(r), 0.02);
	return vec4(vec3(1.0, 0.95, 0.86) * mix(1.0, 0.5, seas) * (lit + 0.012) * uMoonGlow,
		smoothstep(1.0 + soft, 1.0 - soft, r));
}
void main() {
	vec3 dir = normalize(vDir);
	if (dir.y < 0.0) {
		// Down by the river one stands below the open country: only haze is left to see of it there.
		float way = uEye.y > LAND_Y ? (uEye.y - LAND_Y) / max(-dir.y, 1e-4) : 60000.0;
		vec2 at = uEye.xz + dir.xz * way;
		vec3 land = way > 40000.0 ? uLand * 0.14 : landAt(at, way * fwidth(dir.y) / max(-dir.y, 0.02));
		vec3 near = withAlps(land, dir, uLand, uClear);
		gl_FragColor = vec4(near, 1.0);
		return;
	}
	vec3 light = behindClouds(dir);
	light = withAlps(light, dir, uLand * 0.8, uClear);
	vec4 moon = moonDisc(dir);
	light = mix(light, light + moon.rgb, moon.a);
	light += sunDisc(dir, uLow * 14.0);
	// Under a closed cover no clear sky shines through where the clouds meet the horizon.
	light = mix(light, uGrey, uLid * uLid * smoothstep(0.09, 0.03, dir.y));
	if (uCloudy) {
		vec4 clouds = texture2D(uCloudView, gl_FragCoord.xy / uScreen);
		light = light * clouds.a + clouds.rgb;
	}
	gl_FragColor = vec4(light, 1.0);
}`;

export class Dome {
	readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

	constructor() {
		const material = new ShaderMaterial({
			uniforms: {
				...sky,
				uSlab: cloud.uSlab,
				uAlps: { value: alpsTexture() },
				uClear: { value: 1 },
				uCloudy: { value: false }
			},
			vertexShader: FAR_AWAY,
			fragmentShader: DRAW,
			depthWrite: false,
			fog: false
		});
		const over = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);
		const triangle = new BufferGeometry().setAttribute('position', new BufferAttribute(over, 3));
		this.mesh = new Mesh(triangle, material);
		this.mesh.name = 'sky';
		this.mesh.frustumCulled = false;
		this.mesh.matrixAutoUpdate = false;
		this.mesh.renderOrder = 1000;
	}

	update(clear: number): void {
		const u = this.mesh.material.uniforms;
		u.uClear!.value = clear;
		u.uCloudy!.value = sky.uCloudView.value !== null;
	}

	dispose(): void {
		this.mesh.material.uniforms.uAlps!.value.dispose();
		this.mesh.material.dispose();
		this.mesh.geometry.dispose();
	}
}
