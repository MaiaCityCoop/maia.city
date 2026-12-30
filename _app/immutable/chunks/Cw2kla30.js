import{$n as e,F as t,Fn as n,G as r,K as i,Q as a,R as o,V as s,bt as c,er as l,gt as u,h as d,j as f,kt as p,mt as m,pt as h,q as g,s as _}from"./BEgaXznR.js";import{i as v}from"./B-BLEP_z.js";import{c as y,d as ee,f as b,l as x,o as S,s as te,t as C,u as ne}from"./Czy4VMs6.js";import{d as w,f as re,s as ie}from"./Bqij6hH1.js";import{a as ae,r as oe,t as se}from"./yuvkkbru.js";var T=class{side;from;order;minX=1/0;minZ=1/0;cols;rows;constructor(e,t){this.side=t;let[n,r]=[-1/0,-1/0];for(let t of e)this.minX=Math.min(this.minX,t.x),this.minZ=Math.min(this.minZ,t.z),n=Math.max(n,t.x),r=Math.max(r,t.z);this.cols=Math.floor((n-this.minX)/this.side)+1,this.rows=Math.floor((r-this.minZ)/this.side)+1;let i=e.map(e=>this.cellOf(e.x,e.z));this.from=new Uint32Array(this.cols*this.rows+1);for(let e of i)this.from[e+1]++;for(let e=1;e<this.from.length;e++)this.from[e]+=this.from[e-1];let a=this.from.slice();this.order=new Uint32Array(e.length),i.forEach((e,t)=>this.order[a[e]++]=t)}cellOf=(e,t)=>Math.floor((t-this.minZ)/this.side)*this.cols+Math.floor((e-this.minX)/this.side);around(e,t,n,r){let i=Math.max(Math.floor((e-n-this.minX)/this.side),0),a=Math.min(Math.floor((e+n-this.minX)/this.side),this.cols-1),o=Math.max(Math.floor((t-n-this.minZ)/this.side),0),s=Math.min(Math.floor((t+n-this.minZ)/this.side),this.rows-1),c=0;if(i>a)return c;for(let e=o;e<=s;e++){let t=this.from[e*this.cols+a+1];for(let n=this.from[e*this.cols+i];n<t&&c<r.length;n++)r[c++]=this.order[n]}return c}},E={spring:[0xd8322b,0xf2c230,0xf3eee2,0xe77fa6,8077199,0xee7a2a],summer:[0xc9262e,0xf1ece4,0xf09a1e,5917352,0xe0709c,0xf3cf3f],autumn:[0xa8431f,0xe0a92a,8134451,0xe9e2d3,0xd06a24,9195405],winter:[4938298,5595455,4938298,5857343,4938298,5595455]},D=6e3,O=8,k={uPetals:{value:E.summer.map(e=>new d(e))},uBloom:{value:1},uTuftReach:{value:34}},A=`
	uniform mediump sampler2DArray uLeaves;
	uniform vec3 uPetals[6];
	uniform float uBloom;
	varying vec3 vLeaf;
	varying vec4 vBed;
	varying vec3 vFacing;
	vec3 plantUpward = vec3(0.0, 1.0, 0.0);
	vec3 plantLying = vec3(0.0, 1.0, 0.0);
	float plantLeaf = 0.0;
	float plantLight = 1.0;
	${S}
	#define vUpward plantLying
	
	
	vec3 petalOf(float patchOf) { return uPetals[int(mod(floor(patchOf + 0.5), 6.0))]; }
`,j=`
	plantUpward = normalize(vFacing);
	plantLight = vBed.y;
	plantLying = plantLies(plantUpward.y);
	float bedAway = distance(cameraPosition, vCity);
	vec3 bedGreen = vec3(0.054, 0.08, 0.025);
	#ifdef BED_TUFT
		vec2 bedTexel = texture(uLeaves, vLeaf, -0.8).rg;
		float bedMask = clamp((bedTexel.g - 0.42) / max(fwidth(bedTexel.g), 0.02) + 0.5, 0.0, 1.0);
		if (bedMask < 0.05) discard;
		if (vBed.z < 0.5) {
			
			vec3 bedFlat = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
			bedMask *= smoothstep(0.2, 0.5, abs(dot(bedFlat, normalize(vViewPosition))));
			if (bedMask < 0.05) discard;
		}
		plantLeaf = vBed.z > 0.5 ? 1.0 : 0.3;
		
		float bedPetal = vBed.z > 0.5 ? smoothstep(0.46, 0.56, bedTexel.r) : 0.0;
		vec3 bedLeaves = vBed.z > 0.5 ? bedGreen * (0.5 + 2.6 * min(bedTexel.r, 0.7))
			: vec3(0.058, 0.082, 0.023) * (0.25 + 1.9 * bedTexel.r);
		diffuseColor = vec4(mix(bedLeaves, petalOf(vBed.x) * (0.55 + 0.6 * bedTexel.r), bedPetal), bedMask);
	#else
		if (vBed.z < 0.5) {
			vec2 bedTexel = texture(uLeaves, vLeaf).rg;
			plantLeaf = 0.5;
			
			float bedOwn = bedTexel.r * 61.0;
			plantUpward = normalize(plantUpward + 0.7 * vec3(cos(bedOwn), 0.6 * sin(bedOwn * 1.7), sin(bedOwn)));
			
			float bedThick = cityNoise(vec2(vCity.x + vCity.z, vCity.y * 1.6) * 1.3);
			diffuseColor.rgb = mix(bedGreen, bedGreen * vec3(1.35, 1.2, 0.9), smoothstep(0.5, 0.9, bedThick))
				* (0.1 + 0.5 * bedTexel.r + 2.1 * bedTexel.r * bedTexel.r) * (0.65 + 0.7 * bedThick);
		} else {
			float bedBase = vBed.x + (vBed.z > 1.5 ? 0.0 : floor(vCity.x / 4.0) + floor(vCity.z / 3.0));
			float bedFine = cityNoise(vCity.xz * 9.0) * 0.6 + cityNoise(vCity.xz * 23.0) * 0.4;
			
			float bedFar = smoothstep(10.0, ${34 .toFixed(1)}, bedAway);
			vec3 bedLow = mix(vec3(0.075, 0.055, 0.038), bedGreen * 1.3, smoothstep(0.3, 0.55, bedFine));
			vec3 bedOne = petalOf(bedBase + floor(cityHash(floor(vCity.xz / 0.4)) * 3.0));
			vec3 bedAll = (petalOf(bedBase) + petalOf(bedBase + 1.0) + petalOf(bedBase + 2.0)) / 3.0;
			
			float bedSeen = mix(0.75, 0.42, clamp((cameraPosition.y - vCity.y) / bedAway * 2.0, 0.0, 1.0));
			float bedBlur = smoothstep(30.0, 80.0, bedAway);
			vec3 bedHigh = mix(bedGreen * 1.5, mix(bedOne, bedAll, bedBlur),
				mix(smoothstep(0.42, 0.62, bedFine), bedSeen, bedBlur));
			diffuseColor.rgb = mix(bedLow, bedHigh, bedFar);
		}
	#endif
`,M=`varying vec3 vLeaf;
varying vec4 vBed;
varying vec3 vFacing;`;function N(e){k.uBloom.value=re[e],E[e].forEach((e,t)=>k.uPetals.value[t].set(e))}function P(){let e=new c({roughness:.85});return y(e,{soak:.25,film:.45,head:A,colour:j},`plants-bed`,{head:`attribute vec3 leaf;\nuniform vec3 uEye;\n${M}`,place:`
			vec3 plantAt = position;
			
			
			if (leaf.z < 0.0) plantAt.y += min(distance(uEye, position) * 0.0006, 0.6);
			vec3 plantUp = normalize(normal);
			float plantClear = 0.0;
			vLeaf = leaf;
			vFacing = plantUp;
			
			vBed = leaf.z < 0.0 ? vec4(leaf.x, 0.9, leaf.y, 0.0)
				: vec4(0.0, mix(0.45, 1.0, max(step(0.5, normal.y), smoothstep(0.0, 0.7, leaf.y))), 0.0, 0.0);`})}function F(){let e=new c({roughness:.8,side:2});return e.alphaToCoverage=!0,e.defines={...e.defines,BED_TUFT:1},y(e,{soak:.2,film:.45,head:A,colour:j},`plants-tuft`,{head:`${M}
			attribute vec4 iPlace;
			attribute vec4 iTuft;
			uniform vec3 uEye;
			uniform float uTime, uBloom, uTuftReach;
			uniform vec2 uWind;`,place:`
			
			bool bedTwig = iPlace.w < 0.0;
			float bedSize = abs(iPlace.w)
				* (1.0 - smoothstep(uTuftReach * 0.7, uTuftReach, distance(uEye, iPlace.xyz)));
			float bedTurn = iTuft.w * 6.28 + position.z * 1.5708;
			vec3 bedUp = bedTwig
				? normalize(vec3(iTuft.x, 0.75, iTuft.y) + 0.5 * vec3(sin(bedTurn), 0.0, cos(bedTurn)))
				: vec3(0.0, 1.0, 0.0);
			vec3 bedSide = normalize(cross(bedUp, vec3(sin(bedTurn), 0.12, cos(bedTurn))));
			vec3 plantAt = iPlace.xyz + (bedSide * position.x + bedUp * position.y) * bedSize;
			float bedWind = length(uWind);
			plantAt.xz += uWind / max(bedWind, 0.01) * min(bedWind, 16.0) * 0.004 * position.y
				* (1.0 + sin(uTime * 3.1 + iPlace.x * 1.7 + iPlace.z * 1.3 + iTuft.w * 3.0));
			vec3 plantUp = normalize(vec3(iTuft.x, bedTwig ? 0.45 : 1.1, iTuft.y) + bedSide * position.x * 0.8);
			float plantClear = 0.1;
			vFacing = plantUp;
			vec2 bedCell = bedTwig ? vec2(0.0) : vec2(mod(uBloom, 2.0), floor(uBloom / 2.0));
			vec2 bedSpot = vec2(position.x + 0.5, 1.0 - position.y);
			vLeaf = vec3((bedCell + bedSpot) * 0.5,
				bedTwig ? ${ie(`bush`).toFixed(1)} : ${w(`flowers`).toFixed(1)});
			vBed = vec4(iTuft.z, 0.55 + 0.45 * position.y, bedTwig ? 0.0 : 1.0, 0.0);`})}var ce=class{group=new s;bodies;tufts;buffer=new g(new Float32Array(D*O),O);cells;words;hits=new Uint32Array(D);constructor(e,t){this.group.name=`beds`;let n=ae(e),r=P();this.bodies=[!0,!1].map(e=>{let i=new m(se(n,e,t),r);return i.castShadow=e,i.receiveShadow=!0,i});let i=oe(n,t);this.cells=new T(i,12),this.words=new Float32Array(i.length*O),i.forEach((e,t)=>this.words.set(le(e),t*O)),this.buffer.setUsage(f),this.tufts=new m(I(this.buffer),F()),this.tufts.frustumCulled=!1,this.tufts.receiveShadow=!0,this.group.add(...this.bodies,this.tufts)}season(e){N(e)}update({camera:e,above:t}){let n=this.tufts.geometry,{x:r,z:i}=e.position,a=t>34?0:this.cells.around(r,i,34,this.hits),o=this.buffer.array,s=0;for(let e=0;e<a;e++){let t=this.hits[e]*O;if(!(Math.hypot(this.words[t]-r,this.words[t+2]-i)>34)){for(let e=0;e<O;e++)o[s*O+e]=this.words[t+e];s++}}n.instanceCount=s,this.tufts.visible=s>0,s&&(this.buffer.clearUpdateRanges(),this.buffer.addUpdateRange(0,s*O),this.buffer.needsUpdate=!0)}dispose(){for(let e of[...this.bodies,this.tufts])e.geometry.dispose(),e.material.dispose()}},le=e=>[e.x,e.y,e.z,e.kind?e.size:-e.size,e.lean[0],e.lean[1],e.patch,v(e.x,e.z)];function I(e){let n=new i,r=[0,1].flatMap(e=>[-.5,0,e,.5,0,e,.5,1,e,-.5,1,e]);return n.setAttribute(`position`,new t(r,3)),n.setAttribute(`normal`,new t(r,3)),n.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]),n.setAttribute(`iPlace`,new a(e,4,0)),n.setAttribute(`iTuft`,new a(e,4,4)),n.instanceCount=0,n}Object.assign(x,k);var L=Math.PI/180,R={key:``,open:``,end:``,head:`attribute vec4 iPlace, iBox;
attribute vec3 iHue;`},z=`
	float plantFar = distance(uEye, iPlace.xyz);
	#ifdef PLANT_SUN
		
		vec3 plantBack = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
		
		float plantFade = step(plantReach.y, plantFar);
	#else
		vec3 plantBack = normalize(uEye - iPlace.xyz - vec3(0.0, iBox.x, 0.0));
		float plantFade = smoothstep(plantReach.z, plantReach.w, plantFar);
	#endif
	plantBack.y = min(plantBack.y, 0.995);
	plantBack = normalize(plantBack);
	vec3 plantRight = normalize(cross(vec3(0.0, 1.0, 0.0), plantBack));
	vec3 plantTop = cross(plantBack, plantRight);
	float plantHigh = asin(clamp(plantBack.y, 0.0, 1.0));
	float plantTall = iBox.x * cos(plantHigh) + iBox.y * sin(plantHigh);
	vec3 plantAt = iPlace.xyz + vec3(0.0, iBox.x, 0.0)
		+ plantRight * position.x * iBox.y + plantTop * position.y * plantTall;
	{
		float speed = length(uWind);
		vec2 to = uWind / max(speed, 0.01);
		float gust = 0.55 + 0.3 * sin(uTime * 0.7 - dot(iPlace.xz, to) * 0.045);
		float high = max(plantAt.y - iPlace.y, 0.0) / 15.0;
		plantAt.xz += to * speed * speed * 0.0021 * high * high * gust;
	}
	plantAt.xz += plantLean(iBox.w) * (plantAt.y - iPlace.y);
	
	if (plantFade <= 0.0) plantAt = iPlace.xyz;
	float plantRow = plantHigh < ${(C[1]*L).toFixed(4)}
		? clamp((plantHigh - ${(C[0]*L).toFixed(4)}) / ${((C[1]-C[0])*L).toFixed(4)}, 0.0, 1.0)
		: 1.0 + clamp((plantHigh - ${(C[1]*L).toFixed(4)}) / ${((C[2]-C[1])*L).toFixed(4)}, 0.0, 1.0);
	float plantOther = plantHand(iBox.w);
	float plantSide = fract((atan(plantBack.x, plantBack.z) - iPlace.w) * plantOther / 6.2831853) * 8.0;
	vec2 plantCell = vec2(floor(plantSide), min(floor(plantRow), ${C.length-2}.0));
	
	vMix = smoothstep(0.25, 0.75, vec2(plantSide, plantRow) - plantCell);
	vec2 plantHome = vec2(mod(iBox.z, uSheet.x), floor(iBox.z / uSheet.x));
	vec2 plantGrid = vec2(8.0, ${C.length}.0);
	vec2 plantSpot = position.xy * vec2(plantOther, 1.0) * 0.5 + 0.5;
	vec2 plantNext = vec2(mod(plantCell.x + 1.0, 8.0), plantCell.y + 1.0);
	vNear = vec4((plantHome + (plantCell + plantSpot) / plantGrid) / uSheet,
		(plantHome + (plantNext + plantSpot) / plantGrid) / uSheet);
`,B=`
uniform vec3 uEye;
${te}
uniform float uTime;
uniform vec2 uWind, uSheet;
varying vec4 vNear;
varying vec2 vMix;
${b}
`,V=`
uniform sampler2D uFar, uFarFace;
varying vec4 vNear;
varying vec2 vMix;
vec4 plantMixed(sampler2D sheet) {
	return mix(
		mix(texture2D(sheet, vNear.xy), texture2D(sheet, vNear.zy), vMix.x),
		mix(texture2D(sheet, vNear.xw), texture2D(sheet, vNear.zw), vMix.x), vMix.y);
}
`,H=`
	vec4 plantTexel = plantMixed(uFar);
	vec2 plantStep = fwidth(vNear.xy) * vec2(textureSize(uFar, 0));
	float plantMip = max(log2(max(max(plantStep.x, plantStep.y), 1e-4)), 0.0);
	float plantMask = plantTexel.a * (1.0 + plantMip * 0.16);
`;function U(e,t=R){let n=new c({roughness:.85,side:2});return n.alphaToCoverage=!0,y(n,{soak:.22,film:.62,head:`
				${V}
				uniform float uLeafy;
				uniform mediump sampler2DArray uLeaves;
				uniform vec3 uLamp;
				varying vec2 vSpot, vEgg;
				varying vec3 vRight, vBack, vMiddle;
				varying float vFade, vOther;
				varying vec3 vHue;
				${b}
				float plantSunny = 1.0;
				vec3 plantUpward = vec3(0.0, 1.0, 0.0);
				vec3 plantLying = vec3(0.0, 1.0, 0.0);
				float plantLeaf = 0.0;
				float plantLight = 1.0;
				${S}
				
				#define vUpward plantLying`,colour:`
				${H}
				
				
				float plantPrint = (texture(uLeaves, vec3(vSpot / 1.4, ${w(`hedge`).toFixed(1)}), -0.9).r - 0.5) * uLeafy;
				plantMask += plantPrint * 0.7 * smoothstep(0.02, 0.2, plantTexel.a);
				
				plantMask = mix(min(plantTexel.a * 1.2, 1.0),
					clamp((plantMask - 0.4) / max(fwidth(plantMask), 0.05) + 0.5, 0.0, 1.0), smoothstep(0.2, 0.5, uLeafy));
				if (plantMask < 0.05 || plantSplit(gl_FragCoord.xy) >= vFade) discard;
				vec2 plantFace = (plantMixed(uFarFace).rg * 2.0 - 1.0) * vec2(vOther, 1.0);
				vec3 plantOut = vec3(plantFace, sqrt(max(1.0 - dot(plantFace, plantFace), 0.02)));
				plantUpward = normalize(vRight * plantOut.x + cross(vBack, vRight) * plantOut.y + vBack * plantOut.z);
				
				float plantPale = min(plantTexel.r, plantTexel.b) / max(max(plantTexel.r, plantTexel.g), 1e-3)
					+ 0.25 * step(plantTexel.g, plantTexel.r);
				plantLeaf = uLeafy * (1.0 - smoothstep(0.86, 0.98, plantPale));
				
				plantLight = 0.62;
				plantSunny = 0.52 + 0.38 * plantLit(vMiddle + vBack * plantOut.z * vEgg.x * 0.8, vEgg, uLamp, uLeafy);
				plantLying = plantLies(mix(plantUpward.y * (0.3 + 0.25 * uSnow) + 0.3 * uSnow, plantUpward.y, uLeafy));
				diffuseColor = vec4(plantTexel.rgb * plantTexel.rgb * vHue * vHue * (0.97 + 2.0 * plantPrint), plantMask);`},`plants-far${t.key}`,{crown:!0,head:`${B}
				${t.head}
				varying vec3 vRight, vBack, vHue, vMiddle;
				varying vec2 vSpot, vEgg;
				varying float vFade, vOther;`,place:`${t.open}
				${z}
				vec3 plantUp = plantBack;
				vRight = plantRight;
				vBack = plantBack;
				vFade = plantFade;
				vHue = iHue;
				vOther = plantOther;
				vEgg = vec2(iBox.y, iBox.x * 0.88);
				vMiddle = plantRight * position.x * iBox.y + plantTop * position.y * plantTall
					- vec3(0.0, iBox.x * 0.16, 0.0);
				vSpot = position.xy * vec2(iBox.y, plantTall) + iPlace.xz;
				float plantClear = iBox.y;
				${t.end}`},{...e,...t.uniforms})}function W(e,t=R){let n=new u({side:2});return n.defines={PLANT_SUN:1},n.onBeforeCompile=n=>{Object.assign(n.uniforms,x,e,t.uniforms),n.vertexShader=n.vertexShader.replace(`#include <common>`,`#include <common>\n${B}\n${t.head}`).replace(`#include <begin_vertex>`,`${t.open}\n${z}\n${t.end}\n vec3 transformed = plantAt;`),n.fragmentShader=n.fragmentShader.replace(`#include <common>`,`#include <common>\n${V}`).replace(`#include <map_fragment>`,`${H}\n if (plantMask < 0.42) discard;`)},n.customProgramCacheKey=()=>`plants-far-depth${t.key}`,n}var ue={low:{near:8,far:60},medium:{near:16,far:110},high:{near:26,far:170}},de=46,G=150,fe=200;function K(t,r,o,s){let c=new i,l=[`position`,`hub`,`normal`,`leaf`,`tint`,`sway`];l.forEach((e,t)=>c.setAttribute(e,r[t])),c.setIndex(r[l.length]);let u=new g(new Float32Array(2400),12);u.setUsage(f),c.setAttribute(`iPlace`,new a(u,4,0)),c.setAttribute(`iShape`,new a(u,4,4)),c.setAttribute(`iHue`,new a(u,3,8)),c.setAttribute(`iTall`,new a(u,1,11)),c.boundingSphere=new n(new e(0,t.half,0),t.half+t.radius);let d=o?t.near:t.far;c.setDrawRange(d.start,d.count),c.instanceCount=0;let p=new m(c,s);return p.name=o?`near`:`far`,p.frustumCulled=!1,p.matrixAutoUpdate=!1,p.receiveShadow=!0,p.castShadow=o,{mesh:p,buffer:u,seen:0,all:0}}var q=class{wood;group=new s;reach=new l(20,45,110,130);own={uOwn:{value:this.reach}};near;far;material=ee(this.own);depth=ne(this.own);hits=new Uint32Array(12e3);range=new Float32Array(12e3);counts=new Float32Array(152);frustum=new o;view=new h;ball=new n(new e,1);foot=new e;word=new Float32Array(12);constructor(e,t,n){this.wood=e,this.group.name=`stand`,this.near=t.map((e,t)=>K(e,n[t],!0,this.material)),this.far=t.map((e,t)=>K(e,n[t],!1,this.material)),this.near.forEach((e,n)=>this.shade(e,t[n])),this.group.add(...this.near.map(e=>e.mesh),...this.far.map(e=>e.mesh))}shade(e,t){let{mesh:n}=e,r=n.geometry;n.customDepthMaterial=this.depth,n.onBeforeShadow=()=>{r.setDrawRange(t.far.start,t.far.count),r.instanceCount=e.all},n.onAfterShadow=()=>{r.setDrawRange(t.near.start,t.near.count),r.instanceCount=e.seen}}update(e){let{camera:t}=e,{wood:n,foot:r}=this,i=t.position;x.uEye.value.copy(i),t.updateMatrixWorld(),this.view.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this.frustum.setFromProjectionMatrix(this.view);let a=Math.max(Math.tan(t.fov*Math.PI/360)/Math.tan(Math.PI/6),.25),o=n.around(i.x,i.z,G/a,this.hits);this.counts.fill(0);for(let e=0;e<o;e++){n.foot(this.hits[e],r);let t=Math.hypot(r.x-i.x,r.y-i.y,r.z-i.z)*a;if(this.range[e]=t,t>=G)continue;let o=Math.floor(t);this.counts[o]+=1-(t-o),this.counts[o+1]+=t-o}let s=ue[e.quality],c=Math.min(this.radiusFor(s.near),de),l=Math.max(this.radiusFor(s.far),c*1.35);this.reach.set(c*.45,c,l*.9,l).divideScalar(a);for(let e of this.near)e.all=e.seen=0;for(let e of this.far)e.all=e.seen=0;for(let e=0;e<o;e++)this.range[e]<l&&this.place(e,c,!0);for(let e=0;e<o;e++)this.range[e]<c&&this.place(e,c,!1);for(let e of this.near)J(e);for(let e of this.far)J(e)}radiusFor(e){let t=0;for(let n=0;n<G;n++){let r=t+this.counts[n];if(r>e)return n+(e-t)/this.counts[n];t=r}return G}place(e,t,n){let r=this.hits[e],{word:i}=this;this.wood.write(r,i,0);let[a,o]=[i[7],i[11]];if(this.ball.center.set(i[0],i[1]+o/2,i[2]),this.ball.radius=Math.max(o,a*2)*.6,this.frustum.intersectsSphere(this.ball)!==n)return;let s=(this.range[e]<t?this.near:this.far)[this.wood.model(r)];s.all>=fe||(s.buffer.array.set(i,s.all*12),s.all++,n&&(s.seen=s.all))}dispose(){for(let{mesh:e}of[...this.near,...this.far])e.geometry.dispose();this.material.dispose(),this.depth.dispose()}};function J({mesh:e,buffer:t,seen:n,all:r}){e.geometry.instanceCount=n,e.visible=r>0,r&&(t.clearUpdateRanges(),t.addUpdateRange(0,r*12),t.needsUpdate=!0)}var pe=40;function me({arrays:e,index:t}){return[new _(e.position,3),new _(e.hub,3),new _(e.normal,4,!0),new _(e.leaf,3).setUsage(f),new _(e.tint,4,!0).setUsage(f),new _(e.sway,4,!0),new _(t,1)]}var Y=e=>e===`autumn`?.2:.07;function X(e,t,n,r,i){let[a,o,s]=[v(e.x,1),v(e.z,2),v(e.x,e.z)],c=.93+s*.14;r[i]=e.x,r[i+1]=e.y,r[i+2]=e.z,r[i+3]=e.turn,r[i+4]=e.wide/2/t.radius,r[i+5]=e.tall/2/t.half,r[i+6]=a,r[i+7]=e.wide/2,r[i+8]=c*(1+(a-.5)*n*2),r[i+9]=c*(1+(o-.5)*n),r[i+10]=c*(1-a*n),r[i+11]=e.tall}var he=class{trees;models;group;reach;cells;living;cards;hues=[];words;constructor(e,t,n,r=!0){this.trees=e,this.models=t,this.living=new q(this,t,n),{group:this.group,reach:this.reach}=this.living,this.words=new Float32Array(e.length*12),this.cells=new T(e,pe),this.season(`summer`),this.cards=r?ge(e,this.words,this.hues,this.living.own):[];for(let e of this.cards)this.group.add(e)}around=(e,t,n,r)=>this.cells.around(e,t,n,r);model=e=>this.trees[e].model;foot(e,t){t.fromArray(this.words,e*12)}write(e,t,n){for(let r=0;r<12;r++)t[n+r]=this.words[e*12+r]}season(e){let t=Y(e);this.trees.forEach((e,n)=>X(e,this.models[e.model],t,this.words,n*12));for(let{list:e,hue:t}of this.hues)e.forEach((e,n)=>t.set(this.words.subarray(e*12+8,e*12+11),n*3)),t.needsUpdate=!0}update(e){this.living.update(e)}dispose(){this.living.dispose(),Z(this.cards)}};function Z(e){for(let{geometry:t}of e)t.dispose();let[t]=e;(t?.material)?.dispose(),t?.customDepthMaterial?.dispose()}var Q=1408;function ge(t,a,o,s){let c=new Map;t.forEach((e,t)=>{let n=`${Math.floor(e.x/Q)},${Math.floor(e.z/Q)}`,r=c.get(n);r?r.push(t):c.set(n,[t])});let l=U(s),u=W(s),d=new p(2,2);return[...c.values()].map(s=>{let c=new i;c.setIndex(d.index);for(let e of[`position`,`normal`])c.setAttribute(e,d.getAttribute(e));let[f,p,h]=[4,4,3].map(e=>new Float32Array(s.length*e)),g=new n,_=[];s.forEach((n,r)=>{let i=t[n];f.set(a.subarray(n*12,n*12+4),r*4),p.set([i.tall/2,i.wide/2,i.model,a[n*12+6]],r*4),h.set(a.subarray(n*12+8,n*12+11),r*3),_.push(new e(i.x,i.y+i.tall/2,i.z))}),c.setAttribute(`iPlace`,new r(f,4)),c.setAttribute(`iBox`,new r(p,4));let v=new r(h,3);c.setAttribute(`iHue`,v),o.push({list:s,hue:v}),c.instanceCount=s.length,g.setFromPoints(_),g.radius+=20,c.boundingSphere=g;let y=new m(c,l);return y.name=`cards`,y.matrixAutoUpdate=!1,y.castShadow=y.receiveShadow=!0,y.customDepthMaterial=u,y.onBeforeShadow=$,y})}var $=(e,t,n,r)=>{x.uLamp.value.setFromMatrixColumn(r.matrixWorld,2).normalize()};export{$ as a,W as c,N as d,P as f,T as h,Z as i,U as l,F as m,me as n,X as o,I as p,Y as r,q as s,he as t,ce as u};