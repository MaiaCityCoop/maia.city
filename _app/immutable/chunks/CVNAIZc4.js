import{$n as e,Rt as t,Wn as n,at as r,bn as i,bt as a,er as o,ot as s,w as c}from"./BEgaXznR.js";import{r as l}from"./D_lzQuKz.js";import{r as u}from"./CiY4sv7S.js";import{d,s as f,t as p}from"./73CLoKuH.js";function m(e,a=p()){let o=new c(a,512,512,f.length);return o.format=t,o.type=n,o.wrapS=o.wrapT=i,o.magFilter=r,o.minFilter=s,o.generateMipmaps=!0,o.anisotropy=e,o.needsUpdate=!0,u(o)}var h={plain:[3354667,.55,0,.5],brick:[0xa99f90,.9,0,1],ashlar:[4867647,.86,0,1],plaster:[9274741,.9,0,.6],tiles:[3748653,.8,0,1.2],copper:[3621434,.55,0,.9],carved:[2499359,.86,0,1.2],lead:[1843752,.12,0,.35],panes:[1448736,.1,0,.6],clock:[0xe8bd55,.95,0,.4],planks:[2102799,.7,0,.8],flowers:[3103268,.8,0,1.4],fresco:[4413818,.9,0,0],rustic:[4867647,.88,0,1.4]},g=e=>f.indexOf(e),_=f.length,v=`
uniform highp sampler2DArray uSkins;
uniform vec3 uSecond[${_}];
uniform vec4 uFeel[${_}];
uniform float uHour, uFlood, uBloom;
varying vec3 vSkin;
varying vec4 vTint;
float landmarkGlass;
 
float hand(vec2 p, float turn, float reach, float wide) {
	float a = turn * 6.2831853;
	vec2 q = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
	float w = wide * (1.0 - 0.55 * smoothstep(0.1, reach, q.y));
	float soft = fwidth(q.x) + 0.004;
	return (1.0 - smoothstep(w, w + soft, abs(q.x))) * step(-0.18, q.y) * step(q.y, reach);
}`,y=`
int skin = int(vSkin.z + 0.5);
vec4 texel = texture(uSkins, vec3(vSkin.xy, float(skin)));
vec3 tint = vTint.rgb * vTint.rgb;
bool glazed = skin == ${g(`lead`)} || skin == ${g(`panes`)};
landmarkGlass = glazed ? texel.g : 0.0;
float second = texel.g;
if (skin == ${g(`clock`)}) {
	vec2 dial = vSkin.xy * 2.0 - 1.0;
	second = max(second * step(length(dial), 1.0),
		max(hand(dial, uHour / 12.0, 0.52, 0.05), hand(dial, fract(uHour), 0.82, 0.035)));
}
vec3 first = glazed ? vec3(skin == ${g(`lead`)} ? 0.05 : 0.42) : tint;

if (skin == ${g(`flowers`)}) {
	first = mix(vec3(0.012, 0.024, 0.014), first, uBloom);
	second *= mix(0.35, 1.0, uBloom);
}
diffuseColor.rgb = mix(first, uSecond[skin], second) * texel.r * 2.0;

if (normalize(vUpward).y > 0.2) {
	if (skin == ${g(`tiles`)}) diffuseColor.rgb *= vec3(1.0, 1.04, 0.74);
	if (skin == ${g(`copper`)}) diffuseColor.rgb *= vec3(1.22, 1.02, 0.78);
}

if (!glazed && skin != ${g(`clock`)}) {
	float along = vCity.x + vCity.z;
	float grime = cityNoise(vec2(along * 1.3, vCity.y * 0.09)) * 0.6
		+ cityNoise(vec2(along * 0.11, vCity.y * 0.16)) * 0.4;
	diffuseColor.rgb *= 1.0 - 0.24 * smoothstep(0.42, 0.95, grime) * (1.0 - abs(vUpward.y));
}`,b=`
roughnessFactor = mix(uFeel[skin].x, uFeel[skin].x * 0.8, texel.r);
if (glazed) roughnessFactor = mix(0.6, uFeel[skin].x, landmarkGlass);
`,x=`

float lampside = clamp(0.75 - 0.6 * normalize(vUpward).y, 0.0, 1.0);

float pool = 0.62 + 0.38 * sin((vCity.x - vCity.z) * 0.45) * sin((vCity.x + vCity.z) * 0.45 + 1.0);
totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.76, 0.47) * vTint.a * vTint.a
	* uFlood * lampside * pool * 2.6;
if (glazed) {
	totalEmissiveRadiance += tint * landmarkGlass * uNight * 1.1 * (0.5 + texel.r);
	#if !defined(USE_ENVMAP) && NUM_HEMI_LIGHTS > 0
		
		vec3 seen = normalize(vViewPosition);
		float graze = pow(1.0 - clamp(dot(seen, normal), 0.0, 1.0), 4.0);
		totalEmissiveRadiance += hemisphereLights[0].skyColor * landmarkGlass * (0.035 + 0.4 * graze);
	#endif
}
if (skin == ${g(`clock`)})
	totalEmissiveRadiance += mix(tint, uSecond[skin], second) * uNight * 0.9;`,S=`
#include <normal_fragment_maps>
{
	
	vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
	vec2 s0 = dFdx(vSkin.xy), s1 = dFdy(vSkin.xy);
	vec3 a = cross(q1, normal), b = cross(normal, q0);
	vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
	float size = max(dot(T, T), dot(B, B));
	vec2 slope = (texel.ba * 2.0 - 1.0) * uFeel[skin].z;
	if (size > 0.0) normal = normalize(normal - (T * slope.x + B * slope.y) * inversesqrt(size));
}`,C=`
#include <metalnessmap_fragment>
#ifdef USE_ENVMAP

if (skin == ${g(`plain`)} && tint.g > tint.b * 4.0) {
	metalnessFactor = 0.85;
	roughnessFactor = 0.34;
}
#endif`,w=new WeakMap,T=e=>w.has(e);function E(e,t){let n=w.get(e)??{texture:m(Math.min(e.capabilities.getMaxAnisotropy(),8),t),users:0};return w.set(e,n),n.users++,{texture:n.texture,dispose:()=>{--n.users>0||(n.texture.dispose(),w.delete(e))}}}function D(t,n){let r=E(t,n),i={uHour:{value:12},uFlood:{value:0},uBloom:{value:1}},s=l(new a({roughness:.9}),{soak:.3,head:v,colour:y,rough:b,glow:x}),c=s.onBeforeCompile;return s.onBeforeCompile=(t,n)=>{c.call(s,t,n),Object.assign(t.uniforms,i,{uSkins:{value:r.texture},uSecond:{value:f.map(t=>new e(...d(h[t][0])))},uFeel:{value:f.map(e=>new o(h[e][1],h[e][2],h[e][3],0))}}),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec4 aSkin;
attribute vec4 aTint;
varying vec3 vSkin;
varying vec4 vTint;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vSkin = vec3(aSkin.xy / aSkin.w, aSkin.z);
vTint = aTint;`),t.fragmentShader=t.fragmentShader.replace(`#include <normal_fragment_maps>`,S).replace(`#include <metalnessmap_fragment>`,C)},{material:s,lamps:i,texture:r}}export{D as n,T as t};