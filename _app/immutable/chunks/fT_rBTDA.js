import{Qn as e,bt as t}from"./BEgaXznR.js";import{r as n}from"./D_lzQuKz.js";import{n as r,r as i}from"./B4AW7v59.js";import{a,i as o,t as s}from"./DeNm2sX7.js";var c=s.length,l=o(`asphaltPatched`),u=`
uniform sampler2DArray uPhoto, uRelief;
uniform vec4 uMean[${c}];
uniform float uShown[${c}];
const float photoMetres[${c}] = float[${c}](${s.map(e=>a(e).metres.toFixed(2))});
const float photoRound[${c}] = float[${c}](${s.map(e=>(a(e).round??0).toFixed(2))});
 
struct CityPhoto { vec3 tone; float rough; vec2 lean; };
float photoHash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float photoNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(photoHash(i), photoHash(i + vec2(1, 0)), f.x),
		mix(photoHash(i + vec2(0, 1)), photoHash(i + vec2(1, 1)), f.x), f.y);
}
float photoLight(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
 
vec2 photoShift(vec2 seed, vec2 jump) {
	return floor(vec2(photoHash(seed), photoHash(seed + 19.7)) / jump) * jump;
}
 
vec2 photoJump(int layer, vec2 to, vec2 jump) {
	if (max(jump.x, jump.y) < 0.01 || max(jump.x, jump.y) >= 1.0) return vec2(0.0);
	if (jump.x < 0.01) return photoShift(vec2(floor(to.y / jump.y), 3.0), jump);
	if (jump.y < 0.01) return photoShift(vec2(floor(to.x / jump.x), 3.0), jump);
	vec2 p = to / vec2(jump.x, jump.y * 0.5);
	float row = floor(p.y), col = p.x + 0.5 - 0.5 * mod(row, 2.0), corner = photoRound[layer];
	
	if (corner > 0.0 && fract(p.y) > 0.96 - corner * pow(abs(2.0 * fract(col) - 1.0), 2.4)) {
		row += 1.0;
		col = p.x + 0.5 - 0.5 * mod(row, 2.0);
	}
	return photoShift(vec2(floor(col), row), jump);
}
CityPhoto cityPhoto(int layer, vec2 at, vec2 jump) {
	float l = float(layer);
	vec4 mean = uMean[layer];
	vec2 to = vec2(at.x, -at.y), dx = dFdx(to), dy = dFdy(to);
	vec2 shift = photoJump(layer, to, jump), other = vec2(0.0);
	float w = 0.0;
	if (max(jump.x, jump.y) < 0.01) {
		float patches = photoNoise(to * 0.9 + 31.7) * 7.0 + photoNoise(to * 4.0) * 0.35;
		float first = floor(patches);
		w = smoothstep(0.3, 0.7, patches - first);
		shift = photoShift(vec2(first, 5.0), jump);
		other = photoShift(vec2(first + 1.0, 5.0), jump);
	}
	vec4 c = textureGrad(uPhoto, vec3(to + shift, l), dx, dy);
	vec2 n = textureGrad(uRelief, vec3(to + shift, l), dx, dy).rg;
	if (w > 0.0) {
		vec4 c2 = textureGrad(uPhoto, vec3(to + other, l), dx, dy);
		vec2 n2 = textureGrad(uRelief, vec3(to + other, l), dx, dy).rg;
		
		float edge = (photoLight(c2.rgb) - photoLight(c.rgb)) / photoLight(mean.rgb);
		w = clamp(w + edge * w * (1.0 - w) * 2.0, 0.0, 1.0);
		c = mix(c, c2, w);
		n = mix(n, n2, w);
	}
	vec2 far = mat2(0.8, 0.6, -0.6, 0.8) * to * photoMetres[layer] / 9.0;
	float wide = photoLight(textureLod(uPhoto, vec3(far, ${l}.0), 5.0).rgb);
	float tone = 1.0 + 0.5 * uShown[${l}] * (wide / photoLight(uMean[${l}].rgb) - 1.0);
	tone = clamp(tone, 0.9, 1.1);
	float shown = uShown[layer];
	return CityPhoto(
		mix(vec3(1.0), c.rgb / mean.rgb * tone, shown),
		mix(1.0, c.a / mean.a, shown),
		(n * 2.0 - 1.0) * shown
	);
}
 
vec3 cityLean(vec3 normal, vec2 lean, vec2 at, vec3 eye) {
	vec3 q0 = dFdx(eye), q1 = dFdy(eye);
	vec2 s0 = dFdx(at), s1 = dFdy(at);
	vec3 p1 = cross(q1, normal), p0 = cross(normal, q0);
	vec3 t = p1 * s0.x + p0 * s1.x, b = p1 * s0.y + p0 * s1.y;
	float big = max(dot(t, t), dot(b, b));
	if (big == 0.0) return normal;
	float up = sqrt(max(0.05, 1.0 - dot(lean, lean)));
	return normalize((t * lean.x + b * lean.y) * inversesqrt(big) + normal * up);
}
`,d=`
uniform sampler2DArray uDepth;
uniform vec4 uDepthIn;
uniform float uDeep;
vec2 cityDeep(int layer, vec2 at, float metres, vec2 jump, vec3 normal, vec3 eye) {
	float near = smoothstep(14.0, 7.0, length(eye)) * uShown[layer];
	if (near <= 0.0) return at;
	vec2 dx = dFdx(at) / metres, dy = dFdy(at) / metres;
	vec3 q0 = dFdx(eye), q1 = dFdy(eye), look = -normalize(eye);
	vec2 s0 = dFdx(at), s1 = dFdy(at);
	vec3 p1 = cross(q1, normal), p0 = cross(normal, q0);
	vec3 t = p1 * s0.x + p0 * s1.x, b = p1 * s0.y + p0 * s1.y;
	float big = max(dot(t, t), dot(b, b));
	if (big == 0.0) return at;
	vec2 slant = vec2(dot(look, t), dot(look, b)) * inversesqrt(big) / max(0.25, dot(look, normal));
	vec2 stride = -slant * uDeep * near / 12.0;
	float under = 0.0;
	vec2 p = at;
	for (int i = 0; i < 12; i++) {
		vec2 uv = vec2(p.x, -p.y) / metres;
		uv += photoJump(layer, uv, jump);
		float ground = 1.0 - dot(uDepthIn, textureGrad(uDepth, vec3(uv, float(layer)),
			vec2(dx.x, -dx.y), vec2(dy.x, -dy.y)));
		float gone = float(i) / 12.0;
		if (gone >= ground) {
			float over = gone - ground, before = under;
			return p - stride * over / max(1e-4, over + before);
		}
		under = ground - gone;
		p += stride;
	}
	return p;
}
`,f={box:{names:e=>`${e} vec3 vPhotoAt;\nflat ${e} vec3 vPhotoFace;`,vertex:`
	mat4 photoAll = modelMatrix;
	vec2 photoOdd = vec2(0.0);
	#ifdef USE_INSTANCING
		photoAll = modelMatrix * instanceMatrix;
		photoOdd = fract(instanceMatrix[3].xz * 0.137) * 7.0;
	#endif
	vec3 photoSize = vec3(length(photoAll[0].xyz), length(photoAll[1].xyz), length(photoAll[2].xyz));
	vPhotoAt = position * photoSize + vec3(photoOdd, photoOdd.x);
	vPhotoFace = normal / photoSize;
`,head:`
vec2 photoPlace() {
	vec3 n = normalize(vPhotoFace);
	vec3 across = abs(n.y) > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(n.z, 0.0, -n.x));
	return vec2(dot(vPhotoAt, across), dot(vPhotoAt, cross(n, across)));
}
`,at:`photoPlace()`},uv:{names:e=>`${e} vec2 vPhotoAt;`,vertex:`vPhotoAt = uv;`,head:``,at:`vPhotoAt`}},p={glassDirt:{colour:`diffuseColor.a *= smoothstep(0.75, 1.9, photo.rough) * 0.35;`},velvet:{light:`float photoPile = 1.0 - abs(dot(normal, normalize(vViewPosition)));
		diffuseColor.rgb *= 0.7 + 2.2 * photoPile * photoPile * photoPile;`}};function m(e,t,n){let r=f[t.map??`box`],i=(t,n,r)=>{e[t]=e[t].replace(`#include <${n}>`,`#include <${n}>\n${r}`)};i(`vertexShader`,`common`,r.names(`out`)),i(`vertexShader`,`begin_vertex`,r.vertex);let a=t.deep?d:``;i(`fragmentShader`,`common`,`${r.names(`in`)}
		uniform int uLayer;
		uniform vec3 uLie;
		uniform vec2 uJump;
		${u}${a}${r.head}`),i(`fragmentShader`,`color_fragment`,`vec2 photoAt = ${r.at};
		if (uLie.y > 0.5) photoAt = photoAt.yx;
		vec2 photoFlat = photoAt;
		${t.deep?`photoAt = cityDeep(uLayer, photoAt, uLie.x, uJump, normalize(vNormal), -vViewPosition);`:``}
		CityPhoto photo = cityPhoto(uLayer, photoAt / uLie.x, uJump);
		diffuseColor.rgb *= photo.tone;
		${p[n]?.colour??``}`),i(`fragmentShader`,`roughnessmap_fragment`,`roughnessFactor = min(1.0, roughnessFactor * photo.rough);`),i(`fragmentShader`,`normal_fragment_maps`,`normal = cityLean(normal, photo.lean * uLie.z, photoFlat, -vViewPosition);
		${p[n]?.light??``}`)}function h(s,c={}){let l=a(s),u=s===`glassDirt`,d=new t({color:c.colour??l.colour,roughness:c.rough??l.rough,metalness:l.metal??0,transparent:u,depthWrite:!u});c.indoors||n(d,{soak:l.soak,film:l.film,...c.weather});let[f,h]=[d.onBeforeCompile,c.indoors?``:d.customProgramCacheKey()],g={uLayer:{value:o(s)},uLie:{value:[l.metres*(c.size??1),+!!c.turn,c.bumps??1]},uJump:{value:new e(...l.jump??[1,1])},uDeep:{value:l.deep??.01}};return d.onBeforeCompile=(e,t)=>{f.call(d,e,t),Object.assign(e.uniforms,i,g),m(e,c,s),t&&r(t)},d.customProgramCacheKey=()=>[h,`photo`,c.map??`box`,c.deep??!1,p[s]?s:``].join(),d}export{u as n,h as t};