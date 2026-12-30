import{$n as e,Qn as t,V as n,bt as r,c as i,mt as a,s as o}from"./BEgaXznR.js";var s={uTime:{value:0},uWet:{value:0},uSnow:{value:0},uNight:{value:0},uWind:{value:new t},uSun:{value:new e(0,1,0)},uClouds:{value:null},uCloudSpan:{value:6e3},uCloudAt:{value:new t},uCloudDark:{value:0}};function c(e){s.uTime.value=e.time,s.uWet.value=e.air.wet,s.uSnow.value=e.air.snow,s.uNight.value=e.air.night,s.uWind.value.set(...e.air.windTo).multiplyScalar(e.air.wind),s.uSun.value.set(...e.sun.dir)}var l=`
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
/** 1 in the sun, less under a cloud, at a point of the city. */
float cloudLight(vec3 at) {
	if (uCloudDark <= 0.0) return 1.0;
	vec2 ground = at.xz + uSun.xz / max(uSun.y, 0.12) * (1200.0 - at.y);
	return 1.0 - uCloudDark * texture2D(uClouds, (ground + uCloudAt) / uCloudSpan).r;
}
`;function u(e,t={}){let{soak:n=.35,film:r=.16,snow:i=!0}=t;return e.onBeforeCompile=e=>{Object.assign(e.uniforms,s),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vCity;
varying vec3 vUpward;`).replace(`#include <project_vertex>`,`#include <project_vertex>
				vec4 cityAt = vec4(transformed, 1.0);
				vec3 cityUp = objectNormal;
				#ifdef USE_INSTANCING
					cityAt = instanceMatrix * cityAt;
					cityUp = mat3(instanceMatrix) * cityUp;
				#endif
				vCity = (modelMatrix * cityAt).xyz;
				vUpward = normalize(mat3(modelMatrix) * cityUp);`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>\n${l}\n${t.head??``}`).replace(`#include <color_fragment>`,`#include <color_fragment>
				${t.colour??``}
				float cityLying = ${i?`smoothstep(0.35, 0.8, normalize(vUpward).y)`:`0.0`}
					* smoothstep(0.0, 0.55, uSnow * 1.5 - cityNoise(vCity.xz * 0.7) * 0.5);
				float citySoaked = uWet * (1.0 - cityLying);
				diffuseColor.rgb *= 1.0 - ${n.toFixed(3)} * citySoaked;
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.93), cityLying);`).replace(`#include <roughnessmap_fragment>`,`#include <roughnessmap_fragment>
				${t.rough??``}
				roughnessFactor = mix(roughnessFactor, ${r.toFixed(3)},
					citySoaked * smoothstep(0.2, 0.95, normalize(vUpward).y));
				roughnessFactor = mix(roughnessFactor, 0.95, cityLying);`).replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>\n${t.glow??``}`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>
				float cityLit = cloudLight(vCity);
				reflectedLight.directDiffuse *= cityLit;
				reflectedLight.directSpecular *= cityLit;`)},e.customProgramCacheKey=()=>JSON.stringify(t),e}var d=512,f=6,p=e=>(e/255)**2.2;function m(e,t,n,r,i){let a=n*f,o=t.info[a],s=o+t.info[a+1]-(t.info[a+1]?0:1.5),c=o+t.info[a+2],l=[0,1,2].map(e=>p(t.tint[n*6+e])),u=r;for(let n of i){for(let r=0;r<n;r++){let i=u+(r+1)%n,[a,o]=[t.points[(u+r)*2]/100,t.points[(u+r)*2+1]/100],[d,f]=[t.points[i*2]/100,t.points[i*2+1]/100],p=e.pos.length/3;e.pos.push(a,s,o,d,s,f,d,c,f,a,c,o);for(let t=0;t<4;t++)e.colour.push(l[0],l[1],l[2]);e.index.push(p,p+2,p+1,p,p+3,p+2)}u+=n}}function h(e,t,n){let r=t.info[n*f]+t.info[n*f+2],[i,a,,o]=t.roofAt.subarray(n*2,n*2+4),s=[3,4,5].map(e=>p(t.tint[n*6+e])),c=e=>[t.roofXZ[e*2]/100,r+t.roofY[e]/100,t.roofXZ[e*2+1]/100];for(let n=a;n<o;n+=3){let[r,a,o]=[0,1,2].map(e=>c(i+t.roofIndex[n+e])),l=(a[2]-r[2])*(o[0]-r[0])-(a[0]-r[0])*(o[2]-r[2]),u=e.pos.length/3;e.pos.push(...r,...l<0?o:a,...l<0?a:o);for(let t=0;t<3;t++)e.colour.push(s[0],s[1],s[2]);e.index.push(u,u+1,u+2)}}function g(e,t){let n=e,r=new Map,i=0,a=0;for(;i<n.rings.length;){let e=n.rings[i],o=n.rings[i+1],s=[...n.rings.subarray(i+2,i+2+o)],c=n.points[a*2]/100,l=n.points[a*2+1]/100,u=`${Math.floor(c/d)}:${Math.floor(l/d)}`,f=r.get(u);f||r.set(u,f={pos:[],colour:[],index:[]}),t(e)||(m(f,n,e,a,s),h(f,n,e)),a+=s.reduce((e,t)=>e+t,0),i+=2+o}return _(r)}function _(e){let t=new n;t.name=`blocks`;let s=u(new r({vertexColors:!0,roughness:.88,flatShading:!0}));for(let n of e.values()){let e=new i;e.setAttribute(`position`,new o(new Float32Array(n.pos),3)),e.setAttribute(`color`,new o(new Float32Array(n.colour),3)),e.setIndex(new o(new Uint32Array(n.index),1)),e.computeVertexNormals();let r=new a(e,s);r.castShadow=!0,r.receiveShadow=!0,r.matrixAutoUpdate=!1,t.add(r)}return t}var v=({data:e})=>({object:g(e.buildings,()=>!1),update:c});export{v as make};