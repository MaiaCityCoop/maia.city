import{$n as e,Qn as t,V as n,bt as r,c as i,h as a,mt as o,s}from"./BEgaXznR.js";var c=[`tram`,`asphalt`,`rail`,`cycle`,`path`,`plaza`,`water`,`grass`,`wood`,`pavement`],l={uTime:{value:0},uWet:{value:0},uSnow:{value:0},uNight:{value:0},uWind:{value:new t},uSun:{value:new e(0,1,0)},uClouds:{value:null},uCloudSpan:{value:6e3},uCloudAt:{value:new t},uCloudDark:{value:0}};function u(e){l.uTime.value=e.time,l.uWet.value=e.air.wet,l.uSnow.value=e.air.snow,l.uNight.value=e.air.night,l.uWind.value.set(...e.air.windTo).multiplyScalar(e.air.wind),l.uSun.value.set(...e.sun.dir)}var d=`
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
`;function f(e,t={}){let{soak:n=.35,film:r=.16,snow:i=!0}=t;return e.onBeforeCompile=e=>{Object.assign(e.uniforms,l),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vCity;
varying vec3 vUpward;`).replace(`#include <project_vertex>`,`#include <project_vertex>
				vec4 cityAt = vec4(transformed, 1.0);
				vec3 cityUp = objectNormal;
				#ifdef USE_INSTANCING
					cityAt = instanceMatrix * cityAt;
					cityUp = mat3(instanceMatrix) * cityUp;
				#endif
				vCity = (modelMatrix * cityAt).xyz;
				vUpward = normalize(mat3(modelMatrix) * cityUp);`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>\n${d}\n${t.head??``}`).replace(`#include <color_fragment>`,`#include <color_fragment>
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
				reflectedLight.directSpecular *= cityLit;`)},e.customProgramCacheKey=()=>JSON.stringify(t),e}var p={tram:{colour:6973282,rough:.8},asphalt:{colour:4934735,rough:.92},rail:{colour:6182476,rough:1},cycle:{colour:8212552,rough:.9},path:{colour:0xa89c86,rough:.95},plaza:{colour:0xa9a297,rough:.8},water:{colour:3102288,rough:.12},grass:{colour:6060602,rough:1},wood:{colour:4612143,rough:1},pavement:{colour:9473156,rough:.9}},m=512,h=9;function g(e,t){let n=e.pieces,r=e.xz,i=e.index,a=new Map;for(let e=0;e<n.length;e+=h){let[o,,s,l,u,d,f,p,g]=n.subarray(e,e+h),_=`${o}:${Math.floor(s/m)}:${Math.floor(l/m)}`,v=a.get(_);v||a.set(_,v={surface:c[o],pos:[],index:[]});let y=v.pos.length/3;for(let e=d;e<d+f;e++){let n=s+r[e*2]/65535*u,i=l+r[e*2+1]/65535*u;v.pos.push(n,t(n,i),i)}for(let e=p;e<p+g;e++)v.index.push(y+i[e])}return _(a)}function _(e){let t=new n;t.name=`map`;let l=new Map(c.map(e=>[e,f(new r({color:new a(p[e].colour),roughness:p[e].rough}),{soak:e===`water`?0:.42,film:.08,snow:e!==`water`})]));for(let n of e.values()){let e=new i;e.setAttribute(`position`,new s(new Float32Array(n.pos),3)),v(n),e.setIndex(new s(new Uint32Array(n.index),1)),e.computeVertexNormals();let r=new o(e,l.get(n.surface));r.receiveShadow=!0,r.matrixAutoUpdate=!1,t.add(r)}return t}function v({pos:e,index:t}){for(let n=0;n<t.length;n+=3){let[r,i,a]=[t[n]*3,t[n+1]*3,t[n+2]*3];(e[i+2]-e[r+2])*(e[a]-e[r])-(e[i]-e[r])*(e[a+2]-e[r+2])<0&&([t[n+1],t[n+2]]=[t[n+2],t[n+1]])}}var y=({data:e,height:t})=>({object:g(e.ground,t),update:u});export{y as make};