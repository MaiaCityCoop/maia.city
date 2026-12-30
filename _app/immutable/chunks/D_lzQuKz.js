import{$n as e,Qn as t}from"./BEgaXznR.js";var n={broad:.045,wide:.23,fine:3.1,finest:11,grain:.45,near:.17,far:.42},r=e=>{let t=e=>e.toFixed(3),r=n;return`
float snowLies(vec2 at, float px, float snow) {
	float broad = ${e}(at * ${t(r.broad)}) * 0.55 + ${e}(at * ${t(r.wide)} + 7.0) * 0.45;
	float away = smoothstep(0.03, 0.3, px);
	float fine = ${e}(at * ${t(r.fine)}) * 0.5 + ${e}(at * ${t(r.finest)} + 3.0) * 0.5;
	fine = mix(fine, 0.5, away);
	float soft = mix(${t(r.near)}, ${t(r.far)}, away);
	float lies = smoothstep(-soft, soft, 1.5 * pow(max(snow, 0.0), 0.72) - mix(broad, fine, ${t(r.grain)}));
	return lies * smoothstep(0.0, 0.12, snow);
}
`},i={uTime:{value:0},uWet:{value:0},uSnow:{value:0},uNight:{value:0},uWind:{value:new t},uSun:{value:new e(0,1,0)},uClouds:{value:null},uCloudSpan:{value:6e3},uCloudAt:{value:new t},uCloudDark:{value:0}};function a(e){i.uTime.value=e.time,i.uWet.value=e.air.wet,i.uSnow.value=e.air.snow,i.uNight.value=e.air.night,i.uWind.value.set(...e.air.windTo).multiplyScalar(e.air.wind),i.uSun.value.set(...e.sun.dir)}var o=`90.0`,s=`
varying vec3 vCity;
varying vec3 vUpward;
uniform float uTime, uWet, uSnow, uNight, uCloudSpan, uCloudDark;
uniform vec2 uWind, uCloudAt;
uniform vec3 uSun;
uniform sampler2D uClouds;
float cityHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cityNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(cityHash(i), cityHash(i + vec2(1, 0)), f.x),
		mix(cityHash(i + vec2(0, 1)), cityHash(i + vec2(1, 1)), f.x), f.y);
}
 
float cloudLight(vec3 at) {
	if (uCloudDark <= 0.0) return 1.0;
	vec2 ground = at.xz + uSun.xz / max(uSun.y, 0.12) * (1200.0 - at.y);
	return 1.0 - uCloudDark * texture2D(uClouds, (ground + uCloudAt) / uCloudSpan).r;
}
${r(`cityNoise`)}`;function c(e,t={}){let{soak:n=.35,film:r=.16,snow:a=!0}=t;return e.onBeforeCompile=e=>{Object.assign(e.uniforms,i),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vCity;
varying vec3 vUpward;`).replace(`#include <project_vertex>`,`#include <project_vertex>
				vec4 cityAt = vec4(transformed, 1.0);
				vec3 cityUp = objectNormal;
				#ifdef USE_INSTANCING
					cityAt = instanceMatrix * cityAt;
					cityUp = mat3(instanceMatrix) * cityUp;
				#endif
				vCity = (modelMatrix * cityAt).xyz;
				vUpward = normalize(mat3(modelMatrix) * cityUp);`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>\n${s}\n${t.head??``}`).replace(`#include <color_fragment>`,`#include <color_fragment>
				${t.colour??``}
				// The noon sun takes thin snow off slopes that look south; a real snowfall covers them all.
				float southern = uSnow * 0.45 * max(normalize(vUpward).z, 0.0) * smoothstep(0.8, 0.3, uSnow);
				float cityLying = ${a?`smoothstep(0.35, 0.8, normalize(vUpward).y)`:`0.0`}
					* snowLies(vCity.xz, length(fwidth(vCity.xz)), uSnow - southern);
				float citySoaked = uWet * (1.0 - cityLying);
				diffuseColor.rgb *= 1.0 - ${n.toFixed(3)} * citySoaked;
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.93), cityLying);`).replace(`#include <roughnessmap_fragment>`,`#include <roughnessmap_fragment>
				${t.rough??``}
				roughnessFactor = mix(roughnessFactor, ${r.toFixed(3)},
					citySoaked * smoothstep(0.2, 0.95, normalize(vUpward).y));
				roughnessFactor = mix(roughnessFactor, 0.95, cityLying);`).replace(`#include <opaque_fragment>`,`// A glint too bright for the picture's numbers shines through any fog and leaves black
				// blocks around it: light stays a number, and one that can be mixed.
				float citySum = outgoingLight.r + outgoingLight.g + outgoingLight.b;
				outgoingLight = isnan(citySum) || isinf(citySum) ? vec3(0.0) : min(outgoingLight, vec3(${o}));
				#include <opaque_fragment>`).replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>\n${t.glow??``}`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>
				float cityLit = cloudLight(vCity);
				reflectedLight.directDiffuse *= cityLit;
				reflectedLight.directSpecular *= cityLit;`)},e.customProgramCacheKey=()=>JSON.stringify(t),e}export{i as n,c as r,a as t};