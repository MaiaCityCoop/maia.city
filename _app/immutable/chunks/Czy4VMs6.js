import{$n as e,B as t,Et as n,Fn as r,K as i,Qn as a,St as o,Wn as s,at as c,bn as l,bt as u,er as d,gt as f,h as p,hn as m,ir as h,kn as g,mt as _,ot as v,w as y}from"./BEgaXznR.js";import{n as b,r as ee}from"./D_lzQuKz.js";import{n as x}from"./ChfsTlsx.js";import{i as S,r as C}from"./B-BLEP_z.js";import{d as te}from"./_volC2w7.js";import{_ as w,c as ne,g as re,h as ie,m as ae,n as T,p as E,r as D,t as O,v as oe}from"./Bqij6hH1.js";import{t as se}from"./BU6AbeXP.js";var k=`
 
float plantHand(float luck) { return fract(luck * 7.31) < 0.5 ? 1.0 : -1.0; }
 
vec2 plantLean(float luck) {
	float way = luck * 43.7, much = fract(luck * 17.3);
	return vec2(cos(way), sin(way)) * (0.008 + 0.1 * much * much);
}
 
float plantLit(vec3 at, vec2 size, vec3 to, float leafy) {
	vec3 p = at / size.xyx, d = to / size.xyx;
	float a = dot(d, d), b = dot(p, d), c = dot(p, p) - 1.0;
	float root = b * b - a * c;
	float deep = root <= 0.0 ? 0.0 : max((sqrt(root) - b) / a, 0.0);
	return mix(1.0, 0.35 + 0.65 * exp(-0.3 * max(deep - 0.4, 0.0)), leafy);
}
`,A=`
float plantTone(float r) { return 0.4 + 0.45 * r + 1.55 * r * r; }
 
float plantGrain(float r, float mip) {
	return clamp(0.46 + (r - 0.46) * (1.0 + 0.4 * min(mip, 3.0)), 0.0, 1.0);
}
`,ce=`
	float plantOwn = plantTexel.r * 61.0;
	plantUpward = normalize(plantUpward
		+ vec3(cos(plantOwn), 0.6 * sin(plantOwn * 1.7), sin(plantOwn)) * 0.95 * plantLeaf);
`,j=`
	vec3 plantX = dFdx(vCity), plantY = dFdy(vCity);
	vec3 plantR = cross(plantY, plantUpward), plantS = cross(plantUpward, plantX);
	float plantDet = dot(plantX, plantR);
	
	vec2 plantRise = vec2(textureLod(uLeaves, vLeaf + vec3(0.004, 0.0, 0.0), plantMip).r,
		textureLod(uLeaves, vLeaf + vec3(0.0, 0.004, 0.0), plantMip).r)
		- textureLod(uLeaves, vLeaf, plantMip).r;
	plantRise *= 6.0;
	vec2 plantSteep = clamp(vec2(dot(plantRise, dFdx(vLeaf.xy)), dot(plantRise, dFdy(vLeaf.xy))),
		-0.03, 0.03);
	plantUpward = normalize(abs(plantDet) * plantUpward
		- sign(plantDet) * (plantSteep.x * plantR + plantSteep.y * plantS) + 1e-9);
	float plantSpots = cityNoise(vec2(vLeaf.x * 9.0, vPlant.z * 6.0)) * 0.6
		+ cityNoise(vec2(vLeaf.x * 31.0, vPlant.z * 23.0)) * 0.4;
	float plantKind = vLeaf.z - plantFirstBark;
	
	if (abs(plantKind - 1.0) < 0.5)
		diffuseColor.rgb *= mix(vec3(0.7, 0.7, 0.6), vec3(1.12, 1.1, 1.04), smoothstep(0.35, 0.85, plantTexel.r));
	
	if (abs(plantKind - 2.0) < 0.5)
		diffuseColor.rgb *= mix(vec3(0.16, 0.14, 0.13), vec3(1.0),
			smoothstep(0.25, 0.6, vPlant.z * 0.42 + (plantSpots - 0.5) * 1.5));
	float plantNorth = 0.5 - 0.5 * plantUpward.z;
	float plantMoss = smoothstep(0.36, 0.66, plantSpots + 0.6 * exp(-vPlant.z * 1.0) - 0.12)
		* (0.3 + 0.7 * plantNorth) * exp(-max(vPlant.z - 0.6, 0.0) * 0.36);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.062, 0.084, 0.024) * (0.5 + plantTexel.r), 0.85 * plantMoss);
	
	plantLight *= mix(0.42, 1.0, smoothstep(0.02, 0.55, vPlant.z));
`,le=`
#undef RE_Direct
void RE_Direct_Crown(const in IncidentLight directLight, const in vec3 geometryPosition,
	const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir,
		geometryClearcoatNormal, material, reflectedLight);
	float facing = dot(geometryNormal, directLight.direction);
	float wrapped = max(facing + 0.3, 0.0) / 1.3;
	float against = pow(saturate(dot(-geometryViewDir, directLight.direction)), 3.0);
	vec3 through = material.diffuseColor * vec3(1.1, 1.18, 0.78);
	reflectedLight.directDiffuse += plantLeaf * directLight.color * RECIPROCAL_PI * (
		material.diffuseColor * (wrapped - saturate(facing)) * 0.4
		+ through * saturate(0.55 - facing) * (0.11 + 1.9 * against) * (0.15 + 0.85 * plantLight));
}
#define RE_Direct RE_Direct_Crown
`,ue=`
float plantOpen = smoothstep(0.06, 0.72, plantLight);

reflectedLight.indirectDiffuse *= mix(0.5 + 0.5 * plantOpen, 0.62 + 0.38 * plantOpen, plantLeaf)
	* mix(vec3(1.0), mix(vec3(0.98, 1.05, 0.62), vec3(1.04, 1.0, 0.88), plantOpen), plantLeaf);
reflectedLight.indirectSpecular *= plantOpen * (1.0 - 0.6 * plantLeaf);
#if NUM_DIR_LIGHTS > 0
{
	
	float plantBelow = smoothstep(-0.1, 0.6, normalize(vCity - cameraPosition).y);
	reflectedLight.indirectDiffuse += plantLeaf * material.diffuseColor * vec3(1.02, 1.14, 0.78)
		* directionalLights[0].color * (0.034 + 0.046 * plantBelow) * (0.5 + 0.5 * plantLight);
}
#endif
reflectedLight.directDiffuse *= (0.42 + 0.58 * plantOpen) * plantSunny * (1.0 - 0.2 * plantLeaf);

reflectedLight.directSpecular *= plantSunny * (1.0 + 1.2 * plantLeaf);
reflectedLight.directSpecular *= plantLight;`,de=`
float plantHeld(float light) { return 0.56 + 0.44 * smoothstep(0.06, 0.72, light); }
`,M=3.5,N={uLeaves:{value:null},uTime:b.uTime,uWind:b.uWind,uSun:b.uSun,uEye:{value:new e},uLamp:{value:new e(0,1,0)},uReach:{value:new d(1e6,1e6,1e6,1e6)},uFar:{value:null},uFarFace:{value:null},uSheet:{value:new a(1,1)},uLeafy:{value:1}},P=`
uniform vec4 uReach, uOwn;
#define plantReach min(uOwn, uReach)
`,F=`
 
vec3 plantLies(float up) { return vec3(sqrt(max(1.0 - up * up, 0.0)), up, 0.0); }
float plantDither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
 
float plantSplit(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
`,I=`
	float plantFar = distance(uEye, iPlace.xyz);
	float plantLoss = smoothstep(plantReach.x, plantReach.y, plantFar);
	#ifdef PLANT_COARSE
		plantLoss = 1.0;
	#endif
	float plantShare = mix(1.12, ${D.toFixed(2)}, plantLoss);
	float plantRank = sway.z;
	
	float plantSize = clamp((plantShare - plantRank) / 0.1 + step(plantRank, ${D.toFixed(2)}), 0.0, 1.0)
		* mix(1.0, 1.38, plantLoss);
	
	vec3 plantScale = vec3(iShape.x * plantHand(iShape.z), iShape.y, iShape.x);
	vec3 plantAt = (hub + (position - hub) * plantSize) * plantScale;
	float plantTurnS = sin(iPlace.w), plantTurnC = cos(iPlace.w);
	mat3 plantTurn = mat3(plantTurnC, 0.0, -plantTurnS, 0.0, 1.0, 0.0, plantTurnS, 0.0, plantTurnC);
	plantAt = plantTurn * plantAt;
	vec3 plantUp = normalize(plantTurn * (normal / plantScale));
	
	plantAt += plantUp * min(plantFar, 60.0) * 0.0003
		* step(${(C.length-.5).toFixed(1)}, leaf.z) * step(leaf.z, ${(C.length+M).toFixed(1)});
	float plantFoot = plantAt.y;
	vec3 plantEgg = plantAt - vec3(0.0, iTall * 0.58, 0.0);
	plantAt.xz += plantLean(iShape.z) * plantAt.y;
	{
		float speed = length(uWind);
		vec2 to = uWind / max(speed, 0.01);
		float where = iShape.z * 6.28;
		
		float gust = 0.55 + 0.3 * sin(uTime * 0.7 - dot(iPlace.xz, to) * 0.045)
			+ 0.15 * sin(uTime * 1.9 - dot(iPlace.xz, to) * 0.11 + where);
		float high = plantAt.y / 15.0;
		vec2 trunk = to * speed * speed * 0.0021 * high * high * (gust + 0.25 * sin(uTime * 1.3 + where));
		float phase = sway.x * 6.28 + where;
		float limb = sway.y * min(speed, 18.0) * 0.011 * (0.4 + gust);
		vec3 swing = vec3(to.x * sin(uTime * 1.7 + phase), 0.7 * sin(uTime * 2.3 + phase * 1.7),
			to.y * sin(uTime * 1.7 + phase + 0.9)) * limb;
		vec3 corner = position - hub;
		float flutter = sin(uTime * (4.5 + 3.0 * sway.x) + dot(hub, vec3(2.1, 1.7, 2.9)) + corner.x * 5.0)
			* min(speed, 14.0) * 0.011 * length(corner);
		plantAt += vec3(trunk.x, 0.0, trunk.y) + swing + plantUp * flutter;
	}
	plantAt += iPlace.xyz;
`,L=`
attribute vec3 hub;
attribute vec3 leaf;
attribute vec4 tint;
attribute vec4 sway;
attribute vec4 iPlace;
attribute vec4 iShape;
attribute vec3 iHue;
attribute float iTall;
uniform vec3 uEye;
${P}
uniform float uTime;
uniform vec2 uWind;
${k}
`,fe=`(leaf.z < ${(C.length-.5).toFixed(1)}
	? min(length(uWind), 18.0) * 0.011 * (sway.y * 2.0 + length(position - hub) * 6.0) : 0.0)`,R=`
	
	vec2 plantTexel = texture(uLeaves, vLeaf, -1.25).rg;
	vec2 plantStep = max(abs(dFdx(vLeaf.xy)), abs(dFdy(vLeaf.xy))) * 215.0;
	float plantMip = max(log2(max(max(plantStep.x, plantStep.y), 1e-4)), 0.0);
	float plantMask = plantTexel.g * (1.0 + plantMip * 0.17);
`,pe=`
#undef RE_Direct
void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition,
	const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir,
		geometryClearcoatNormal, material, reflectedLight);
	float facing = dot(geometryNormal, directLight.direction);
	float wrapped = max(facing + 0.45, 0.0) / 1.45;
	float against = pow(saturate(dot(-geometryViewDir, directLight.direction)), 4.0);
	vec3 through = material.diffuseColor * vec3(1.15, 1.16, 0.58);
	reflectedLight.directDiffuse += plantLeaf * directLight.color * RECIPROCAL_PI * (
		material.diffuseColor * (wrapped - saturate(facing)) * 0.7
		+ through * (0.3 + 1.5 * against) * saturate(0.8 - 0.3 * facing) * (0.35 + 0.65 * plantLight));
}
#define RE_Direct RE_Direct_Leaf
`,z=`
reflectedLight.indirectDiffuse *= 0.3 + 0.7 * plantLight;
reflectedLight.indirectSpecular *= plantLight * plantLight;
reflectedLight.directDiffuse *= 0.4 + 0.6 * plantLight;
reflectedLight.directSpecular *= plantLight;`;function B(e,t,n,r,i){ee(e,t);let a=e.onBeforeCompile;return e.onBeforeCompile=(t,n)=>{a.call(e,t,n),Object.assign(t.uniforms,N,i),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>\nuniform vec3 uLamp;\n${r.head}`).replace(`#include <beginnormal_vertex>`,`${r.place}\n vec3 objectNormal = plantUp;`).replace(`#include <begin_vertex>`,`vec3 transformed = plantAt;`).replace(`#include <worldpos_vertex>`,`#include <worldpos_vertex>
				#ifdef USE_SHADOWMAP
					worldPosition.xyz += uLamp * plantClear;
				#endif
				${r.end??``}`),t.fragmentShader=t.fragmentShader.replace(`#include <lights_physical_pars_fragment>`,`#include <lights_physical_pars_fragment>\n${r.crown?le:pe}`).replace(`#include <normal_fragment_begin>`,`#include <normal_fragment_begin>
				normal = normalize((viewMatrix * vec4(plantUpward, 0.0)).xyz);
				nonPerturbedNormal = normal;`).replace(`#include <aomap_fragment>`,r.crown?ue:z)},e.customProgramCacheKey=()=>n,e}function me(e){let t=new u({roughness:.78,side:2});return t.alphaToCoverage=!0,te(t,fe,`distance(uEye, iPlace.xyz)`),B(t,{soak:.22,film:.58,head:`
				uniform mediump sampler2DArray uLeaves;
				uniform float uLeafy;
				varying vec3 vLeaf;
				varying vec4 vTint, vPlant;
				varying vec3 vFacing;
				vec3 plantUpward = vec3(0.0, 1.0, 0.0);
				vec3 plantLying = vec3(0.0, 1.0, 0.0);
				float plantLeaf = 0.0;
				float plantLight = 1.0;
				float plantSunny = 1.0;
				${F}
				${A}
				const float plantFirstBark = ${C.length.toFixed(1)};
				#define vUpward plantLying`,rough:`roughnessFactor = mix(roughnessFactor, 0.52, plantLeaf);`,colour:`
				${R}
				plantUpward = normalize(vFacing);
				plantLeaf = vTint.a;
				plantLight = vPlant.x;
				plantSunny = vPlant.w;
				bool plantCard = vLeaf.z < ${C.length-.5} || vLeaf.z > ${C.length+M};
				
				float plantCrest = smoothstep(0.0, 0.2, -dFdy(plantTexel.g));
				bool plantNeedle = abs(vLeaf.z - ${C.indexOf(`spruce`).toFixed(1)}) < 0.5;
				plantLying = plantLies(plantLeaf < 0.4 && plantCard
					? 0.2 + 0.2 * plantUpward.y + (0.12 + 0.6 * plantCrest) * uSnow
					: min(plantUpward.y + (plantNeedle ? 0.5 * plantTexel.r : 0.12) * uSnow, 1.0));
				
				vec3 plantFlat = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
				if (plantCard)
					plantMask *= smoothstep(0.1, 0.32, abs(dot(plantFlat, normalize(vViewPosition))));
				
				
				plantMask = plantLeaf > 0.4
					? clamp((plantMask - 0.42) / max(fwidth(plantMask), 0.02) + 0.5, 0.0, 1.0)
					: clamp((plantTexel.g * (1.0 + 0.12 * plantMip) - 0.07) * 1.25, 0.0, 1.0);
				if (plantMask < 0.05 || plantSplit(gl_FragCoord.xy) < vPlant.y) discard;
				diffuseColor = vec4(vTint.rgb * vTint.rgb * plantTone(plantCard ? plantGrain(plantTexel.r, plantMip) : plantTexel.r), plantMask);
				if (plantCard) { ${ce} } else { ${j} }`},`plants-tree`,{crown:!0,head:`${L}
				uniform float uLeafy;
				varying vec3 vLeaf;
				varying vec4 vTint, vPlant;
				varying vec3 vFacing;`,place:`${I}
				vLeaf = leaf;
				vFacing = plantUp;
				vTint = vec4(tint.rgb * mix(vec3(1.0), iHue, tint.a), tint.a);
				vec2 plantSize2 = vec2(iShape.w, iTall * 0.44);
				// Near by the shadow map knows every spray; from afar the crown counts as one egg.
				float plantSunny = mix(1.0, plantLit(plantEgg, plantSize2, uLamp, uLeafy), 0.3 + 0.7 * plantLoss);
				// Wood has no light of its own in the model: inside a crown in leaf it is dark.
				// Without its leaves a crown lets the sky in down to the trunk.
				float plantOpen = tint.a > 0.4 ? sway.w
					: leaf.z < ${C.length-.5} ? mix(0.85, sway.w, uLeafy)
					: sway.w * (0.5 + 0.5 * plantLit(plantEgg, plantSize2, vec3(0.0, 1.0, 0.0), uLeafy));
				vPlant = vec4(plantOpen, smoothstep(plantReach.z, plantReach.w, plantFar), plantFoot, plantSunny);
				// The outer leaves are in the sun although the coarse shadow of the crown lies on them.
				float plantClear = mix(min(1.5, iShape.w * 0.32), iShape.w, plantLoss) * step(0.4, tint.a);`},e)}function he(e){let t=new f({side:2});return t.defines={PLANT_COARSE:1},t.onBeforeCompile=t=>{Object.assign(t.uniforms,N,e),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>\n${L}\nvarying vec3 vLeaf;`).replace(`#include <begin_vertex>`,`${I}\n vLeaf = leaf;\n vec3 transformed = plantAt;`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
uniform mediump sampler2DArray uLeaves;
varying vec3 vLeaf;`).replace(`#include <map_fragment>`,`${R}\n if (plantMask < 0.42) discard;`)},t.customProgramCacheKey=()=>`plants-tree-depth`,t}var V=256,H=e=>{let t=0;return()=>S(e,++t)};function U(e,t,n,r,i=!1){let a=[],o=(r,s,c,l,u,d)=>{let f=i?10:7,p=i?.9:1.5,m=t()<.5?1:-1,h=i?(t()-.5)*.14:0,[g,_,v]=[r,s,c];for(let r=1;r<=f;r++){v+=(t()-.5)*(i?.4:.24)-Math.sin(v)*.03+h;let[s,c]=[g+Math.sin(v)*l/f,_-Math.cos(v)*l/f],y=n*(.8+t()*.3);if(e.strokeStyle=`rgb(${y*255},${y*255},${y*255})`,e.lineWidth=Math.max(u*(1-.75*r/f),p),e.beginPath(),e.moveTo(g,_),e.lineTo(s,c),e.stroke(),[g,_]=[s,c],m=t()<.8?-m:m,i&&d>0&&r<f&&t()<.86&&o(g,_,v+m*(.45+.75*t()),l*(.66-.044*r)*(.5+.8*t()),u*.55,d-1),!i&&d>0&&r<f)for(let e of r<3?[-1,1]:[r%2?1:-1])o(g,_,v+e*(1.05-.07*r+(t()-.5)*.4),l*(.6-.05*r),u*.55,d-1);a.push({x:g,y:_,turn:v})}};return o(V/2,253,(t()-.5)*.2,V*.86,4.2*r,2),a}var W=(e,t)=>Math.min(Math.max(e,t),V-t);function G(e,t,n,r){let i=H(n),a=U(e,i,.45,.8),o=Array.from({length:r?13:19},()=>a[Math.floor(i()*a.length)]),s=a.filter(e=>o.some(t=>Math.hypot(t.x-e.x,t.y-e.y)<24)),c=Math.round(t.count*(r?.62:1)),l=t.long*(r?.72:1),u=t.compound===`pairs`?l*5.6:l*1.05;for(let n=0;n<c;n++){let r=s[Math.floor(i()*s.length)],a=r.turn+(i()<.5?-1:1)*(.2+i()*1.75),o=.12+n/c*.22+.62*i()**1.9,d=W(r.x+(i()-.5)*9,u*.8),f=W(r.y+(i()-.5)*9,u*.8);t.compound?re(e,t,d,f,a,l,o,i):oe(e,t.leaf,d,f,a,l*(.75+i()*.4),o,!0,.4+.6*i()**.6)}}function ge(e,t,n){let r=H(t),i=(t,n,r,i,a,o)=>{let s=Math.round(Math.min(o,1)*255);e.strokeStyle=`rgb(${s},${s},${s})`,e.lineWidth=a,e.beginPath(),e.moveTo(t,n),e.lineTo(t+Math.sin(r)*i,n-Math.cos(r)*i),e.stroke()},a=(e,t,a,o,s)=>{i(e,t,a,o,2.2,.3);for(let c=3;c<o;c+=2.3/n){let[n,o]=[e+Math.sin(a)*c,t-Math.cos(a)*c];for(let e of[-1,1]){let t=a+e*(.75+r()*.35);i(n,o,t,4.5+r()*3.5,1.4,s*(.55+.75*r()))}}},o=V*.9;for(let e=12;e<218.4;e+=17+r()*9){let t=1-e/o;for(let n of[-1,1]){let i=(18+84*t**.8)*(.55+r()*.6);a(V/2,252-e,n*(.72+r()*.25),i,.42+.4*r())}}a(V/2,252,0,o,.75)}function K(e,t,n){e.save(),e.translate(t%2*V,(t>>1)*V),e.beginPath(),e.rect(1,1,254,254),e.clip(),n(),e.restore()}function _e(e,t){let n=ie[t],r=C.indexOf(t)*10+1;if(t===`spruce`)for(let t of Object.values(T))K(e,t,()=>ge(e,r+t,t===T.young?.6:1));else K(e,T.grown,()=>G(e,n,r,!1)),K(e,T.young,()=>G(e,n,r+1,!0)),K(e,T.twig,()=>{U(e,H(r+2),.8,1.15,!0)}),K(e,T.bloom,()=>{if(!n.flower)return G(e,n,r+3,!1);let t=H(r+4),i=U(e,t,.3,.7);if(n.flower===`candle`){for(let n of[52,126,204])w(e,`candle`,n+t()*16-8,118+t()*60,t);return}let a={ball:34,dots:46}[n.flower];for(let r=0;r<a;r++){let r=i[Math.floor(t()*i.length)];w(e,n.flower,W(r.x,20),W(r.y,20),t)}})}function ve(e,t,n){for(let r of[e-512,e,e+512])for(let e of[t-512,t,t+512])n(r,e)}function ye(e,t){let n=H(O.indexOf(t)+77),r={furrowed:.72,patched:.7,white:.9,scaly:.7}[t],i=(e,t=1)=>`rgba(${e*255},${e*255},${e*255},${t})`;e.fillStyle=i(r),e.fillRect(0,0,512,512);let a={furrowed:520,patched:420,white:110,scaly:620}[t];for(let r=0;r<a;r++){let[a,o]=[n()*512,n()*512],[s,c,l,u]=[n(),n(),n(),n()];ve(a,o,(n,a)=>{e.beginPath(),t===`furrowed`?(e.strokeStyle=r%2?i(.24+u*.2,.7):i(.85+u*.15,.45),e.lineWidth=2+s*6,e.moveTo(n,a),e.bezierCurveTo(n+c*24-12,a+30,n+l*30-15,a+60,n+c*16-8,a+60+s*80),e.stroke()):(e.fillStyle={patched:i([.42,.6,.86,.98][r%4],.75),white:r%5?i(.16+u*.2,.75):i(.62,.4),scaly:r%2?i(.36+u*.2,.55):i(.8+u*.2,.45)}[t],t===`patched`?e.ellipse(n,a,7+s*s*30,9+c*26,l*.8,0,7):t===`white`?e.ellipse(n,a,8+s*s*74,1.6+c*4,(l-.5)*.1,0,7):e.ellipse(n,a,5+s*13,8+c*17,l*.5,0,7),e.fill())})}}function be(e,t,n,r){let{data:i}=e.getImageData(0,0,512,512);for(let e=0;e<262144;e++){let a=i[e*4+3];t[n+e*2]=a>24?i[e*4]:r,t[n+e*2+1]=a}}function xe(e){let t=q(e),n=t.next();for(;!n.done;)n=t.next();return n.value}function*q(e){let t=document.createElement(`canvas`);t.width=t.height=512;let n=t.getContext(`2d`,{willReadFrequently:!0});n.lineCap=`round`;let r=C.length,i=r+O.length,a=i+E.length,o=new Uint8Array(524288*a);for(let e=0;e<a;e++){n.clearRect(0,0,512,512);let t=C[e];t?_e(n,t):e<i?ye(n,O[e-r]):ae(n,E[e-i],512),be(n,o,e*512*512*2,E[e-i]===`flowers`?60:150),yield}let u=new y(o,512,512,a);return u.format=m,u.type=s,u.wrapS=u.wrapT=l,u.minFilter=v,u.magFilter=c,u.generateMipmaps=!0,u.anisotropy=e,u.needsUpdate=!0,u}var J=[2,36,74],Y=[80,120],[X,Z]=[Y[0]*8,Y[1]*J.length],Se=Math.PI/180,Q=e=>{let t=[e,1],n=([e,t])=>e*t*1e6+Math.max(e*X,t*Z)+(e*X>8192?1e12:0);for(let r=1;r<=e;r++){let i=[r,Math.ceil(e/r)];n(i)<n(t)&&(t=i)}return t},Ce=e=>{let[t,n]=Q(e);return t*n*X*Z*6*(4/3)},we=()=>new g({glslVersion:t,side:2,blending:0,uniforms:{uLeaves:N.uLeaves,uLeafy:N.uLeafy,uBox:{value:new a(1,1)}},vertexShader:`
			in vec3 leaf;
			in vec4 tint;
			in vec4 sway;
			out vec3 vLeaf;
			out vec4 vTint;
			out vec2 vFace;
			uniform vec2 uBox;
			uniform float uLeafy;
			${de}
			void main() {
				float side = float(gl_InstanceID % 8), row = float(gl_InstanceID / 8);
				float turn = side / 8.0 * 6.2831853;
				float high = vec3(${J.map(e=>(e*Se).toFixed(4)).join(`, `)})[int(row)];
				vec3 back = vec3(sin(turn) * cos(high), sin(high), cos(turn) * cos(high));
				vec3 right = vec3(cos(turn), 0.0, -sin(turn));
				vec3 top = cross(back, right);
				vec3 at = position - vec3(0.0, uBox.x, 0.0);
				vec2 spot = vec2(dot(at, right) / uBox.y,
					dot(at, top) / (uBox.x * cos(high) + uBox.y * sin(high)));
				vLeaf = leaf;
				vTint = vec4(tint.rgb * sqrt(plantHeld(tint.a > 0.4 ? sway.w : mix(0.85, sway.w, uLeafy))), tint.a);
				vFace = vec2(dot(normal, right), dot(normal, top));
				vec2 frame = (vec2(side, row) + spot * 0.5 + 0.5) / vec2(8.0, ${J.length}.0);
				gl_Position = vec4(frame * 2.0 - 1.0, -dot(at, back) / 60.0, 1.0);
			}`,fragmentShader:`
			precision mediump sampler2DArray;
			uniform sampler2DArray uLeaves;
			in vec3 vLeaf;
			in vec4 vTint;
			in vec2 vFace;
			layout(location = 0) out vec4 colour;
			layout(location = 1) out vec4 face;
			${F}
			${A}
			void main() {
				
				vec2 texel = texture(uLeaves, vLeaf, vTint.a > 0.4 ? -1.75 : 0.0).rg;
				
				float mask = vTint.a > 0.4 ? step(0.32, texel.g) : step(plantDither(gl_FragCoord.xy), texel.g);
				if (mask < 0.5) discard;
				colour = vec4(vTint.rgb * sqrt(plantTone(texel.r)), 1.0);
				face = vec4(vFace / max(length(vFace), 1.0) * 0.5 + 0.5, 0.0, 1.0);
			}`}),Te=()=>new g({glslVersion:t,blending:0,depthTest:!1,depthWrite:!1,uniforms:{tColour:{value:null},tFace:{value:null},uMean:{value:new p}},vertexShader:`out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,fragmentShader:`
			uniform sampler2D tColour, tFace;
			uniform vec3 uMean;
			in vec2 vUv;
			layout(location = 0) out vec4 colour;
			layout(location = 1) out vec4 face;
			void main() {
				vec2 texel = 1.0 / vec2(textureSize(tColour, 0));
				vec4 here = texture(tColour, vUv);
				
				vec4 sum = here * 6.0;
				vec3 side = texture(tFace, vUv).rga * 6.0;
				for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
					vec2 at = vUv + vec2(x, y) * texel;
					sum += texture(tColour, at);
					side += texture(tFace, at).rga;
				}
				vec3 near = sum.a > 0.01 ? sum.rgb / sum.a : uMean;
				
				near = mix(near, here.rgb / max(here.a, 0.01), smoothstep(0.3, 0.8, here.a) * 0.8);
				colour = vec4(near, here.a);
				face = vec4(side.z > 0.01 ? side.xy / side.z : vec2(0.5, 0.6), 0.0, 1.0);
			}`}),$=null,Ee=class{renderer;models;alone;target;photo=we();develop=Te();quad=new se(this.develop);raw;shapes;camera=new n;across;frame;down;uniforms;constructor(e,t,n,s=!1){if(this.renderer=e,this.models=t,this.alone=s,this.shapes=n.map(e=>{let t=new i;return t.boundingSphere=new r,[`position`,`hub`,`normal`,`leaf`,`tint`,`sway`].forEach((n,r)=>t.setAttribute(n,e[r])),t.setIndex(e[6])}),[this.across,this.down]=Q(t.length),this.frame=[X*x.painted,Z*x.painted],this.target=new h(this.frame[0]*this.across,this.frame[1]*this.down,{count:2,depthBuffer:!1,minFilter:v,magFilter:c,generateMipmaps:!0,anisotropy:2}),this.target.textures[1].format=m,this.raw=new h(X,Z,{count:2,samples:4,minFilter:x.painted<1?c:o,magFilter:x.painted<1?c:o}),this.uniforms={uFar:{value:this.target.textures[0]},uFarFace:{value:this.target.textures[1]},uSheet:{value:new a(this.across,this.down)}},!s){$=this;for(let e of[`uFar`,`uFarFace`,`uSheet`])N[e].value=this.uniforms[e].value}}take(){for(let e of this.shots());}*shots(){for(let e of this.models.keys())this.aside(()=>this.paint(e)),yield;this.raw.dispose()}aside(e){let{renderer:t}=this,n=t.getRenderTarget(),r=t.getClearColor(new p),i=t.getClearAlpha(),a=t.autoClear,o=t.shadowMap.autoUpdate;t.shadowMap.autoUpdate=!1,t.autoClear=!1,t.setClearColor(0,0),e(),t.setRenderTarget(n),t.setClearColor(r,i),t.autoClear=a,t.shadowMap.autoUpdate=o}paint(e){let{target:t,across:n,frame:r}=!this.alone&&$||this,[i,a]=r,o=this.models[e];this.shoot(o,this.shapes[e]),t.viewport.set(e%n*i,Math.floor(e/n)*a,i,a),t.scissor.copy(t.viewport),t.scissorTest=!0;for(let n of t.textures)n.mipmapsAutoUpdate=e===this.models.length-1;let s=this.develop.uniforms;s.tColour.value=this.raw.textures[0],s.tFace.value=this.raw.textures[1],s.uMean.value.setRGB(...`mean`in o?o.mean:ne(o)),this.renderer.setRenderTarget(t),this.quad.render(this.renderer)}shoot(e,t){let{raw:n,renderer:r}=this,i=new _(t,this.photo);i.frustumCulled=!1,this.photo.uniforms.uBox.value.set(e.half,e.radius),t.setDrawRange(e.near.start,e.near.count),t.instanceCount=8*J.length,r.setRenderTarget(n),r.clear(),r.render(i,this.camera)}dispose(){$===this&&($=null),this.target.dispose(),this.raw.dispose();for(let e of this.shapes)e.dispose();this.photo.dispose(),this.develop.dispose(),this.quad.dispose()}};export{q as a,B as c,me as d,k as f,xe as i,N as l,Ee as n,F as o,Ce as r,P as s,J as t,he as u};