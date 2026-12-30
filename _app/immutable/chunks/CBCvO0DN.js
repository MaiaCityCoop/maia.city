import{t as e}from"./CmXZ7rlb.js";import{$n as t,A as n,At as r,C as i,D as a,E as o,Fn as s,G as c,Gn as l,H as u,I as d,J as f,Jn as p,K as m,On as h,Qn as g,Rt as _,St as v,T as y,Tt as b,U as ee,V as te,Wn as x,Zn as ne,at as S,bn as C,c as re,er as ie,ft as ae,gt as oe,h as se,hn as ce,ir as w,k as le,kn as T,mt as ue,ot as de,pt as fe,s as pe,sn as me,tr as he,vn as ge,zn as _e}from"./BEgaXznR.js";import{t as ve}from"./QDO6eBvU.js";import{n as E}from"./D_lzQuKz.js";import{n as D,t as ye}from"./ChfsTlsx.js";import{c as be,r as xe}from"./CiY4sv7S.js";import{n as O,r as k,t as A}from"./DIAsGSzT.js";import{c as Se,f as Ce,l as we,u as Te}from"./_volC2w7.js";import{a as Ee,n as j,r as M}from"./DF6cQgUo.js";import{n as De,o as Oe,r as ke,t as Ae}from"./CKOwggFo.js";import{a as je,c as N,d as Me,i as Ne,l as Pe,n as Fe,o as P,r as Ie,s as F,t as Le,u as I}from"./CFxOkBke.js";import{t as L}from"./BU6AbeXP.js";import{n as Re,t as ze}from"./BBuVSJg4.js";import{a as Be,c as Ve,i as He,l as Ue,n as R,o as We,r as Ge,s as Ke,t as qe}from"./Dv1m7chq.js";import{a as Je,i as Ye,n as z,o as B,r as Xe,t as Ze}from"./DK5JDtBT.js";var Qe=e=>Array.isArray(e)?e:[e],$e={0:1,1:0,2:2};function et(e){let t=[];return e.traverse(e=>{let{isMesh:n,isPoints:r,isLine:i,isSprite:a}=e;(n||r||i||a)&&e.material&&t.push(e)}),t}var tt=700,nt=new s;function rt(e,t,n){if(!e.frustumCulled)return!0;let r=e;return r.boundingSphere===null&&r.computeBoundingSphere?.(),!r.boundingSphere&&!e.geometry.boundingSphere&&e.geometry.computeBoundingSphere(),nt.copy(r.boundingSphere??e.geometry.boundingSphere).applyMatrix4(e.matrixWorld),!(nt.distanceToPoint(t.position)>n)}function it(e){let{attributes:t,morphAttributes:n}=e.geometry,r=[`position`,`normal`,`tangent`,`color`,`uv`].map(e=>t[e]?.itemSize??0),{isInstancedMesh:i,isBatchedMesh:a,isSkinnedMesh:o,isPoints:s,instanceColor:c,morphTexture:l}=e,u=[i,a,o,s,c];return[...r,...u,l,...Object.keys(n)].map(e=>e===!0||e&&typeof e==`object`?1:e||0).join()}function at(e,t){let n=new Set,r=[];for(let i of e)for(let e of Qe(i.material)){let a=t(i,e),o=`${a.uuid} ${it(i)}`;n.has(o)||(n.add(o),r.push(Object.create(i,{material:{value:a},children:{value:[]}})))}return r}function ot(e){let t=new b;return t.traverse=t=>e.forEach(t),t.traverseVisible=()=>{},t}var st=class{renderer;scene;camera;dark;aside=new w(4,4,{type:u});shades=new Map;slimmed=new WeakMap;constructor(e,t,n,r){this.renderer=e,this.scene=t,this.camera=n,this.dark=r}async compile(e){let t=et(e),n=at(t,(e,t)=>t),r=at(t.filter(e=>e.castShadow&&e.isMesh),(e,t)=>this.shade(e,t));await this.aim(()=>[this.renderer.compileAsync(ot(n),this.camera,this.scene),this.renderer.compileAsync(ot(r),this.camera,this.dark)])}async steps(e,t){let n=e.map(e=>Object.create(t,{material:{value:e},children:{value:[]}}));await this.aim(()=>[this.renderer.compileAsync(ot(n),this.camera)])}*send(e,t=tt){let n=new Set,r=e=>!n.has(e)&&!!n.add(e);yield*this.slim(e);for(let n of et(e)){if(!rt(n,this.camera,t))continue;let e=Qe(n.material).filter(r);for(let t of e.flatMap(e=>this.texturesOf(e)))r(t)&&(this.renderer.initTexture(t),yield);(r(n.geometry)||n.isInstancedMesh||e.length)&&(this.show(n),yield)}for(let e of this.shades.values())this.known(e).currentProgram?.getUniforms(),yield}*slim(e){let t=new Set(et(e).flatMap(e=>Qe(e.material))),n=new Set([...t].flatMap(e=>this.texturesOf(e))),r=this.slimmed.get(e)??new WeakSet;this.slimmed.set(e,r);for(let e of n){if(r.has(e))continue;r.add(e);let t=e.image;yield*be(e,D.side);let{__webglInit:n}=this.renderer.properties.get(e);e.image!==t&&(n&&e.dispose(),e.isCanvasTexture||xe(e))}}async aim(e){let{renderer:t,aside:n}=this,r=t.getRenderTarget();t.setRenderTarget(n);let i=e();t.setRenderTarget(r),await Promise.all(i)}shade(e,t){let{map:n=null,alphaMap:r=null}=t,i=t.shadowSide??$e[t.side],a=`${i} ${t.alphaTest>0&&(n||r)?t.uuid:``}`,o=e.customDepthMaterial;return o||this.shades.set(a,o=this.shades.get(a)??new oe),Object.assign(o,{side:i,map:n,alphaMap:r,alphaTest:t.alphaTest})}known(e){return this.renderer.properties.get(e)}texturesOf(e){let t=Object.values(this.known(e).uniforms??{}).map(({value:e})=>e);return[...Object.values(e),...t.flat()].filter(e=>e instanceof _e&&e.version>0&&!e.isRenderTargetTexture)}show(e){let{renderer:t,scene:n,camera:r}=this,{visible:i,frustumCulled:a,geometry:o}=e,{start:s,count:c}=o.drawRange,{children:l,matrixWorldAutoUpdate:u}=n,d=t.getRenderTarget(),f=l.filter(e=>e.isLight);e.visible=!0,e.frustumCulled=!1,o.setDrawRange(s,Math.min(c,3)),n.children=[...f,e],n.matrixWorldAutoUpdate=!1;try{t.setRenderTarget(this.aside),t.render(n,r)}finally{t.setRenderTarget(d),n.matrixWorldAutoUpdate=u,n.children=l,o.setDrawRange(s,c),e.frustumCulled=a,e.visible=i}}dispose(){this.aside.dispose();for(let e of this.shades.values())e.dispose()}},ct=40,lt=3,ut=32768,dt=2,ft=e=>Array.isArray(e)?e:[e],pt=e=>`data`in e?e.data:e;function mt(e){let{isRenderTargetTexture:t}=e;if(t||!(e.version>0))return!1;let{image:n}=e,r=e=>{let{data:t,width:n=0}=e??{};return n>0&&t!==null};return e.isCompressedTexture?!1:Array.isArray(n)?n.length>0&&n.every(r):r(n)}function ht(e){let t=e.updateRanges,{onUpdate:n}=e;e.updateRanges=Object.assign([],{push:()=>0}),e.onUpdate=r=>{t.length=0,e.updateRanges=t,e.onUpdate=n,n?.(r)}}var gt=class{renderer;scene;given=0;notes=new WeakMap;next=0;constructor(e,t){this.renderer=e,this.scene=t}step(e){if(e<this.next&&e>this.next-6)return;this.next=e+lt;let t=this.piles();this.shapes(t,e),this.pictures(t,e)}piles(){let e=new Map,t=(n,r)=>{let i=r&&n.visible,{geometry:a,material:o}=n;if(a&&o){let t=e.get(a)??{meshes:[],numbers:new Set,seen:!1};e.set(a,t),t.meshes.push(n),t.seen||=i}for(let e of n.children)t(e,i)};t(this.scene,!0);for(let[t,{meshes:n,numbers:r}]of e){for(let e of Object.values(t.attributes))r.add(pt(e));t.index&&r.add(pt(t.index));for(let{instanceMatrix:e,instanceColor:t}of n)for(let n of[e,t])n&&r.add(pt(n))}return e}stale(e,t,n){let r=this.notes.get(e);return!r||t?(this.notes.set(e,{last:t?n:n+ct,sent:0}),!1):n-r.last>=12&&r.sent<dt}shapes(e,t){let n=new Set,r=[...e].filter(([e,{meshes:r,numbers:i,seen:a}])=>{let o=0;for(let{array:e}of i)o+=e?.byteLength??0;let s=[...i].every(({array:e,count:t})=>e?.length>0||!t),c=r.some(e=>e.morphTexture||e.isBatchedMesh),l=this.stale(e,a,t)&&s&&!c&&o>=ut;if(!l)for(let e of i)n.add(e);return l});for(let e=-1;e!==r.length;)e=r.length,r=r.filter(([,{numbers:e}])=>{let t=[...e].every(e=>!n.has(e));if(!t)for(let t of e)n.add(t);return t});let{memory:i}=this.renderer.info;for(let[e,{meshes:t}]of r){let n=i.geometries;for(let e of t)e.isInstancedMesh&&e.dispatchEvent({type:`dispose`});e.dispose(),this.count(e,i.geometries<n)}}count(e,t){t&&(this.given++,this.notes.get(e).sent++)}pictures(e,t){let n=new Map;for(let{meshes:t,seen:r}of e.values())for(let e of t.flatMap(e=>ft(e.material)))n.set(e,r||!!n.get(e));let r=new Map;for(let[e,t]of n)for(let n of this.picturesOf(e))r.set(n,t||!!r.get(n));let{memory:i}=this.renderer.info;for(let[e,n]of r){if(!this.stale(e,n,t)||!mt(e))continue;let r=i.textures;e.dispose();let a=i.textures<r;a&&ht(e),this.count(e,a)}}picturesOf(e){let{uniforms:t={}}=this.renderer.properties.get(e),n=Object.values(t).flatMap(({value:e})=>e);return[...Object.values(e),...n].filter(e=>!!e?.isTexture)}},_t=class{light;view;tile=new ie(0,0,1,1);constructor(e=1,t=new n){this.light=t;let r=new g(e,e),{shadow:i}=t;Object.assign(i,{getCamera:()=>this.view.camera,getFrustum:()=>this.view.frustum,getViewport:()=>this.tile,getFrameExtents:()=>r,updateMatrices:()=>i.matrix.identity()})}select(e,t=0,n=0){this.view=e,this.tile.set(t,n,1,1);let{map:r,mapSize:i}=this.light.shadow;r.scissorTest=!0,r.scissor.set(t*i.x,n*i.y,i.x,i.y)}},vt=class{renderer;own;empty=new h;casters=new h;lights=[];casts=null;mine;constructor(e){this.renderer=e,this.own=e.shadowMap.render,e.shadowMap.render=(e,t,n)=>{this.casts?this.drawAll(this.casts,n):this.drawOthers(e,t,n)}}draw(e,t){let{renderer:n}=this,r=n.autoClear;n.autoClear=!1,this.casts=e,n.render(this.empty,t),this.casts=null,n.autoClear=r}drawAll(e,t){for(let{caster:n,ready:r}of e)this.casters.children.length=0,this.lights.length=0,this.lights.push(n.light),r(this.casters.children),this.own.call(this.renderer.shadowMap,this.lights,this.casters,t)}drawOthers(e,t,n){this.lights.length=0;for(let t of e)t!==this.mine&&this.lights.push(t);this.lights.length&&this.own.call(this.renderer.shadowMap,this.lights,t,n)}dispose(){this.renderer.shadowMap.render=this.own}},yt=()=>I(`
		${Ne}
		${Ae}
		uniform sampler2D tLit, tMirror;
		uniform highp sampler2D tSeen, tDepth;
		uniform float uMirror, uBare;
		uniform vec3 uWalls;
		void main() {
			ivec2 p = ivec2(gl_FragCoord.xy);
			vec4 lit = texelFetch(tLit, p, 0);
			float far = metres(texelFetch(tDepth, p, 0).r);
			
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
			
			
			vec3 around = mix(uWalls, vec3(1.0), seen.x) * seen.y;
			vec3 light = lit.rgb * mix(around, vec3(mix(1.0, seen.y, 0.33)), shareOf(lit.a));
			
			gl_FragColor = vec4(light * (1.0 - mirror.a) + mirror.rgb, lit.a);
		}`,{tLit:{value:null},tDepth:{value:null},tSeen:{value:null},tMirror:{value:null},uMirror:{value:0},uWalls:O.uWalls,uBare:Ie.uBare,uRange:Ie.uRange});function bt({uniforms:e},t,n,r,i){e.tLit.value=t,e.tDepth.value=n,e.tSeen.value=r,e.tMirror.value=i,e.uMirror.value=+!!i}var xt=`
	uniform sampler2D tTiny;
	uniform float uExposure, uAdapt;
	varying vec2 vUv;
	varying float vExposure;
	void main() {
		vUv = uv;
		gl_Position = vec4(position.xy, 0.0, 1.0);
		float sum = 0.0, all = 0.0;
		for (int y = 0; y < 5; y++)
			for (int x = 0; x < 6; x++) {
				vec2 at = (vec2(x, y) + 0.5) / vec2(6.0, 5.0);
				float w = (1.2 - at.y) * (1.0 - abs(at.x - 0.5));
				vec3 c = textureLod(tTiny, at, 0.0).rgb;
				sum += w * log2(max(dot(c, vec3(0.2126, 0.7152, 0.0722)) * uExposure, 1e-4));
				all += w;
			}
		
		vExposure = uExposure * clamp(exp2((log2(0.2) - sum / all) * uAdapt), 0.75, 1.8);
	}`,St={black:7.928,stops:9,paper:1.5,soft:.42},Ct=[15.5,-40.14,31.96,-6.868,.4298,.1191,-.00232],wt=Ct.slice(1).reduce((e,t)=>`(${e}) * c + ${P(t)}`,`vec3(${P(Ct[0])})`),Tt=(e,t,n)=>{let r=Math.min(Math.max((n-e)/(t-e),0),1);return r*r*(3-2*r)},Et={head:``,alpha:`dot(c, vec3(0.299, 0.587, 0.114))`,uniforms:{}},Dt=({head:e,alpha:n,uniforms:r})=>I(`${e}
		uniform sampler2D tLit, tGlow;
		uniform float uGlow, uColourful, uNightly;
		varying float vExposure;
		uniform vec3 uLights, uShades;
		 
		vec3 film(vec3 c) {
			const mat3 INTO = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051,
				0.0784335999999992, 0.878468636469772, 0.0784336,
				0.0792237451477643, 0.0791661274605434, 0.879142973793104);
			const mat3 OUT = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438,
				-0.0980208811401368, 1.15190312990417, -0.0980434501171241,
				-0.0990297440797205, -0.0989611768448433, 1.15107367264116);
			c = clamp((log2(max(INTO * c, 1e-10)) + ${P(St.black)}) / ${P(St.stops)}, 0.0, 1.0);
			c = ${wt};
			float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
			float paper = mix(${P(St.paper)}, 1.0, uNightly * (1.0 - smoothstep(0.0, ${P(St.soft)}, grey)));
			c = pow(max(c, 0.0), mix(uShades, uLights, smoothstep(0.1, 0.8, grey)) * paper);
			grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
			
			return OUT * (grey + (c - grey) * uColourful * mix(0.45, 1.0, smoothstep(0.0, 0.45, grey)));
		}
		void main() {
			vec3 light = mix(texture2D(tLit, vUv).rgb, texture2D(tGlow, vUv).rgb, uGlow);
			vec3 c = clamp(film(light * vExposure), 0.0, 1.0);
			gl_FragColor = vec4(c, ${n});
		}`,{tLit:{value:null},tGlow:{value:null},tTiny:{value:null},uExposure:{value:1},uAdapt:{value:0},uGlow:{value:0},uColourful:{value:1},uNightly:{value:0},uLights:{value:new t(1,1,1)},uShades:{value:new t(1,1,1)},...r},{},xt),Ot=()=>I(`
		uniform sampler2D tFlat;
		uniform vec2 uPixel;
		uniform float uSharp;
		float bright(vec2 at) { return textureLod(tFlat, at, 0.0).a; }
		vec4 smoothed(vec4 m, float n, float s, float e, float w, float high, float low) {
			float ne = bright(vUv + uPixel), sw = bright(vUv - uPixel);
			float nw = bright(vUv + uPixel * vec2(-1, 1)), se = bright(vUv + uPixel * vec2(1, -1));
			float flatEdge = abs(ne + nw - 2.0 * n) + 2.0 * abs(e + w - 2.0 * m.a) + abs(se + sw - 2.0 * s);
			float uprightEdge = abs(ne + se - 2.0 * e) + 2.0 * abs(n + s - 2.0 * m.a) + abs(nw + sw - 2.0 * w);
			
			bool lying = abs(ne + se - 2.0 * e) + 2.0 * abs(n + s - 2.0 * m.a) + abs(nw + sw - 2.0 * w)
				>= flatEdge;
			float a = lying ? n : e, b = lying ? s : w;
			float slopeA = abs(a - m.a), slopeB = abs(b - m.a);
			vec2 over = lying ? vec2(0.0, uPixel.y) : vec2(uPixel.x, 0.0);
			if (slopeB > slopeA) { over = -over; a = b; }
			vec2 along = lying ? vec2(uPixel.x, 0.0) : vec2(0.0, uPixel.y);
			vec2 start = vUv + over * 0.5;
			float mean = 0.5 * (a + m.a), least = 0.25 * max(slopeA, slopeB);
			float gone1 = 0.0, gone2 = 0.0, d1 = 0.0, d2 = 0.0;
			for (int i = 0; i < 9; i++) {
				float pace = i < 4 ? 1.0 : (i < 7 ? 2.0 : 5.0);
				if (abs(d1) < least) { gone1 += pace; d1 = bright(start - along * gone1) - mean; }
				if (abs(d2) < least) { gone2 += pace; d2 = bright(start + along * gone2) - mean; }
				if (abs(d1) >= least && abs(d2) >= least) break;
			}
			float nearer = min(gone1, gone2);
			bool right = ((gone1 < gone2 ? d1 : d2) < 0.0) != (m.a - mean < 0.0);
			float byEdge = right ? 0.5 - nearer / (gone1 + gone2) : 0.0;
			
			float round = (2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0;
			float thin = smoothstep(0.0, 1.0, clamp(abs(round - m.a) / (high - low), 0.0, 1.0));
			return textureLod(tFlat, vUv + over * max(byEdge, thin * thin * 0.6), 0.0);
		}
		void main() {
			vec4 m = textureLod(tFlat, vUv, 0.0);
			vec4 n = textureLod(tFlat, vUv + vec2(0, uPixel.y), 0.0);
			vec4 s = textureLod(tFlat, vUv - vec2(0, uPixel.y), 0.0);
			vec4 e = textureLod(tFlat, vUv + vec2(uPixel.x, 0), 0.0);
			vec4 w = textureLod(tFlat, vUv - vec2(uPixel.x, 0), 0.0);
			float high = max(m.a, max(max(n.a, s.a), max(e.a, w.a)));
			float low = min(m.a, min(min(n.a, s.a), min(e.a, w.a)));
			vec3 c;
			if (high - low > max(0.045, high * 0.14)) c = smoothed(m, n.a, s.a, e.a, w.a, high, low).rgb;
			else {
				
				float room = sqrt(clamp(min(low, 1.0 - high) / max(high, 1e-3), 0.0, 1.0));
				float k = -uSharp * room;
				c = (m.rgb + (n.rgb + s.rgb + e.rgb + w.rgb) * k) / (1.0 + 4.0 * k);
			}
			
			float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
			gl_FragColor = vec4(c + (grain - 0.5) / 255.0, 1.0);
		}`,{tFlat:{value:null},uPixel:{value:new g},uSharp:{value:.11}}),kt=class{renderer;flat=N({type:x,magFilter:S});film=Dt(Et);finish=Ot();constructor(e){this.renderer=e}marks(e=Et){this.flat.dispose(),this.film.dispose(),this.film=Dt(e)}size(e,t){this.flat.setSize(e,t),this.finish.uniforms.uPixel.value.set(1/e,1/t)}render(e,t,n,r){let{renderer:i}=this;this.expose(e,t,n,r,this.flat),this.finish.uniforms.tFlat.value=this.flat.texture,F(i,this.finish,null)}expose({sun:e,air:t},n,r,i,a){let{renderer:o}=this,s=this.film.uniforms,c=Tt(-6,2,e.altitude)*(1-Tt(6,20,e.altitude))*(1-.8*t.cover**3);s.tLit.value=n,s.tGlow.value=r,s.uExposure.value=o.toneMappingExposure*(3.05-1.66*t.night),s.tTiny.value=i,s.uAdapt.value=.6-.45*t.night,s.uGlow.value=.016+.05*t.night+.05*t.fog,s.uNightly.value=t.night,s.uColourful.value=1.02-.06*t.cover**3-.06*t.night+.06*c,s.uLights.value.set(1-.02*c,1,1+.05*c),s.uShades.value.set(1+.04*t.night,1+.01*t.night,1+.06*c-.04*t.night),F(o,this.film,a)}dispose(){this.flat.dispose(),this.film.dispose(),this.finish.dispose()}},At=6,jt=Math.cos(.6),Mt=1e-6,Nt=class{turn=new ae;step=new t;deep=new g;still=!1;lost=!0;was=new fe;now=new fe;lens={x:1,y:1,ox:0,oy:0};old=this.lens;axes=new Float64Array(9);gone=new Float64Array(3);first=!0;look(e){let{near:t,far:n,projectionMatrix:r,matrixWorld:i}=e,a=r.elements,o={x:a[0],y:a[5],ox:a[8],oy:a[9]};this.deep.set(1/t,1/n-1/t),this.was.copy(this.first?i:this.now),this.old=this.first?o:this.lens,this.now.copy(i),this.lens=o;let[s,c]=[this.now.elements,this.was.elements];for(let e=0;e<9;e++)this.axes[e]=s[e+Math.floor(e/3)];for(let e=0;e<3;e++)this.gone[e]=s[12+e]-c[12+e];let l=s[8]*c[8]+s[9]*c[9]+s[10]*c[10];this.lost=this.first||Math.hypot(...this.gone)>At||l<jt,this.first=!1,this.aim(this.turn,this.step),this.still=!this.lost&&this.rests()}of(e,t,n,r){let i=this.now.elements,a=(n,r,i,a)=>{let o=0;for(let s=0;s<3;s++)o+=e[3*s+a]*(t[3*s]*n+t[3*s+1]*r+t[3*s+2]*i);return o},o=[i[12]-t[9],i[13]-t[10],i[14]-t[11]];for(let t=0;t<3;t++){for(let e=0;e<3;e++)this.axes[3*e+t]=a(i[4*e],i[4*e+1],i[4*e+2],t);this.gone[t]=a(...o,t)+e[9+t]-this.was.elements[12+t]}this.aim(n,r)}forget(){this.first=!0}aim(e,t){let{was:n,axes:r,gone:i,lens:a,old:o}=this,s=n.elements,c=(e,t)=>s[4*e]*r[3*t]+s[4*e+1]*r[3*t+1]+s[4*e+2]*r[3*t+2],l=e.elements,u=(e,t)=>(t[0]=c(e,0)/a.x,t[1]=c(e,1)/a.y,t[2]=c(e,0)*a.ox/a.x+c(e,1)*a.oy/a.y-c(e,2),t),[d,f,p]=[u(0,[0,0,0]),u(1,[0,0,0]),u(2,[0,0,0])];for(let e=0;e<3;e++)l[3*e]=d[e]*o.x+p[e]*o.ox,l[3*e+1]=f[e]*o.y+p[e]*o.oy,l[3*e+2]=-p[e];let m=e=>i[0]*s[4*e]+i[1]*s[4*e+1]+i[2]*s[4*e+2],[h,g,_]=[m(0),m(1),m(2)];t.set(h*o.x+_*o.ox,g*o.y+_*o.oy,-_)}rests(){let{turn:e,step:t,lens:n,old:r}=this,i=e.elements,a=[i[0]-1,i[4]-1,i[8]-1,i[1],i[2],i[3],i[5],i[6],i[7]];return r.x===n.x&&r.y===n.y&&t.length()<Mt&&a.every(e=>Math.abs(e)<Mt)}from(e,t,n,r=this.turn,i=this.step){let a=this.deep.x+this.deep.y*n,o=r.elements,s=(n,r)=>o[n]*e+o[3+n]*t+o[6+n]+r*a,c=s(2,i.z);return[s(0,i.x)/c,s(1,i.y)/c]}},Pt=[[0,-1],[1,-1],[-1,0],[0,0],[1,0],[2,0],[-1,1],[0,1],[1,1],[2,1],[0,2],[1,2]],Ft=[[0,0],[1,0],[0,1],[1,1]],It=(e,t)=>Pt.findIndex(([n,r])=>n===e&&r===t),Lt={keen:1.22,calm:.75,along:.4,across:.87,faint:9e-4},Rt=`

void weigh(float fx, float fy, float y[12], out float w[12]) {
	
	
	float xx = 0.0, yy = 0.0, xy = 0.0, gx, gy, near;
	${Ft.map(([e,t])=>`
	near = ${e?`fx`:`(1.0 - fx)`} * ${t?`fy`:`(1.0 - fy)`};
	gx = y[${It(e+1,t)}] - y[${It(e-1,t)}];
	gy = y[${It(e,t+1)}] - y[${It(e,t-1)}];
	xx += near * gx * gx;
	yy += near * gy * gy;
	xy += near * gx * gy;`).join(``)}
	
	float turn = xx - yy, lean = 2.0 * xy;
	float size = sqrt(turn * turn + lean * lean);
	float clear = size / (xx + yy + ${P(Lt.faint)});
	turn /= max(size, 1e-9);
	lean /= max(size, 1e-9);
	float along = mix(1.0, ${P(Lt.along)}, clear), across = mix(1.0, ${P(Lt.across)}, clear);
	
	float mean = 0.5 * (across * across + along * along), more = 0.5 * (across * across - along * along);
	float px = mean + more * turn, py = mean - more * turn, slant = 2.0 * more * lean;
	float high = max(max(y[3], y[4]), max(y[7], y[8])), low = min(min(y[3], y[4]), min(y[7], y[8]));
	float keen = ${P(Lt.keen)} - ${P(Lt.calm)} * (high - low) * (1.0 - clear);
	float dx, dy, far, bell;
	${Pt.map(([e,t],n)=>`
	dx = ${P(e)} - fx;
	dy = ${P(t)} - fy;
	far = px * dx * dx + py * dy * dy + slant * dx * dy;
	bell = max(1.0 - 0.25 * far, 0.0);
	bell *= bell;
	w[${n}] = (1.0 - keen * far) * bell * bell;`).join(``)}
}
vec3 enlarged(sampler2D from, vec2 at) {
	ivec2 last = textureSize(from, 0) - 1, p = ivec2(floor(at - 0.5));
	vec2 f = at - 0.5 - vec2(p);
	vec3 t[12];
	float y[12], w[12];
	${Pt.map(([e,t],n)=>`t[${n}] = texelFetch(from, clamp(p + ivec2(${e}, ${t}), ivec2(0), last), 0).rgb; y[${n}] = dot(t[${n}], vec3(0.299, 0.587, 0.114));`).join(`
	`)}
	weigh(f.x, f.y, y, w);
	vec3 sum = vec3(0.0);
	float all = 0.0;
	for (int i = 0; i < 12; i++) { sum += t[i] * w[i]; all += w[i]; }
	
	vec3 low = min(min(t[3], t[4]), min(t[7], t[8])), high = max(max(t[3], t[4]), max(t[7], t[8]));
	return clamp(sum / all, low, high);
}`,zt=[[.25,.5,.25],[.5,0,-.5],[-.25,.5,-.25]],Bt=[[1,1,-1],[1,0,1],[1,-1,-1]],Vt=.008,Ht=e=>e.map(e=>`dot(c, vec3(${e.join(`, `)}))`).join(`, `),Ut=`
vec3 split(vec3 c) { return vec3(${Ht(zt)}); }
vec3 joined(vec3 c) { return vec3(${Ht(Bt)}); }
 
vec3 allowed(vec3 old, float box, vec3 c, vec3 n, vec3 s, vec3 e, vec3 w) {
	vec3 middle = (c + n + s + e + w) * 0.2;
	vec3 spread = (c * c + n * n + s * s + e * e + w * w) * 0.2 - middle * middle;
	vec3 off = (old - middle) / (box * sqrt(max(spread, 0.0)) + ${Vt});
	return middle + (old - middle) / max(max(abs(off.x), max(abs(off.y), abs(off.z))), 1.0);
}`,Wt=`
		uniform highp sampler2D tDepth;
		float nearest(sampler2D lit) {
			ivec2 p = ivec2(gl_FragCoord.xy), last = textureSize(tDepth, 0) - 1, best = p;
			float own = texelFetch(tDepth, p, 0).r, least = own, which = 0.0;
			for (int i = 0; i < 2; i++) {
				ivec2 o = i == 0 ? ivec2(0, 1) : ivec2(1, 0), a = min(p + o, last), b = max(p - o, 0);
				float one = texelFetch(tDepth, a, 0).r, other = texelFetch(tDepth, b, 0).r;
				if (one < least && own - one > 2.0 * abs(other - own)) { least = one; which = float(2 * i + 1); best = a; }
				if (other < least && own - other > 2.0 * abs(one - own)) { least = other; which = float(2 * i + 2); best = b; }
			}
			
			float told = texelFetch(lit, p, 0).a;
			if (told >= 102.0) return 50.0 / 255.0;
			if (which > 0.0) told = texelFetch(lit, best, 0).a;
			float mover = told < -1.0 ? 49.0 : max(floor(told * 0.5), 0.0);
			return (which * 51.0 + (mover < 51.0 ? mover : 0.0)) / 255.0;
		}`,Gt=.6,Kt=`
const int LOST = 50;
uniform sampler2D tFlat, tWas;
uniform highp sampler2D tDepth;
uniform vec2 uDrawn, uNudge, uOut, uDeep;
 
uniform highp mat3 uTurn[51];
uniform highp vec3 uStep[51];
uniform bool uStill;
 
uniform float uTrust;
uniform float uTurnOf;
${Ut}
${Rt}

float keep(float worth, bool moves) {
	return moves ? ${Gt} + 0.4 * min(worth * MOST / (MOVES + 1.0), 1.0) : worth * 0.5;
}
float kept(float a, bool moves) {
	if (moves) return max(a - ${Gt}, 0.0) / 0.4 * (MOVES + 1.0) / MOST;
	return a > 0.55 ? 0.0 : a * 2.0;
}

vec3 wasN = vec3(0.0), wasS = vec3(0.0), wasE = vec3(0.0), wasW = vec3(0.0);
float around = 0.0;
 
bool moves = false;
float past(float a, float m, vec4 beside) {
	around = (kept(beside.x, moves) + kept(beside.y, moves) + kept(beside.z, moves) + kept(beside.w, moves)) * 0.25;
	
	float top = max(m, max(max(beside.x, beside.y), max(beside.z, beside.w)));
	if (moves ? m > 0.55 : top < 0.55) return kept(a, moves);
	return around = 0.0;
}
vec4 between(vec2 uv) {
	vec2 at = uv * uOut, middle = floor(at - 0.5) + 0.5, f = at - middle;
	vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
	vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
	vec2 w12 = w1 + w2, one = 1.0 / uOut;
	vec2 a = (middle - 1.0) * one, b = (middle + w2 / w12) * one, c = (middle + 2.0) * one;
	vec4 m = textureLod(tWas, b, 0.0), s = textureLod(tWas, vec2(b.x, a.y), 0.0);
	vec4 w = textureLod(tWas, vec2(a.x, b.y), 0.0), e = textureLod(tWas, vec2(c.x, b.y), 0.0);
	vec4 n = textureLod(tWas, vec2(b.x, c.y), 0.0);
	wasN = split(n.rgb); wasS = split(s.rgb); wasE = split(e.rgb); wasW = split(w.rgb);
	vec4 sum = m * (w12.x * w12.y) + s * (w12.x * w0.y) + w * (w0.x * w12.y) + e * (w3.x * w12.y)
		+ n * (w12.x * w3.y);
	sum /= w12.x * w12.y + w12.x * (w0.y + w3.y) + w12.y * (w0.x + w3.x);
	return vec4(sum.rgb, past(sum.a, m.a, vec4(n.a, s.a, e.a, w.a)));
}
 
vec4 same(ivec2 p) {
	ivec2 last = ivec2(uOut) - 1;
	vec4 m = texelFetch(tWas, p, 0);
	vec4 n = texelFetch(tWas, min(p + ivec2(0, 2), last), 0), s = texelFetch(tWas, max(p - ivec2(0, 2), 0), 0);
	vec4 e = texelFetch(tWas, min(p + ivec2(2, 0), last), 0), w = texelFetch(tWas, max(p - ivec2(2, 0), 0), 0);
	wasN = split(n.rgb); wasS = split(s.rgb); wasE = split(e.rgb); wasW = split(w.rgb);
	return vec4(m.rgb, past(m.a, m.a, vec4(n.a, s.a, e.a, w.a)));
}

float stays(float held, float gone, float wire, float known) {
	
	
	float wears = mix(WEARS, STANDS, known);
	return held * mix(1.0, LEFT, gone * (1.0 - wire)) * mix(1.0, wears, gone * wire);
}

float along(float shift, float spread) {
	return 1.0 - smoothstep(ASTRAY, 1.5 * ASTRAY, shift / max(spread, 0.02));
}
 
float worth(vec2 off) { return exp(-TIGHT * dot(off, off)); }
float most(vec3 v) { return max(v.x, max(v.y, v.z)); }
void main() {
	vec2 at = vUv * uDrawn + uNudge, home = floor(at), off = home + 0.5 - at;
	ivec2 last = ivec2(uDrawn) - 1, p = clamp(ivec2(home), ivec2(0), last);
	vec4 mark = texelFetch(tFlat, p, 0);
	vec4 n4 = texelFetch(tFlat, min(p + ivec2(0, 1), last), 0), s4 = texelFetch(tFlat, max(p - ivec2(0, 1), 0), 0);
	vec4 e4 = texelFetch(tFlat, min(p + ivec2(1, 0), last), 0), w4 = texelFetch(tFlat, max(p - ivec2(1, 0), 0), 0);
	vec3 c = split(mark.rgb), n = split(n4.rgb), s = split(s4.rgb), e = split(e4.rgb), w = split(w4.rgb);
	
	vec4 far = exp(-SOFT * vec4(off.x * off.x + (off.y + vec2(1.0, -1.0)) * (off.y + vec2(1.0, -1.0)),
		off.y * off.y + (off.x + vec2(1.0, -1.0)) * (off.x + vec2(1.0, -1.0))));
	float own = exp(-SOFT * dot(off, off));
	vec3 alone = (c * own + n * far.x + s * far.y + e * far.z + w * far.w)
		/ (own + far.x + far.y + far.z + far.w);
	float weight = worth(off * uOut / uDrawn);
	int code = int(mark.a * 255.0 + 0.5), which = code / 51, who = code % 51;
	bool flows = who == 49;
	if (flows) who = 0;
	float hurry = 0.0, trust = min(uTrust, who > 0 ? MOVES : flows ? FLOWING : MOST);
	
	
	ivec4 codes = ivec4(vec4(n4.a, s4.a, e4.a, w4.a) * 255.0 + 0.5), whose = codes % 51 % 49;
	bool rim = (which > 0 && min(min(whose.x, whose.y), min(whose.z, whose.w)) == 0)
		|| any(equal(codes / 51, ivec4(2, 1, 4, 3)));
	if (who == LOST || (who > 0 && rim)) trust = 0.0;
	vec4 was = vec4(0.0);
	moves = who > 0 && who != LOST;
	if (trust > 0.0) {
		if (uStill && who == 0) was = same(ivec2(gl_FragCoord.xy));
		else {
			ivec2 o = which == 1 ? ivec2(0, 1) : which == 2 ? ivec2(0, -1) : which == 3 ? ivec2(1, 0)
				: which == 4 ? ivec2(-1, 0) : ivec2(0);
			float near = uDeep.x + uDeep.y * texelFetch(tDepth, clamp(p + o, ivec2(0), last), 0).r;
			vec3 there = uTurn[who] * vec3(vUv * 2.0 - 1.0, 1.0) + uStep[who] * near;
			vec2 uv = there.xy / there.z * 0.5 + 0.5;
			if (there.z > 0.0 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))))
				was = between(uv);
			
			
			if (moves) hurry = smoothstep(RUNS, 2.0 * RUNS, length((uv - vUv) * uOut));
		}
	}
	float held = min(clamp(was.a, 0.0, 1.0), around * SPREADS + PLUS / MOST) * MOST;
	
	
	float known = smoothstep(MOVES, KNOWN, around * MOST);
	vec3 seen = split(was.rgb), old = allowed(seen, mix(BOX, BOX_KNOWN, known), c, n, s, e, w);
	
	
	float gone = smoothstep(0.0, mix(NOTICED, NOTICED_KNOWN, known), most(abs(seen - old)));
	float beside = min(max(most(abs(wasN - c)), most(abs(wasS - c))), max(most(abs(wasE - c)), most(abs(wasW - c))));
	float wire = 1.0 - smoothstep(WIRE, 2.0 * WIRE, beside / max(most(abs(seen - c)), 0.02));
	
	wire *= who > 0 || flows ? 0.0 : smoothstep(0.3, 0.6, around * MOST / max(trust, 1e-3));
	
	
	
	vec3 over = max(max(wasN, wasS), max(wasE, wasW)), under = min(min(wasN, wasS), min(wasE, wasW));
	float among = 1.0 - smoothstep(0.0, NOTICED, most(max(c - over, under - c)));
	vec3 shift = abs(c + n + s + e + w - seen - wasN - wasS - wasE - wasW) * 0.2;
	among *= 1.0 - smoothstep(NOTICED_KNOWN, 2.0 * NOTICED_KNOWN, most(shift));
	if (who == 0 && !flows) wire = max(wire, among * known);
	float changed = gone * (1.0 - wire);
	old = mix(seen, old, changed);
	float spread = most(max(max(max(c, n), max(s, e)), w) - min(min(min(c, n), min(s, e)), w));
	trust = mix(trust, min(trust, QUICK * along(most(shift), spread)), hurry);
	held = min(stays(held, gone, wire, known), trust);
	
	
	
	float knows = uStill ? SURE : SOON;
	if (held < (who > 0 || uStill ? knows : FRESH)) alone = split(enlarged(tFlat, at));
	float sure = smoothstep(0.5, knows, held);
	vec3 fresh = mix(alone, c, sure);
	weight = mix(ALONE, weight, sure);
	vec3 sum = joined((old * held + fresh * weight) / (held + weight));
	
	float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uTurnOf * 5.588238, vec2(0.06711056, 0.00583715))));
	
	float keeps = min(held + weight, MOST) / MOST * (who == LOST ? PASSES : 1.0);
	gl_FragColor = vec4(sum, keep(keeps, moves)) + (dice - 0.5) / 255.0;
}`,qt=`
uniform sampler2D tNow;
uniform float uSharp;
void main() {
	vec2 one = 1.0 / vec2(textureSize(tNow, 0));
	vec3 m = texelFetch(tNow, ivec2(gl_FragCoord.xy), 0).rgb;
	vec3 a = (4.0 * textureLod(tNow, (gl_FragCoord.xy + 0.5) * one, 0.0).rgb - m) / 3.0;
	vec3 b = (4.0 * textureLod(tNow, (gl_FragCoord.xy - 0.5) * one, 0.0).rgb - m) / 3.0;
	const vec3 SEEN = vec3(0.299, 0.587, 0.114);
	vec3 bright = vec3(dot(m, SEEN), dot(a, SEEN), dot(b, SEEN));
	float high = max(bright.x, max(bright.y, bright.z)), low = min(bright.x, min(bright.y, bright.z));
	float k = -uSharp * sqrt(clamp(min(low, 1.0 - high) / max(high, 1e-3), 0.0, 1.0));
	gl_FragColor = vec4((m + (a + b) * k) / (1.0 + 2.0 * k), 1.0);
}`,Jt=(e,t)=>{let[n,r]=[0,1/t];for(let i=e;i>0;i=Math.floor(i/t),r/=t)n+=i%t*r;return n};function Yt(e){let t=e%32+1;return[Jt(t,2)-.5,Jt(t,3)-.5]}function Xt({projectionMatrix:e,projectionMatrixInverse:t},[n,r],i,a){let o=e.elements;o[8]-=2*n/i,o[9]-=2*r/a,t.copy(e).invert()}var Zt=e=>e.updateProjectionMatrix(),Qt={TIGHT:2.4,SOFT:2.6,MOST:12,MOVES:3,FLOWING:1,JUMPS:1,BOX:2.2,NOTICED:.04,KNOWN:9,BOX_KNOWN:3,NOTICED_KNOWN:.12,WIRE:.35,LEFT:.05,WEARS:.4,STANDS:1,PASSES:.2,SPREADS:1.1,PLUS:.15,SURE:5,SOON:3,ALONE:1,RUNS:24,QUICK:1,ASTRAY:.3,FRESH:1.5},$t=.05,en=.1,tn={still:.16,moving:.2},nn=class{renderer;kept=[this.shelf(),this.shelf()];back=new Nt;turns=[this.back.turn,...Array.from({length:50},()=>new ae)];steps=[this.back.step,...Array.from({length:50},()=>new t)];drawn=new g(4,4);round=0;anew=!0;light={hour:0,season:``,flash:0};gathering=I(Kt,{tFlat:{value:null},tDepth:{value:null},tWas:{value:null},uDrawn:{value:this.drawn},uOut:{value:new g(4,4)},uNudge:{value:new g},uDeep:{value:this.back.deep},uTurn:{value:this.turns},uStep:{value:this.steps},uStill:{value:!1},uTrust:{value:0},uTurnOf:{value:0}},Object.fromEntries(Object.entries(Qt).map(([e,t])=>[e,t.toFixed(3)])));showing=I(qt,{tNow:{value:null},uSharp:{value:tn.still}});mark={head:Wt,alpha:`nearest(tLit)`,uniforms:{tDepth:this.gathering.uniforms.tDepth}};whole;constructor(e){this.renderer=e,Te.on=!0,this.whole=e.getDrawingBufferSize,e.getDrawingBufferSize=e=>e.copy(this.drawn)}shelf(){return N({type:x,magFilter:S})}size(e,t,n,r){let{renderer:i}=this,a=this.gathering.uniforms.uOut.value,[o,s]=[Math.floor(e*n),Math.floor(t*n)];this.drawn.set(...r);let{domElement:c}=i;if((c.width!==o||c.height!==s)&&(i.setPixelRatio(n),i.setSize(e,t,!1)),a.x!==o||a.y!==s){a.set(o,s);for(let e of this.kept)e.setSize(o,s);this.anew=!0}}begin(e){let{back:t,turns:n,steps:r}=this;t.look(e),we((e,i,a)=>t.of(i,a,n[e],r[e])),this.round=(this.round+1)%2048;let i=Yt(this.round);this.gathering.uniforms.uNudge.value.set(...i),Xt(e,i,this.drawn.x,this.drawn.y),Oe(this.gathering.uniforms.uOut.value.x/this.drawn.x,this.round)}end(e){Zt(e),ke()}show(e,t,n){let{renderer:r,kept:i,gathering:a,back:o}=this,s=a.uniforms;s.tFlat.value=t,s.tDepth.value=n,s.tWas.value=i[0].texture,s.uStill.value=o.still,s.uTrust.value=this.trust(e),s.uTurnOf.value=this.round%64,F(r,a,i[1]),i.reverse(),this.anew=r.getScissorTest(),this.showing.uniforms.tNow.value=i[0].texture,this.showing.uniforms.uSharp.value=o.still?tn.still:tn.moving,F(r,this.showing,null)}trust({dt:e,air:t}){let{back:n,light:r}=this,{hour:i,season:a,flash:o}=t,s=a!==r.season||Math.abs(i-r.hour)>$t||Math.abs(o-r.flash)>en;return Object.assign(r,{hour:i,season:a,flash:o}),this.anew||this.renderer.getScissorTest()||n.lost||!e&&!n.still?0:s?Qt.JUMPS:n.still?Qt.MOST:Qt.MOVES}dispose(){Ce(),this.renderer.getDrawingBufferSize=this.whole;for(let e of this.kept)e.dispose();this.gathering.dispose(),this.showing.dispose()}},rn=6,an=()=>N({format:me,type:l}),on=()=>I(`
		uniform sampler2D tFrom;
		uniform vec2 uPixel;
		uniform float uFirst;
		
		vec3 at(float x, float y) {
			vec3 c = textureLod(tFrom, vUv + vec2(x, y) * uPixel, 0.0).rgb;
			float all = c.r + c.g + c.b;
			return isnan(all) || isinf(all) ? vec3(0.0) : c;
		}
		vec3 four(vec3 a, vec3 b, vec3 c, vec3 d, float share, inout float all) {
			vec3 mean = (a + b + c + d) * 0.25;
			
			float w = share / (1.0 + uFirst * max(mean.r, max(mean.g, mean.b)));
			all += w;
			return mean * w;
		}
		void main() {
			vec3 a = at(-2.0, 2.0), b = at(0.0, 2.0), c = at(2.0, 2.0);
			vec3 d = at(-2.0, 0.0), e = at(0.0, 0.0), f = at(2.0, 0.0);
			vec3 g = at(-2.0, -2.0), h = at(0.0, -2.0), i = at(2.0, -2.0);
			vec3 j = at(-1.0, 1.0), k = at(1.0, 1.0), l = at(-1.0, -1.0), m = at(1.0, -1.0);
			float all = 0.0;
			vec3 sum = four(j, k, l, m, 0.5, all);
			sum += four(a, b, d, e, 0.125, all) + four(b, c, e, f, 0.125, all);
			sum += four(d, e, g, h, 0.125, all) + four(e, f, h, i, 0.125, all);
			gl_FragColor = vec4(min(sum / all, vec3(2000.0)), 1.0);
		}`,{tFrom:{value:null},uPixel:{value:new g},uFirst:{value:0}}),sn=.62,cn=e=>{let t=I(`
		uniform sampler2D tFrom, tSmall;
		uniform vec2 uPixel;
		vec3 at(float x, float y) { return textureLod(tSmall, vUv + vec2(x, y) * uPixel, 0.0).rgb; }
		void main() {
			vec3 wide = at(0.0, 0.0) * 4.0
				+ (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) * 2.0
				+ at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0);
			gl_FragColor = ${e?`vec4(wide / 16.0, ${sn})`:`vec4(mix(textureLod(tFrom, vUv, 0.0).rgb, wide / 16.0, ${sn}), 1.0)`};
		}`,{tFrom:{value:null},tSmall:{value:null},uPixel:{value:new g}});return e&&(t.blending=5,t.blendSrc=204,t.blendDst=205),t},ln=class{renderer;down=Array.from({length:rn},an);up=Array.from({length:5},an);halve=on();widen=cn(!1);over=cn(!0);lean=!1;constructor(e){this.renderer=e}size(e,t){let n=(n,r)=>n.setSize(Math.max(e>>r+1,1),Math.max(t>>r+1,1));this.down.forEach(n),this.up.forEach(n)}tiny;render(e,t,n,r,i,a=!1){let{renderer:o,down:s,halve:c}=this,[l,u]=a?[this.over,s]:[this.widen,this.up];if(a!==this.lean)for(let e of this.up)e.dispose();this.lean=a;let d=e,[f,p]=[t,n];for(let e=0;e<r;e++)c.uniforms.tFrom.value=d,c.uniforms.uPixel.value.set(1/f,1/p),c.uniforms.uFirst.value=e?0:i,F(o,c,s[e]),{texture:d,width:f,height:p}=s[e];this.tiny=d;let{autoClear:m}=o;o.autoClear=m&&!a;for(let e=r-2;e>=0;e--)l.uniforms.tFrom.value=a?null:s[e].texture,l.uniforms.tSmall.value=d,l.uniforms.uPixel.value.set(1/f,1/p),F(o,l,u[e]),{texture:d,width:f,height:p}=u[e];return o.autoClear=m,d}dispose(){for(let e of[...this.down,...this.up])e.dispose();this.halve.dispose(),this.widen.dispose(),this.over.dispose()}},un=Math.max(M.maxX-M.minX,M.maxZ-M.minZ)/2,dn=-40,fn=10,pn=5,mn=[`trees`,`traffic`,`people`,`weather`],hn=8e3,gn=new s,_n=({visible:e,userData:t})=>e||!!t.far;function vn({children:e}){let t=1;for(let n of e)t=(t*2+ +!!_n(n))%0xffffd;return t}var yn=class{renderer;scene;casting;map=new w(4,4,{format:ge,type:u,minFilter:de,magFilter:S,generateMipmaps:!0,depthBuffer:!1});view=new Ge;caster=new _t;casts;read=I(`
		uniform highp sampler2D tDepth;
		uniform vec2 uTop;
		void main() {
			gl_FragColor = vec4(uTop.x - texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r * uTop.y);
		}`,{tDepth:{value:null},uTop:{value:null}});borrowed=[];drawn=-1;last=-1/0;grown=!1;constructor(e,t,n){this.renderer=e,this.scene=t,this.casting=n;let r=e=>{this.caster.select(this.view),this.houses(e)};this.casts=[{caster:this.caster,ready:r}]}update(e){let t=vn(this.scene);if(t===this.drawn)return;let n=performance.now();D.side<ye.side&&n-this.last<hn||(this.last=n,this.drawn=t,this.draw(e))}stands(){this.grown||(this.last=-1/0),this.grown=!0}houses(e){for(let t of this.scene.children){if(mn.includes(t.name)||!_n(t))continue;let{visible:n}=t;t.visible=!0,t.traverseVisible(n=>{!(n instanceof ue)||n instanceof f||n.geometry instanceof m||(t.name===`map`&&!n.castShadow?(n.castShadow=!0,this.borrowed.push(n),e.push(n)):n.castShadow&&(n.geometry.boundingSphere||n.geometry.computeBoundingSphere(),gn.copy(n.geometry.boundingSphere).applyMatrix4(n.matrixWorld),gn.radius>pn&&e.push(n)))}),t.visible=n}}draw(e){let{renderer:n,view:r,map:i}=this,o=D.heights;i.setSize(o,o);let s=new t((M.minX+M.maxX)/2,dn,(M.minZ+M.maxZ)/2),c={left:new t,up:new t,dir:new t};r.aim(Ue(new t(0,1,0),c),s,un,o,fn);let{shadow:l}=this.caster.light;l.mapSize.set(o,o);let u=D.side<ye.side?ne:p,d=new le(o,o,u);d.format=a,d.minFilter=d.magFilter=v,l.map=new w(o,o,{format:ge,type:x,depthTexture:d}),n.setRenderTarget(i),this.casting.draw(this.casts,e);for(let e of this.borrowed)e.castShadow=!1;this.borrowed.length=0,this.read.uniforms.tDepth.value=d,this.read.uniforms.uTop.value=[r.camera.matrixWorld.elements[13],r.deep],F(n,this.read,i),l.map.dispose(),l.map=null}dispose(){this.map.dispose(),this.read.dispose()}},bn=`
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float lumps(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
		mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
 
vec2 drops(vec2 at) {
	vec2 lean = vec2(0.0);
	for (int i = 0; i < 2; i++) {
		vec2 p = at * (2.6 + float(i) * 1.7) + float(i) * 17.3;
		vec2 cell = floor(p);
		float when = uTime * 1.3 + hash(cell) * 7.0;
		float age = fract(when);
		vec2 middle = 0.5 + 0.3 * (vec2(hash(cell + floor(when)), hash(cell - floor(when))) - 0.5);
		vec2 to = fract(p) - middle;
		float away = length(to);
		float ring = sin((away - age * 0.5) * 60.0) * smoothstep(0.09, 0.0, abs(away - age * 0.5));
		lean += to / max(away, 1e-3) * ring * (1.0 - age);
	}
	return lean;
}`,xn=`
vec2 onScreen(vec3 p) { return p.xy / (-p.z * uLens.xy) * 0.5 + 0.5; }
bool met(vec3 here, vec3 from, vec3 way, float turn, out vec2 uv) {
	float reach = min(140.0, -here.z * 6.0 + 25.0);
	if (from.z + way.z * reach > -uRange.x * 2.0)
		reach = (-uRange.x * 2.0 - from.z) / way.z;
	vec3 to = from + way * reach;
	vec2 a = onScreen(from), b = onScreen(to);
	float nearA = 1.0 / -from.z, nearB = 1.0 / -to.z;
	float last = 0.0, hit = -1.0;
	vec2 size = vec2(textureSize(tFar, 0));
	for (int i = 1; i <= STEPS; i++) {
		
		float t = (float(i) - 1.0 + turn) / float(STEPS);
		t *= t;
		vec2 at = mix(a, b, t);
		if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) break;
		float ray = 1.0 / mix(nearA, nearB, t);
		float there = farAt(ivec2(at * size));
		float behind = ray - there;
		if (behind > 0.0 && behind < 1.5 + ray * 0.12) { hit = t; break; }
		last = t;
	}
	if (hit < 0.0) {
		
		uv = onScreen(here + way * 4000.0);
		if (way.z > -0.02 || uv.y > 1.0 || uv.x < 0.0 || uv.x > 1.0) return false;
		return farAt(ivec2(uv * size)) >= uRange.y * 0.6;
	}
	for (int i = 0; i < 5; i++) {
		float t = 0.5 * (last + hit);
		float ray = 1.0 / mix(nearA, nearB, t);
		if (ray > farAt(ivec2(mix(a, b, t) * size))) hit = t; else last = t;
	}
	uv = mix(a, b, hit);
	return true;
}`,Sn=e=>I(`
		${Ne}
		${Fe}
		uniform sampler2D tLit;
		uniform float uWet, uSnow, uTime, uRain;
		${bn}
		${xn}
		void main() {
			ivec2 p = ivec2(gl_FragCoord.xy);
			vec3 here = placeAt(p);
			gl_FragColor = vec4(0.0);
			float far = -here.z;
			if (far > 900.0) return;
			mat3 turnBack = transpose(mat3(uEye));
			vec3 normal = normalAt(p, here);
			float level = (mat3(uEye) * normal).y;
			if (level < 0.93) return;
			vec3 at = (uEye * vec4(here, 1.0)).xyz;
			
			
			float close = smoothstep(70.0, 12.0, far);
			float pool = smoothstep(0.4 - 0.2 * (1.0 - close), 0.6 + 0.25 * (1.0 - close),
				lumps(at.xz * 0.35) * 0.65 + mix(0.5, lumps(at.xz * 1.9), close) * 0.35);
			float wet = uWet * (1.0 - uSnow);
			float rough = mix(0.075, 0.012, pool);
			float turn = turned(gl_FragCoord.xy);
			float spin = fract(turn * 7.0 + 0.4) * 6.2831853;
			vec2 lean = vec2(cos(spin), sin(spin)) * rough * sqrt(turn);
			lean += drops(at.xz) * uRain * 0.05 * smoothstep(30.0, 6.0, far) * mix(0.35, 1.0, pool);
			vec3 up = turnBack * normalize(vec3(lean.x, 1.0, lean.y));
			vec3 toEye = normalize(-here);
			vec3 way = reflect(-toEye, up);
			float facing = clamp(dot(turnBack * vec3(0, 1, 0), toEye), 0.0, 1.0);
			
			float shine = min(0.03 + 1.1 * pow(1.0 - facing, 4.4), 0.92) * mix(0.55, 1.0, pool) * wet;
			if (shine < 0.01) return;
			vec2 uv;
			if (!met(here, here + up * (0.02 + far * 0.002), way, turn, uv)) return;
			vec2 rim = smoothstep(vec2(0.0), vec2(0.12, 0.08), 0.5 - abs(uv - 0.5));
			float trust = rim.x * rim.y * smoothstep(900.0, 500.0, far);
			vec3 light = min(textureLod(tLit, uv, 0.0).rgb, vec3(60.0));
			gl_FragColor = vec4(light, 1.0) * shine * trust;
		}`,{...Ie,tLit:{value:null},uWet:E.uWet,uSnow:E.uSnow,uTime:E.uTime,uRain:{value:0}},{STEPS:Math.max(e,1)}),Cn=()=>I(`
		${Fe}
		uniform sampler2D tRough;
		void main() {
			ivec2 p = ivec2(gl_FragCoord.xy);
			ivec2 most = textureSize(tRough, 0) - 1;
			float here = farAt(p);
			vec4 sum = vec4(0.0);
			float all = 0.0;
			for (int y = -2; y < 2; y++)
				for (int x = -2; x < 2; x++) {
					ivec2 q = clamp(p + ivec2(x, y), ivec2(0), most);
					float w = 1.0 / (0.05 + 12.0 * abs(farAt(q) - here) / here);
					vec4 v = texelFetch(tRough, q, 0);
					
					w /= 1.0 + max(v.r, max(v.g, v.b));
					sum += v * w;
					all += w;
				}
			gl_FragColor = sum / all;
		}`,{...Ie,tRough:{value:null}}),wn=class{renderer;rough=N({minFilter:v});smooth=N();soften=Cn();trace=new Map(Object.values(e).filter(e=>e.mirror).map(e=>[e,Sn(e.mirror)]));wide=4;high=4;constructor(e){this.renderer=e}size(e,t){this.wide=Math.ceil(e/2),this.high=Math.ceil(t/2)}render({air:e},t,n){if(e.wet<.02||!t.mirror)return null;let r=this.trace.get(t);this.rough.setSize(this.wide,this.high),this.smooth.setSize(this.wide,this.high);let{uniforms:i}=r;return i.tLit.value=n,i.uRain.value=e.rain,F(this.renderer,r,this.rough),this.soften.uniforms.tRough.value=this.rough.texture,F(this.renderer,this.soften,this.smooth),this.smooth.texture}dispose(){this.rough.dispose(),this.smooth.dispose(),this.soften.dispose();for(let e of this.trace.values())e.dispose()}},Tn=[1.04,1.1,1.14,1.16],En=[1,2,6,600],Dn=300,On=Math.cos(.5*Math.PI/180),kn=Math.cos(.02*Math.PI/180),An=1/0,jn=class{maps=4;cascades=Array.from({length:4},()=>new Ge);due=[];sun={left:new t,up:new t,dir:new t};edges=[];at=Array.from({length:4},()=>new t);wide=[,,,,].fill(0);change=0;update(e,t,n,r,i,a=0){if(a!==this.change)for(let e of this.cascades)e.stale=!0;this.change=a,Ue(r,this.sun),this.choose(e,t,n);let o=e.matrixWorld.elements[13]-t-12;for(let e of this.due){let t=this.cascades[e];t.aim(this.sun,this.at[e],this.wide[e],i,o),t.age=0,t.stale=!1}}forget(){for(let e of this.cascades)e.age=-1}choose(e,t,n){let r=e.matrixWorld.elements,[i,a]=Ke(e);Ve(Be(t,r[9],2*Math.atan(a)),We(t),this.edges),this.due.length=0;let o=-1,s=1;for(let e=0;e<4;e++){let c=this.cascades[e];if(e>=this.maps){c.age=-1;continue}let{ahead:l,radius:u}=He(this.edges[e],this.edges[e+1],i,a);this.at[e].set(r[12]-r[8]*l,r[13]-r[9]*l,r[14]-r[10]*l),this.wide[e]=u*Tn[e];let d=n===0?An:this.need(c,e,u,t>Dn?4:1);c.age>=0&&c.age++,d===An||e===0&&d>=1?this.due.push(e):d>=s&&([o,s]=[e,d])}o>0&&this.due.push(o)}need(e,t,n,r){if(e.age<0)return An;let i=e.frame.dir.dot(this.sun.dir);if(i<On)return An;let a=this.at[t];if(!e.covers(a.dot(e.frame.left),a.dot(e.frame.up),n))return t===3?An:100;if(e.stale)return 90-t;if(e.radius>this.wide[t]*1.15)return 50;let o=En[t]*r;return(e.age+1)/(i<kn?Math.min(o,4):o)}},Mn=[[],[],[`people`],[`people`,`traffic`]],Nn=[`spring`,`summer`,`autumn`,`winter`],Pn=()=>I(`
		uniform highp sampler2D tMap;
		void main() {
			ivec2 at = ivec2(gl_FragCoord.xy) * 4;
			float nearest = 1.0;
			for (int y = 0; y < 4; y++)
				for (int x = 0; x < 4; x++)
					nearest = min(nearest, texelFetch(tMap, at + ivec2(x, y), 0).r);
			gl_FragColor = vec4(nearest);
		}`,{tMap:{value:null}}),Fn=class{renderer;scene;casting;plan=new jn;towards=new t;caster;blockers;nearest=Pn();all=[];now=[];constructor(e,t,n){this.renderer=e,this.scene=t,this.casting=n,this.blockers=N({format:ge,type:je(e),minFilter:v,magFilter:v}),R.tBlockers.value=this.blockers.texture}update(e,t){let n=this.light();if(!n)return;let r=t.tile>D.shade?{...t,tile:D.shade}:t;this.resize(r),R.uSunSearch.value=r.search,R.uSunTaps.value=r.taps,R.uSunWide.value=.011+.03*e.air.cover**2;let{plan:i,towards:a}=this;if(a.copy(n.position).sub(n.target.position).normalize(),n.intensity<=0)return;a.y=Math.max(a.y,.012);let o=vn(this.scene)*4+Nn.indexOf(e.air.season);i.maps=r.maps;for(let e=r.maps;e<4;e++)R.uCascade.value[e].multiplyScalar(0);i.update(e.camera,e.above,e.dt,a,r.tile,o);let{left:s,up:c,dir:l}=i.sun;R.uSunFrame.value.set(s.x,s.y,s.z,c.x,c.y,c.z,l.x,l.y,l.z),i.due.length&&this.draw(e,r)}light(){if(this.caster)return this.caster.light;let e=this.scene.children.find(e=>e instanceof n&&e.castShadow);if(!e)return;this.casting.mine=e;let t=new _t(2,e);return this.caster=t,this.plan.cascades.forEach((e,n)=>{this.all.push({caster:t,ready:r=>{t.select(e,n&1,n>>1);for(let e of this.scene.children)e.visible&&!Mn[n].includes(e.name)&&r.push(e)}})}),e}resize({tile:e}){let{shadow:t}=this.caster.light;if(t.map?.width===e*2)return;t.mapSize.set(e,e),t.map?.dispose();let n=e*2,r=new le(n,n,ne);r.format=a,r.compareFunction=515,r.minFilter=r.magFilter=S,t.map=new w(n,n,{format:ge,type:x,minFilter:v,magFilter:v,depthTexture:r}),this.blockers.setSize(n/4,n/4),this.blockers.scissorTest=!0,this.plan.forget()}draw({camera:e},{tile:t}){this.now.length=0;for(let e of this.plan.due){let n=this.plan.cascades[e];R.uCascade.value[e].copy(n.matrix),R.uCascadeSize.value[e].set(n.texel,n.deep,t,0),this.now.push(this.all[e])}this.renderer.setRenderTarget(this.blockers),this.casting.draw(this.now,e),this.findBlockers(t/4)}findBlockers(e){let{blockers:t,renderer:n}=this;this.nearest.uniforms.tMap.value=this.caster.light.shadow.map.depthTexture,this.compare(!1);for(let r of this.plan.due)t.viewport.set((r&1)*e,(r>>1)*e,e,e),t.scissor.copy(t.viewport),F(n,this.nearest,t);this.compare(!0)}compare(e){let{renderer:t}=this,n=t.getContext(),{__webglTexture:r}=t.properties.get(this.caster.light.shadow.map.depthTexture),i=e?n.LINEAR:n.NEAREST,a=e?n.COMPARE_REF_TO_TEXTURE:n.NONE;t.state.bindTexture(n.TEXTURE_2D,r),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_COMPARE_MODE,a),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,i),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,i)}dispose(){this.caster?.light.shadow.dispose(),this.blockers.dispose(),this.nearest.dispose()}},In=.1,Ln=4,Rn=class{gl;ms={};ext;rings=new Map;running=!1;constructor(e){this.gl=e,this.ext=e.getExtension(`EXT_disjoint_timer_query_webgl2`)}get works(){return this.ext!==null}get total(){let e=0;for(let t in this.ms)e+=this.ms[t];return e}step(e){this.stop();let{gl:t,ext:n}=this;if(!n)return;let r=this.rings.get(e);r||(r=Array.from({length:Ln},()=>({query:t.createQuery(),open:!1})),this.rings.set(e,r));let i=r.find(e=>!e.open);i&&(t.beginQuery(n.TIME_ELAPSED_EXT,i.query),i.open=!0,this.running=!0)}stop(){this.running&&this.ext&&this.gl.endQuery(this.ext.TIME_ELAPSED_EXT),this.running=!1}collect(){let{gl:e,ext:t}=this;if(!t)return;let n=e.getParameter(t.GPU_DISJOINT_EXT);for(let[t,r]of this.rings)for(let i of r){if(!i.open||!e.getQueryParameter(i.query,e.QUERY_RESULT_AVAILABLE)||(i.open=!1,n))continue;let r=e.getQueryParameter(i.query,e.QUERY_RESULT)/1e6;this.ms[t]=this.ms[t]===void 0?r:zn(this.ms[t],r)}}dispose(){for(let e of this.rings.values())for(let{query:t}of e)this.gl.deleteQuery(t);this.rings.clear()}},zn=(e,t)=>e+(t-e)*In,Bn=class{renderer;scene;camera;passes=[];timer;ahead;attic;lit=N({samples:4,depthBuffer:!0});spare=[N(),N()];compose=yt();casting;shadows;heights;ambient;mirror;glow;develop;gather;constructor(e,t,n,r=!1){this.renderer=e,this.scene=t,this.camera=n,qe(),r&&De(),this.lit.depthTexture=new le(4,4,p),this.timer=new Rn(e.getContext()),this.casting=new vt(e),this.ahead=new st(e,t,n,this.casting.empty),this.attic=new gt(e,t),this.shadows=new Fn(e,t,this.casting),this.heights=new yn(e,t,this.casting),this.ambient=new Le(e,this.heights),this.mirror=new wn(e),this.glow=new ln(e),this.develop=new kt(e)}size(e,t,n,r=0){let[i,a]=[Math.round(e*n),Math.round(t*n)];this.gathers(r>0),this.gather?this.gather.size(e,t,r,[i,a]):(this.renderer.setPixelRatio(n),this.renderer.setSize(e,t,!1)),this.lit.setSize(i,a);for(let e of this.spare)e.setSize(i,a);for(let e of[this.ambient,this.mirror,this.glow,this.develop])e.size(i,a);for(let e of this.passes)e.size(i,a)}gathers(e){if(e===!!this.gather)return;let{lit:t,spare:n,renderer:r}=this;this.gather?.dispose(),this.gather=e?new nn(r):void 0,this.develop.marks(this.gather?.mark);for(let e of[t,n[1]])e.dispose();n[1]=N(),e&&(n[1].texture=t.texture)}join(e){return e.size(this.lit.width,this.lit.height),this.passes.push(e),()=>this.leave(e)}leave(e){let t=this.passes.indexOf(e);t<0||(this.passes.splice(t,1),e.dispose())}shade(e,t){this.ambient.shade(e,t)}async ready(){let e=[...Me];Me.clear(),D.side<ye.side||await this.ahead.steps(e,Pe)}tidy(e){this.heights.stands(),D.side<ye.side&&this.attic.step(e)}render(t){let{renderer:n,scene:r,camera:i,lit:a,timer:o}=this,s=e[t.quality],c=this.gather?0:s.samples;a.samples!==c&&(a.samples=c,a.dispose()),n.info.autoReset=!1,n.info.reset(),o.collect(),r.updateMatrixWorld(),i.updateMatrixWorld(),r.matrixWorldAutoUpdate=!1,o.step(`shadows`),this.shadows.update(t,s),this.heights.update(i),o.step(`scene`),this.gather?.begin(i),n.setRenderTarget(a),n.render(r,i),this.gather?.end(i),r.matrixWorldAutoUpdate=!0,this.finish(t)}finish(t){let{renderer:n,lit:r,timer:i}=this,a=e[t.quality],o=r.depthTexture;i.step(`ambient`);let s=!!this.gather;this.ambient.render(t,a,o,s);let{seen:c}=this.ambient;i.step(`reflections`);let l=this.mirror.render(t,a,r.texture);bt(this.compose,r.texture,o,c.texture,l);let[u,d]=this.spare;F(n,this.compose,u),i.step(`sky`);for(let e of this.passes){if(s&&e.idle?.(t))continue;let r={colour:u.texture,depth:o,seen:c.texture};e.render(n,r,d,t),[u,d]=[d,u]}i.step(`glow`);let{width:f,height:p}=r,m=n.toneMappingExposure,h=this.glow.render(u.texture,f,p,a.glow,m,s);i.step(`film`),this.gather?(this.develop.expose(t,u.texture,h,this.glow.tiny,d),this.gather.show(t,d.texture,o)):this.develop.render(t,u.texture,h,this.glow.tiny),i.stop()}dispose(){for(let e of this.passes)e.dispose();for(let e of[this.lit,...this.spare])e.dispose();this.gather?.dispose(),this.compose.dispose(),this.timer.dispose();let e=[this.shadows,this.heights,this.ambient,this.mirror,this.glow,this.develop];for(let t of[...e,this.casting,this.ahead])t.dispose()}},Vn=e=>Math.min(Math.max(e,0),1),Hn=(e,t,n)=>Vn((e-t)/(n-t));function Un(e=64){let t=new Uint8Array(e**3*4).fill(255),n=[4,8,16].map(e=>new Je(e,!1,7+e)),r=[5,10,20].map(e=>new Je(e,!1,70+e)),[i,a,o]=[new B(3,1),new B(6,2),new B(12,3)],s=(e,t,n,r)=>e[0].billow(t,n,r)*.6+e[1].billow(t,n,r)*.27+e[2].billow(t,n,r)*.13,c=(e,t,n,r)=>1-(1-e.billow(t,n,r))**2,l=(e,t,n)=>c(r[0],e,t,n)*.54+c(r[1],e,t,n)*.28+c(r[2],e,t,n)*.18,u=0;for(let r=0;r<e;r++)for(let c=0;c<e;c++)for(let d=0;d<e;d++){let f=d/e,p=c/e,m=r/e,[h,g,_]=[i.noise(f,p,m),a.noise(f,p,m),o.noise(f,p,m)],v=h*.6+g*.3+_*.15,y=s(n,f,p,m),b=y+(v*.5+.5)*(1-y)*.55;t[u]=Math.round(Hn(b,.42,.82)*255),t[u+1]=Math.round(Hn(l(f,p,m),.5,.92)*255);let[ee,te,x]=[f+g*.045,p+_*.03,m+h*.045],[ne,S]=[a.noise(ee+.41,te,x),o.noise(x,ee+.13,te+.29)],C=1-Math.abs(ne)*1.5-Math.abs(S)*1.1;t[u+2]=Math.round(Hn(C*.75+h*.35,.05,.75)*255),u+=4}return t}function Wn(e=Un()){let t=new i(e,64,64,64);return t.format=_,t.type=x,t.wrapS=t.wrapT=t.wrapR=C,t.minFilter=de,t.magFilter=S,t.generateMipmaps=!0,t.needsUpdate=!0,t}function Gn(e=Ye()){let t=new y(e,512,512,_);return t.wrapS=t.wrapT=C,t.minFilter=de,t.magFilter=S,t.generateMipmaps=!0,t.needsUpdate=!0,t}var V=636e4,H=646e4,U={earth:V,top:H,rayleigh:[5802e-9,13558e-9,331e-7],rayleighHeight:8e3,mie:27e-6,mieLoss:3e-5,mieHeight:1200,mieG:.78,ozone:[95e-8,26e-7,12e-8],ground:.25},Kn=.00465,qn=[128,48],Jn=[32,16],Yn=e=>Math.min(Math.max(e,0),1),Xn=(e,t,n)=>{let r=Yn((n-e)/(t-e));return r*r*(3-2*r)},Zn;function Qn(e,t){let n=Math.exp(-e/U.rayleighHeight),r=Math.exp(-e/U.mieHeight),i=Math.max(0,1-Math.abs(e-25e3)/15e3);for(let e=0;e<3;e++)t[e]=U.rayleigh[e]*n,t[4+e]=U.rayleigh[e]*n+U.mieLoss*r+U.ozone[e]*i;t[3]=U.mie*r}function $n(e,t){let n=e*e*(t*t-1)+V*V;return t<0&&n>=0?-e*t-Math.sqrt(n):-e*t+Math.sqrt(Math.max(e*e*(t*t-1)+H*H,0))}function er(){let[e,t]=qn,n=new Float32Array(e*t*4),r=new Float64Array(7),i=Math.sqrt(H*H-V*V);for(let a=0;a<t;a++){let o=i*a/(t-1),s=Math.sqrt(o*o+V*V);for(let t=0;t<e;t++){let c=H-s,l=c+t/(e-1)*(o+i-c),u=l===0?1:Yn(((H*H-s*s-l*l)/(2*s*l)+1)/2)*2-1,d=[0,0,0];for(let e=0;e<40;e++){let t=l*(e+.5)/40;Qn(Math.max(Math.sqrt(t*t+2*s*u*t+s*s)-V,0),r);for(let e=0;e<3;e++)d[e]+=r[4+e]*l/40}for(let r=0;r<3;r++)n[(a*e+t)*4+r]=Math.exp(-d[r]);n[(a*e+t)*4+3]=1}}return n}function tr(e,t,n,r,i,a){let o=Yn(r)*(t-1),s=Yn(i)*(n-1),c=Math.min(Math.floor(o),t-2),l=Math.min(Math.floor(s),n-2),[u,d]=[o-c,s-l],f=(l*t+c)*4;for(let n=0;n<3;n++)a[n]=(e[f+n]*(1-u)+e[f+4+n]*u)*(1-d)+(e[f+t*4+n]*(1-u)+e[f+t*4+4+n]*u)*d}function nr(e,t,n,r){let i=Math.sqrt(H*H-V*V),a=Math.sqrt(Math.max(t*t-V*V,0)),o=Math.max(-t*n+Math.sqrt(Math.max(t*t*(n*n-1)+H*H,0)),0),s=H-t;tr(e,...qn,(o-s)/Math.max(a+i-s,1),a/i,r);let c=Xn(-.00465,Kn,n- -Math.sqrt(Math.max(1-(V/t)**2,0)));for(let e=0;e<3;e++)r[e]*=c}var rr=e=>3/(16*Math.PI)*(1+e*e);function ir(e,t=U.mieG){let n=t*t;return 3/(8*Math.PI)*((1-n)*(1+e*e)/((2+n)*(1+n-2*t*e)**1.5))}function ar(e){let[t,n]=Jn,r=new Float32Array(t*n*4),i=new Float64Array(7),a=[0,0,0];for(let o=0;o<n;o++)for(let s=0;s<t;s++){let c=6360010+99980*(o/(n-1))**2,l=s/(t-1)*2-1,u=[0,0,0],d=[0,0,0];for(let t=0;t<32;t++){let n=1-2*(t+.5)/32,r=Math.sqrt(1-n*n)*Math.cos(t*2.399963),o=$n(c,n),s=[1,1,1];for(let t=0;t<12;t++){let f=o*(t+.5)/12,p=Math.sqrt(f*f+2*c*n*f+c*c);Qn(Math.max(p-V,0),i),nr(e,p,(c*l+f*(r*Math.sqrt(1-l*l)+n*l))/p,a);for(let e=0;e<3;e++){let t=Math.exp(-i[4+e]*o/12),n=(i[e]+i[3])/Math.max(i[4+e],1e-12)*(1-t)*s[e];u[e]+=n*a[e]/(4*Math.PI),d[e]+=n,s[e]*=t}}if(n<0&&c*c*(n*n-1)+V*V>=0){nr(e,6360001,l,a);for(let e=0;e<3;e++)u[e]+=s[e]*a[e]*Math.max(l,0)*U.ground/Math.PI}}for(let e=0;e<3;e++)r[(o*t+s)*4+e]=u[e]/32/(1-Math.min(d[e]/32,.98));r[(o*t+s)*4+3]=1}return r}function or(){if(Zn)return Zn;let e=er();return Zn={through:e,again:ar(e)},Zn}function sr(e,t,n){return nr(or().through,V+e,t,n),n}function cr(e,t,n,r=24){let{through:i,again:a}=or(),o=6360560,s=$n(o,e[1]),c=new Float64Array(7),l=[0,0,0],u=[0,0,0],d=[1,1,1],f=e[0]*t[0]+e[1]*t[1]+e[2]*t[2],[p,m]=[rr(f),ir(f)];n[0]=n[1]=n[2]=0;let h=0;for(let g=1;g<=r;g++){let _=s*(g/r)**2,v=(h+_)/2,y=_-h;h=_;let b=Math.sqrt(v*v+2*o*e[1]*v+o*o);Qn(Math.max(b-V,0),c);let ee=(o*t[1]+v*f)/b;nr(i,b,ee,l);let te=Math.sqrt(Yn((b-V-10)/99980));tr(a,...Jn,(ee+1)/2,te,u);for(let e=0;e<3;e++){let t=Math.exp(-c[4+e]*y),r=(c[e]*p+c[3]*m)*l[e]+(c[e]+c[3])*u[e];n[e]+=d[e]*r*(1-t)/Math.max(c[4+e],1e-12),d[e]*=t}}return n}var lr=256,ur=96,W=`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,dr=`
uniform sampler2D uSkyMap;
uniform vec3 uSunDir;
float hazePhase(float c, float g) {
	float g2 = g * g;
	return 0.1193662 * (1.0 - g2) * (1.0 + c * c) / ((2.0 + g2) * pow(1.0 + g2 - 2.0 * g * c, 1.5));
}
 
vec3 skyAt(vec3 dir, float g) {
	float up = sqrt(clamp(asin(clamp(dir.y, 0.0, 1.0)) / 1.5707963, 0.0, 1.0));
	vec2 at = vec2(atan(dir.z, dir.x) / 6.2831853, (up * 95.0 + 0.5) / 192.0);
	vec3 air = textureLod(uSkyMap, at, 0.0).rgb;
	vec3 haze = textureLod(uSkyMap, at + vec2(0.0, 0.5), 0.0).rgb;
	return air + haze * hazePhase(dot(dir, uSunDir), g);
}`,fr=`
varying vec2 vUv;
uniform sampler2D uThrough, uAgain;
uniform vec3 uSunDir, uMoonDir, uNightGlow, uGain;
uniform float uMoon;
const float EARTH = ${U.earth.toFixed(1)}, TOP = ${U.top.toFixed(1)};
const vec3 RAYLEIGH = vec3(${U.rayleigh.join(`, `)});
const vec3 OZONE = vec3(${U.ozone.join(`, `)});

vec3 through(float r, float mu) {
	float deep = sqrt(TOP * TOP - EARTH * EARTH);
	float rho = sqrt(max(r * r - EARTH * EARTH, 0.0));
	float d = max(-r * mu + sqrt(max(r * r * (mu * mu - 1.0) + TOP * TOP, 0.0)), 0.0);
	float least = TOP - r;
	vec2 at = clamp(vec2((d - least) / max(rho + deep - least, 1.0), rho / deep), 0.0, 1.0);
	vec2 size = vec2(${qn[0]}.0, ${qn[1]}.0);
	float edge = -sqrt(max(1.0 - EARTH * EARTH / (r * r), 0.0));
	return texture2D(uThrough, (at * (size - 1.0) + 0.5) / size).rgb
		* smoothstep(-0.00465, 0.00465, mu - edge);
}
vec3 again(float r, float mu) {
	vec2 at = clamp(vec2(mu * 0.5 + 0.5, sqrt(max((r - EARTH - 10.0) / (TOP - EARTH - 20.0), 0.0))),
		0.0, 1.0);
	vec2 size = vec2(${Jn[0]}.0, ${Jn[1]}.0);
	return texture2D(uAgain, (at * (size - 1.0) + 0.5) / size).rgb;
}
void main() {
	float haze = step(0.5, vUv.y);
	float row = clamp((fract(vUv.y * 2.0) * ${ur}.0 - 0.5) / 95.0, 0.0, 1.0);
	float up = row * row * 1.5707963, turn = vUv.x * 6.2831853;
	vec3 dir = vec3(cos(up) * cos(turn), sin(up), cos(up) * sin(turn));
	float r = EARTH + 560.0;
	float far = -r * dir.y + sqrt(r * r * (dir.y * dir.y - 1.0) + TOP * TOP);
	float toSun = dot(dir, uSunDir), toMoon = dot(dir, uMoonDir);
	vec3 seen = vec3(1.0), light = vec3(0.0);
	float from = 0.0;
	for (int i = 1; i <= 28; i++) {
		float s = float(i) / 28.0, to = far * s * s, t = 0.5 * (from + to), length_ = to - from;
		from = to;
		float here = sqrt(t * t + 2.0 * r * dir.y * t + r * r), high = max(here - EARTH, 0.0);
		vec3 air = RAYLEIGH * exp(-high / ${U.rayleighHeight.toFixed(1)});
		float dust = exp(-high / ${U.mieHeight.toFixed(1)});
		vec3 loss = air + ${U.mieLoss} * dust + OZONE * max(0.0, 1.0 - abs(high - 25000.0) / 15000.0);
		float muSun = (r * uSunDir.y + t * toSun) / here, muMoon = (r * uMoonDir.y + t * toMoon) / here;
		vec3 sun = through(here, muSun), moon = through(here, muMoon);
		vec3 part;
		if (haze > 0.5) part = ${U.mie} * dust * sun * uGain;
		else part = (air * 0.0596831 * (1.0 + toSun * toSun) * sun + (air + ${U.mie} * dust)
				* again(here, muSun)) * uGain
			+ (air * 0.0596831 * (1.0 + toMoon * toMoon) * moon
				+ ${U.mie} * dust * moon * 0.12 + (air + ${U.mie} * dust) * again(here, muMoon)) * uMoon;
		vec3 kept = exp(-loss * length_);
		light += seen * part * (1.0 - kept) / max(loss, vec3(1e-12));
		seen *= kept;
	}
	
	if (haze < 0.5) light += uNightGlow * (vec3(0.1, 0.17, 0.34) + 0.9 * exp(-up * 5.0));
	gl_FragColor = vec4(min(light, vec3(6e4)), 1.0);
}`;function pr(e,[t,n]){let r=new Uint16Array(e.length);for(let t=0;t<e.length;t++)r[t]=o.toHalfFloat(e[t]);let i=new y(r,t,n,_,u);return i.minFilter=i.magFilter=S,i.needsUpdate=!0,i}var mr=class{target=new w(lr,192,{type:u,minFilter:S,magFilter:S,wrapS:C,depthBuffer:!1});quad;material;drawn=new Float64Array(4).fill(NaN);now=new Float64Array(4);constructor(){let{through:e,again:n}=or();this.material=new T({uniforms:{uThrough:{value:pr(e,qn)},uAgain:{value:pr(n,Jn)},uSunDir:O.uSunDir,uMoonDir:O.uMoonDir,uGain:{value:new t},uMoon:{value:0},uNightGlow:{value:new t}},vertexShader:W,fragmentShader:fr,depthTest:!1,depthWrite:!1}),this.quad=new L(this.material),O.uSkyMap.value=this.target.texture}update(e,t,n,r){let{uSunDir:i,uMoonDir:a}=O,{now:o,drawn:s}=this;o[0]=i.value.y,o[1]=t[2],o[2]=n*(1+a.value.y),o[3]=r;let c=!0;for(let e=0;e<4;e++)c&&=Math.abs(o[e]-s[e])<=2e-4*Math.abs(o[e]);if(c)return!1;s.set(o);let l=this.material.uniforms;l.uGain.value.set(...t),l.uMoon.value=n*3,l.uNightGlow.value.set(1,.72,.5).multiplyScalar(r);let u=e.getRenderTarget();return e.setRenderTarget(this.target),this.quad.render(e),e.setRenderTarget(u),!0}dispose(){this.target.dispose(),this.material.uniforms.uThrough.value.dispose(),this.material.uniforms.uAgain.value.dispose(),this.material.dispose(),this.quad.dispose()}},hr=160,gr=20,_r=3600,vr=4,yr=`
uniform highp sampler3D uCloudLight;
vec2 lossAt(vec3 p) {
	vec3 at = vec3((p.xz - uDrift) / ${z.toFixed(1)}, (p.y - uSlab.x) / (uSlab.y - uSlab.x));
	vec2 kept = textureLod(uCloudLight, at, 0.0).rg;
	return ${vr.toFixed(1)} * kept / (1.004 - kept) * step(at.z, 1.0);
}`,br=`
varying vec2 vUv;
${Ze}
uniform vec3 uLightDir;
uniform float uLevel;
float along(vec3 from, vec3 dir, float reach, float steps) {
	float left = max((dir.y > 0.0 ? uSlab.y - from.y : from.y - uSlab.x) / max(abs(dir.y), 1e-3), 0.0);
	float way = min(left, reach), last = 0.0, sum = 0.0;
	for (float i = 1.0; i <= steps; i++) {
		float s = i / steps, to = way * s * (0.35 + 0.65 * s);
		sum += cloudAt(from + dir * (last + to) * 0.5, 1.0, false, 1.0) * (to - last);
		last = to;
	}
	return sum * uStuff.y;
}
void main() {
	vec3 p = vec3(vUv.x * ${z.toFixed(1)}, mix(uSlab.x, uSlab.y, uLevel), vUv.y * ${z.toFixed(1)});
	vec2 loss = vec2(
		along(p, uLightDir, ${_r.toFixed(1)}, 10.0),
		along(p, vec3(0.0, 1.0, 0.0), ${_r.toFixed(1)}, 6.0)
	);
	gl_FragColor = vec4(loss / (loss + ${vr.toFixed(1)}), 0.0, 1.0);
}`,xr=class{target=new he(hr,hr,gr,{type:x,format:ce,minFilter:S,magFilter:S,wrapS:C,wrapT:C,depthBuffer:!1});material=new T({uniforms:{...A,uDrift:{value:new g},uRise:{value:0},uLightDir:O.uLightDir,uLevel:{value:0}},vertexShader:W,fragmentShader:br,depthTest:!1,depthWrite:!1});quad=new L(this.material);drawn=new Float64Array(8).fill(NaN);now=new Float64Array(8);constructor(){A.uCloudLight.value=this.target.texture}update(e,t){let{now:n,drawn:r}=this,{x:i,y:a,z:o}=O.uLightDir.value;n[0]=i,n[1]=a,n[2]=o,n[3]=t.cover*2,n[4]=t.base/500,n[5]=t.top/500,n[6]=t.dense*20,n[7]=t.broad+t.cell;let s=!0;for(let e=0;e<8;e++)s&&=Math.abs(n[e]-r[e])<.012;if(s)return;r.set(n);let c=e.getRenderTarget(),l=e.autoClear;e.autoClear=!1;for(let t=0;t<gr;t++)this.material.uniforms.uLevel.value=(t+.5)/gr,e.setRenderTarget(this.target,t),this.quad.render(e);e.autoClear=l,e.setRenderTarget(c)}dispose(){A.uCloudLight.value=null,this.target.dispose(),this.material.dispose(),this.quad.dispose()}},Sr=1200,Cr=.12,wr=.94,Tr=.5,Er=1.55,Dr=36,Or=768,kr=`
varying vec2 vUv;
${Ze}
uniform vec3 uLightDir;
void main() {
	vec2 lean = uLightDir.xz / max(uLightDir.y, ${Cr});
	lean *= min(1.0, ${Er} / max(length(lean), 1e-4));
	float step_ = (uSlab.y - uSlab.x) / ${Dr}.0, sum = 0.0;
	for (int i = 0; i < ${Dr}; i++) {
		float y = uSlab.x + (float(i) + 0.5) * step_;
		vec2 at = vUv * ${z.toFixed(1)} + lean * (y - ${Sr.toFixed(1)});
		sum += cloudAt(vec3(at.x, y, at.y), 0.0, true, 1.0);
	}
	float loss = sum * step_ * length(vec3(lean, 1.0)) * uStuff.y;
	gl_FragColor = vec4(${wr} * (1.0 - exp(-loss * ${Tr})), 0.0, 0.0, 1.0);
}`,Ar=class{target=new w(Or,Or,{type:x,format:ge,minFilter:S,magFilter:S,wrapS:C,wrapT:C,depthBuffer:!1});material=new T({uniforms:{...A,uDrift:{value:new g},uLightDir:O.uLightDir},vertexShader:W,fragmentShader:kr,depthTest:!1,depthWrite:!1});quad=new L(this.material);drawn=new Float64Array(6).fill(NaN);now=new Float64Array(6);update(e,t,n){let{now:r,drawn:i}=this,{x:a,y:o,z:s}=O.uLightDir.value;r[0]=a/Math.max(o,Cr),r[1]=s/Math.max(o,Cr),r[2]=t.cover*2,r[3]=n.base/1e3,r[4]=n.top/1e3,r[5]=n.dense*10;let c=!0;for(let e=0;e<6;e++)c&&=Math.abs(r[e]-i[e])<.008;if(c)return;i.set(r);let l=e.getRenderTarget();e.setRenderTarget(this.target),this.quad.render(e),e.setRenderTarget(l)}dispose(){this.target.dispose(),this.material.dispose(),this.quad.dispose()}},jr=`
${dr}
uniform vec3 uThick, uGrey, uShine, uLightDir;
uniform float uLid;
 
float layer(float from, float rise, float way, float scale) {
	float here = exp(-max(from, 0.0) / scale), k = rise / scale;
	if (abs(k * way) < 1e-3) return here * way;
	return here * (1.0 - exp(-clamp(k * way, -60.0, 60.0))) / k;
}
 
vec4 lossOf(vec3 eye, vec3 dir, float way) {
	vec3 clear = vec3(${U.rayleigh.join(`, `)}) * layer(eye.y, dir.y, way, 8000.0)
		+ ${U.mieLoss} * layer(eye.y, dir.y, way, 1200.0);
	
	float much = mix(uThick.x, 0.75, smoothstep(0.1, 0.7, -dir.y));
	return vec4(clear * much, uThick.y * layer(eye.y, dir.y, way, uThick.z));
}
 
vec3 behindClouds(vec3 dir) {
	float day = smoothstep(-0.1, 0.15, uSunDir.y), noon = smoothstep(0.1, 0.45, uSunDir.y);
	float low = noon * (1.0 - smoothstep(0.0, 0.4, dir.y));
	vec3 at = normalize(vec3(dir.x, dir.y + 0.08 * low, dir.z));
	return skyAt(at, 0.78) * mix(1.0, 0.6 - 0.1 * low, day);
}
 
vec3 airLight(vec3 dir) {
	vec3 level = normalize(vec3(dir.x, max(dir.y, 0.006), dir.z));
	return mix(skyAt(level, 0.55), uGrey, uLid);
}
vec3 fogLight(vec3 dir) {
	float c = dot(dir, uLightDir);
	return mix(airLight(dir), uGrey, 0.75) + uShine * (hazePhase(c, 0.75) * 0.7 + hazePhase(c, 0.2) * 0.3);
}
 
vec3 throughAir(vec3 behind, vec3 eye, vec3 dir, float way) {
	vec4 loss = lossOf(eye, dir, way);
	vec3 all = loss.rgb + loss.w;
	vec3 light = (airLight(dir) * loss.rgb + fogLight(dir) * loss.w) / max(all, vec3(1e-7));
	return mix(light, behind, exp(-all));
}
 
vec3 throughFog(vec3 behind, vec3 eye, vec3 dir, float way) {
	return mix(fogLight(dir), behind, exp(-uThick.y * layer(eye.y, dir.y, way, uThick.z)));
}
`,Mr=Math.PI/180,Nr=-18,Pr=.5,Fr=13,Ir=10,Lr=-13,Rr=[.4,1,1.08],zr=()=>({sun:[0,0,0],low:[0,0,0],high:[0,0,0],sky:[0,0,0],gain:0,skyGain:[0,0,0],hold:1}),Br=(e,t=0)=>.2126*e[t]+.7152*e[t+1]+.0722*e[t+2],Vr;function Hr(e,t){let n=[Math.cos(e*Mr),Math.sin(e*Mr),0],r=[0,0,0],i=[0,0,0],[a,o]=[5,6];t[0]=t[1]=t[2]=0;for(let e=0;e<a;e++)for(let s=0;s<o;s++){let c=Math.sqrt((e+.5)/a),l=Math.sqrt(1-c*c),u=(s+.5)/o*Math.PI;r[0]=l*Math.cos(u),r[1]=c,r[2]=l*Math.sin(u),cr(r,n,i,12);for(let e=0;e<3;e++)t[e]+=i[e]*Math.PI/(a*o)}}function Ur(){let e=new Float64Array(2249),t=[0,0,0],n=0;for(let r=172;r>=0;r--){let i=Nr+r*Pr,a=Math.sin(i*Mr),o=r*Fr;[0,1e3,2600].forEach((n,r)=>{sr(n||560,a,t),e.set(t,o+r*3)}),Hr(i,t),e.set(t,o+9);let s=.6*Br(e,o)+Br(e,o+9);n||=s;let c=Math.min(Math.max((i-Lr)/5,0),1);e[o+12]=Ir*(s/n)**-.64*c*c*(3-2*c)}return e}var Wr=.62,Gr=.85;function Kr(e,t){if(!e[1])return;let[n,r]=[e[0]/e[1],e[2]/e[1]],i=Math.max(n*r**Wr,1)**(Gr/2.62),a=Br(e)/Br([e[0]/i,e[1]*i,e[2]]),o=[a/i,a*i,a];for(let n=0;n<3;n++)e[n]*=o[n],t[n]*=o[n]}function qr(e,t){Vr??=Ur();let n=Math.min(Math.max((e-Nr)/Pr,0),171.999),r=Math.floor(n),i=n-r,a=r*Fr,o=e=>{let[t,n]=[Vr[a+e],Vr[a+Fr+e]];return t>0&&n>0?t**(1-i)*n**i:t*(1-i)+n*i},s=o(12),c=Math.min(Math.max(e/25,0),1),l=c*c*(3-2*c),u=1+1.7999999999999998*l;t.gain=s,t.hold=1-.52*l;let d=Math.min(Math.max((1-e)/7,0),1);for(let e=0;e<3;e++)t.sun[e]=o(e)*s*t.hold,t.low[e]=o(3+e)*s,t.high[e]=o(6+e)*s,t.skyGain[e]=s*u*(1+(Rr[e]-1)*d),t.sky[e]=o(9+e)*t.skyGain[e];return Kr(t.sky,t.skyGain),t}var Jr=512,G=52e3,Yr=9e3,Xr=24,K=[.94,-.34],Zr=`
uniform sampler2D uVeil;
 
uniform vec4 uVeils;
uniform vec3 uVeilLight;
 
float trailAt(vec2 at, vec2 from, float turn, float wide, float rough) {
	vec2 to = at - from;
	to -= ${G.toFixed(1)} * floor(to / ${G.toFixed(1)} + 0.5);
	float along = dot(to, vec2(cos(turn), sin(turn))), off = dot(to, vec2(-sin(turn), cos(turn)));
	wide *= 0.75 + 0.6 * rough;
	off += (rough - 0.5) * wide * 1.4;
	float ends = smoothstep(26000.0, 15000.0, abs(along));
	return exp(-off * off / (wide * wide)) * ends * smoothstep(-0.25, 0.6, rough);
}
 
vec4 veilAlong(vec3 dir) {
	if (uVeils.x + uVeils.y <= 0.0 || dir.y < 0.012) return vec4(0.0, 0.0, 0.0, 1.0);
	
	float up = 6371000.0 * dir.y;
	float t = sqrt(up * up + 2.0 * 6371000.0 * ${Yr}.0) - up;
	vec2 at = dir.xz * t - uVeils.zw;
	vec2 turned = vec2(at.x * ${K[0]} + at.y * ${K[1]}, at.y * ${K[0]} - at.x * ${K[1]});
	float lod = log2(max(t * uStuff.w / max(dir.y, 0.1) / ${(G/Jr).toFixed(1)}, 0.2));
	vec2 wide = textureLod(uVeil, turned / ${G.toFixed(1)}, lod).rg;
	vec2 fine = textureLod(uVeil, turned / ${G.toFixed(1)} * 5.0 + 0.37, lod + 2.3).rg;
	
	float ice = wide.g * (0.45 * wide.g + 0.5 * smoothstep(0.1, 1.05, wide.r * 0.85 + fine.r * 0.2)) * uVeils.x;
	float trails = trailAt(turned, vec2(-3000.0, 5200.0), 0.5, 420.0, fine.r)
		+ trailAt(turned, vec2(6000.0, -9000.0), 0.72, 900.0, fine.r) * 0.6
		+ trailAt(turned, vec2(-9000.0, -3000.0), 2.3, 190.0, 0.4 + 0.25 * fine.r) * 0.8;
	float loss = (ice * 0.55 + trails * uVeils.y * 0.3) * smoothstep(0.012, 0.09, dir.y);
	float kept = exp(-loss * min(1.0 / max(dir.y, 0.2), 3.0));
	float ahead = dot(dir, uLightDir);
	
	vec3 light = uVeilLight * (0.15 + 0.25 * lobe(ahead, 0.72)) + uFill * 0.7;
	return vec4(light * (1.0 - kept), kept);
}`;function Qr(e=Jr){let[t,n,r]=[new B(6,51),new B(3,52),new B(4,53)],[i,a,o]=[new B(12,54),new B(24,55),new B(48,56)],s=new Uint8Array(e*e*2),c=(e,t,n)=>Math.min(Math.max((e-t)/(n-t),0),1);for(let l=0,u=0;l<e;l++)for(let d=0;d<e;d++){let[f,p]=[d/e,l/e],[m,h]=[n.noise(f,p,.3),n.noise(f,p,.8)],[g,_]=[f+h*.03,p+m*.06+t.noise(f,p,.1)*.016],v=t.noise(g,_*3,.5)*.55+i.noise(g,_*6,.5)*.5+a.noise(g,_*8,.5)*.3+o.noise(g,_*7,.5)*.16;s[u++]=Math.round(c(v,-.42,.62)*255);let y=c(r.noise(f,p,.4)+m*.5+t.noise(f,p,.9)*.4,-.05,.75);s[u++]=Math.round(y*y*(3-2*y)*255)}return s}var $r=class{texture=new y(Qr(),Jr,Jr,ce,x);day=zr();high=[0,0,0];seen=NaN;constructor(){let{texture:e}=this;e.wrapS=e.wrapT=C,e.minFilter=de,e.magFilter=S,e.generateMipmaps=!0,e.needsUpdate=!0,A.uVeil.value=e}set(e,t){let n=Math.max(1-e.rain*3-e.fog*1.2-e.snowfall*2,0),{value:r}=A.uVeils;r.x=n*(.2+.2*Math.min(e.cover*2,1)),r.y=n*.65,t!==this.seen&&sr(Yr,Math.sin(t*Math.PI/180),this.high),this.seen=t;let{gain:i}=qr(t,this.day),[a,o,s]=this.high,c=A.uVeilLight.value.setRGB(a*i,o*i,s*i);t<-2.5&&c.add(O.uLow.value)}drift(e){let t=Xr*e%G;A.uVeils.value.z=K[0]*t,A.uVeils.value.w=K[1]*t}dispose(){this.texture.dispose(),A.uVeil.value=null}},q={much:.68,near:.6,deep:.15,sky:.1,open:.6,lost:.13,ground:1.3},ei=`
${jr}
${Ze}
uniform vec3 uLow, uHigh, uFill, uBounce;
uniform vec4 uFlash;
 
uniform float uHeld;
uniform float uRain, uNightly;

float lobe(float c, float g) {
	return 0.0795775 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
}
${yr}
${Zr}
 
vec3 glowAt(vec3 p, float d, float lod, float ahead, bool fine) {
	float h = clamp((p.y - uSlab.x) / (uSlab.y - uSlab.x), 0.0, 1.0);
	
	
	vec2 far = lossAt(p + uLightDir * 80.0);
	float shade = far.x + uStuff.y * (cloudAt(p + uLightDir * 16.0, lod, fine, 1.0) * 45.0
		+ cloudAt(p + uLightDir * 55.0, lod + 1.0, false, 1.0) * 50.0);
	
	
	
	float low = mix(0.35, 1.0, smoothstep(0.0, 0.25, uLightDir.y));
	float straight = (lobe(ahead, 0.85) * 0.4 + lobe(ahead, 0.5) * 0.5 + lobe(ahead, -0.15) * 0.3) * exp(-shade);
	float round_ = 0.0795775 * 2.9 * (${q.much} * exp(-${q.near} * shade)
		+ ${1-q.much} * low / (1.0 + ${q.deep} * shade));
	round_ *= 1.0 - 0.45 * exp(-shade - d * 6.0) * (0.5 - 0.5 * ahead);
	
	round_ *= 1.0 + 3.0 * pow(max(ahead, 0.0), 8.0);
	vec3 light = mix(uLow, uHigh, h) * (straight + round_) * uHeld;
	
	float open_ = 1.0 / (1.0 + mix(${q.lost}, 0.3, uLid) * far.y);
	
	vec3 fill = mix(uFill, vec3(dot(uFill, vec3(0.2126, 0.7152, 0.0722))), mix(0.6, 0.55, uLid));
	float ground = mix(0.7, ${q.ground}, smoothstep(0.05, 0.4, uSunDir.y) * (1.0 - uLid));
	
	vec3 below = uBounce * mix(vec3(1.0), vec3(1.3, 0.97, 0.65), uNightly * (0.4 + 0.6 * uLid));
	light += fill * (${q.sky} + ${q.open} * open_) + below * ground * (1.0 - h) * (1.0 - h) * (1.0 - 0.6 * d);
	vec3 off = p - uFlash.xyz;
	return light + uFlash.w * vec3(0.72, 0.84, 1.0) / (0.12 + dot(off, off) / 1.1e6);
}
 
vec4 heapsAlong(vec3 eye, vec3 dir, float most, float start, int steps, out float way) {
	way = 0.0;
	float y = abs(dir.y) < 1e-4 ? 1e-4 : dir.y;
	float a = (uSlab.x - eye.y) / y, b = (uSlab.y - eye.y) / y;
	
	float reach = eye.y > uSlab.x ? 22000.0 : 9000.0 * (1.0 + uCell);
	float near = max(min(a, b), 0.0), far = min(max(a, b), min(most, near + reach));
	if (far <= near || near > 34000.0) return vec4(0.0, 0.0, 0.0, 1.0);
	float ahead = dot(dir, uLightDir);
	float stride = (far - near) / 30.0;
	float t = near + stride * start, seen = 1.0, weight = 0.0, last = near;
	vec3 light = vec3(0.0), glow = vec3(0.0);
	
	float due = 1.0;
	
	float rough = 128.0 / float(steps + 32);
	int calm = 0;
	bool inside = false;
	
	float until = 0.0;
	for (int i = 0; i < 160; i++) {
		if (i >= steps || t >= far || seen < 0.04) break;
		vec3 p = eye + dir * t;
		float lod = log2(max(t, 1.0) * uStuff.w / 47.0);
		
		bool fine = inside && seen > 0.65;
		float d = cloudAt(p, lod, fine, laneAt(p));
		
		
		float hurry = i * 3 > steps * 2 ? 3.0 : 1.0;
		float part = min(stride, (29.0 + t * 0.0072) * rough
			* (2.0 - seen) * (1.0 + 0.6 * uSlab.w) * hurry);
		if (!inside) {
			if (d <= 0.0) { last = t; t += stride; continue; }
			inside = true;
			calm = 0;
			until = t;
			t = max(last, t - stride) + part * start;
			continue;
		}
		if (t < until) part *= rough > 1.0 ? 0.45 : 0.25;
		else if (d * uStuff.y * part > 0.4 + uSlab.w && seen > 0.9) {
			until = t;
			t -= part * (0.8 - 0.2 * start);
			continue;
		}
		if (d > 0.0) {
			calm = 0;
			part = min(part, max(0.88 * rough / (d * uStuff.y), 5.0) * hurry);
			float kept = exp(-d * uStuff.y * part);
			float gain = seen * (1.0 - kept);
			due += gain;
			if (due > 0.16) {
				glow = glowAt(p, d, lod, ahead, fine);
				due = 0.0;
			}
			light += gain * glow;
			way += gain * t;
			weight += gain;
			seen *= kept;
		} else if (++calm > 4) {
			inside = false;
			last = t;
		}
		t += part;
	}
	if (weight <= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
	way /= weight;
	seen = seen < 0.05 ? 0.0 : seen;
	
	
	vec3 haze = mix(behindClouds(normalize(vec3(dir.x, max(dir.y, 0.006), dir.z))), uGrey, uLid);
	vec3 body = mix(haze, light / weight, exp(-lossOf(eye, dir, way * 0.55).rgb));
	seen = mix(seen, 1.0, smoothstep(24000.0, 34000.0, near));
	return vec4(body * (1.0 - seen), seen);
}
 
float rainAlong(vec3 eye, vec3 dir, float most) {
	if (uRain <= 0.0 || eye.y > uSlab.x) return 0.0;
	float reach = min(min(most, (uSlab.x - eye.y) / max(dir.y, 0.03)), 12000.0), last = 400.0, sum = 0.0;
	for (float i = 1.0; i < 7.0; i++) {
		float t = max(reach * i * i / 36.0, last);
		vec3 p = eye + dir * 0.5 * (last + t);
		
		vec2 at = p.xz - uDrift + vec2(0.52, 0.31) * (uSlab.x - p.y);
		sum += smoothstep(0.5, 1.0, textureLod(uCloudMap, at / ${z.toFixed(1)}, 0.0).b) * (t - last);
		last = t;
	}
	return sum * uRain * 4e-4;
}
 
vec4 cloudsAlong(vec3 eye, vec3 dir, float most, float start, int steps, out float way) {
	vec4 all = heapsAlong(eye, dir, most, start, steps, way);
	if (all.a > 0.0 && most >= 60000.0) {
		vec4 veil = veilAlong(dir);
		all = vec4(all.rgb + all.a * veil.rgb, all.a * veil.a);
	}
	float kept = exp(-rainAlong(eye, dir, most));
	return vec4(mix(uGrey * 0.5, all.rgb, kept), all.a * kept);
}
`,ti=`
varying vec2 vUv;
uniform mat4 uRay;
uniform vec3 uEye;
uniform highp sampler2D uDepth;
uniform float uFront, uRound;
uniform int uSteps;
${ei}
void main() {
	vec2 at = vUv * 2.0 - 1.0;
	vec4 there = uRay * vec4(at, 1.0, 1.0);
	vec3 dir = normalize(there.xyz);
	float most = 60000.0;
	if (uFront > 0.5) {
		float deep = textureLod(uDepth, vUv, 0.0).r;
		vec4 hit = uRay * vec4(at, deep * 2.0 - 1.0, 1.0);
		if (deep < 1.0) most = length(hit.xyz / hit.w);
		else if (dir.y < 0.0) most = -uEye.y / dir.y;
	} else if (dir.y < 0.004) {
		gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
		return;
	}
	
	float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))
		+ uRound * 0.61803399);
	float way;
	gl_FragColor = cloudsAlong(uEye, dir, most, start, uSteps, way);
}`,ni=`
varying vec2 vUv;
uniform sampler2D uNew, uOld;
uniform vec2 uTexel;
uniform mat4 uRay, uWas;
uniform vec3 uEye, uShift;
uniform vec4 uSlab;
uniform float uKeep;
void main() {
	vec4 here = texture2D(uNew, vUv), low = here, high = here, soft = here * 0.25;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		if (i == 0 && j == 0) continue;
		vec4 near = texture2D(uNew, vUv + vec2(i, j) * uTexel);
		low = min(low, near);
		high = max(high, near);
		soft += near * (i == 0 || j == 0 ? 0.125 : 0.0625);
	}
	
	gl_FragColor = mix(here, soft, 0.5);
	if (uKeep <= 0.0) return;
	vec3 dir = normalize((uRay * vec4(vUv * 2.0 - 1.0, 1.0, 1.0)).xyz);
	float way = uEye.y < uSlab.x ? (uSlab.x + 250.0 - uEye.y) / max(dir.y, 0.03) : 1500.0;
	vec4 was = uWas * vec4(uEye + dir * way - uShift, 1.0);
	vec2 at = was.xy / was.w * 0.5 + 0.5;
	if (was.w <= 0.0 || any(lessThan(at, vec2(0.0))) || any(greaterThan(at, vec2(1.0)))) return;
	gl_FragColor = mix(mix(here, soft, 0.25), clamp(texture2D(uOld, at), low, high), uKeep);
}`,ri=()=>new w(4,4,{type:u,minFilter:S,magFilter:S,depthBuffer:!1}),ii=(e,t)=>new L(new T({uniforms:t,vertexShader:W,fragmentShader:e,depthTest:!1,depthWrite:!1})),ai=e=>5+e*1.2,oi=4,si=1.3,ci=class{front=!1;field={};shadow=new Ar;light=new xr;veil=new $r;raw=ri();kept=[ri(),ri()];own={uDepth:{value:null},uFront:{value:0},uRound:{value:0},uSteps:{value:64},uNew:{value:this.raw.texture},uOld:{value:null},uTexel:{value:new g},uWas:{value:new fe},uShift:{value:new t},uKeep:{value:0}};look=ii(ti,{...O,...A,...k,...this.own});smooth=ii(ni,{...O,...A,...k,...this.own});was=new fe;moved=new g;last=NaN;share=2;full=new g(4,4);constructor(){A.uCloudBlock.value=Wn(),A.uCloudMap.value=Gn(),E.uClouds.value=this.shadow.target.texture,E.uCloudSpan.value=z}size(e,t){this.full.set(e,t);let[n,r]=[Math.ceil(e/this.share),Math.ceil(t/this.share)];for(let e of[this.raw,...this.kept])e.setSize(n,r);this.own.uTexel.value.set(1/n,1/r),this.last=NaN}update(e,t){let{air:n,camera:r,sun:i}=t,a=t.quality===`low`?3:2;a!==this.share&&(this.share=a,this.size(this.full.x,this.full.y));let o=this.make(e,n,i.altitude),s=2*Math.tan(r.fov*Math.PI/360)/this.raw.height;A.uStuff.value.set(o.soft,o.dense,o.bite,s),this.drift(t),this.shadow.update(e,n,o),E.uCloudAt.value.copy(A.uDrift.value).multiplyScalar(-1),E.uCloudDark.value=Math.min(Math.max((i.altitude+1)/7,0),1),this.front=r.position.y>o.base-80,this.own.uFront.value=+!!this.front,this.lane(t),this.front||this.draw(e,t,null)}make(e,t,n){let r=Xe(t,this.field);return A.uSlab.value.set(r.base,r.top,r.cover,r.broad),A.uStuff.value.set(r.soft,r.dense,r.bite,.012),A.uCell.value=r.cell,r.skin+=130*Math.min(Math.max((-1-n)/4,0),1),A.uSkin.value=r.skin,A.uRain.value=Math.min(Math.max((t.rain-.2)/.8,0),1),this.light.update(e,r),this.veil.set(t,n),r}lane({camera:e,look:t}){let{x:n,y:r,z:i}=e.position,a=Math.max(r-t.y,Math.hypot(t.x-n,t.z-i)*.5,1);A.uLane.value.set(n,i,(t.x-n)/a,(t.z-i)/a),A.uLaneHigh.value=this.front?r:0}drift({time:e,dt:t,air:n}){let{value:r}=A.uDrift,i=ai(n.wind),[a,o]=n.windTo,s=t>0&&Math.abs(e-this.last-t)<.02;s?this.moved.set(a,o).multiplyScalar(i*t):r.set(a,o).multiplyScalar(i*e),s&&r.add(this.moved),r.x%=z,r.y%=z,s||this.moved.set(0,0),this.own.uKeep.value=s?.86:0,A.uRise.value=si*e%4e3,this.veil.drift(e),this.last=e}draw(e,t,n){let{own:r,kept:i}=this,{camera:a}=t,o=r.uKeep.value>0;r.uDepth.value=n,r.uShift.value.set(this.moved.x,0,this.moved.y),r.uWas.value.copy(this.was);let s=e.getRenderTarget();this.was.multiplyMatrices(a.projectionMatrix,a.matrixWorldInverse);for(let n=0;n<(o?1:oi);n++)r.uRound.value=o?Math.floor(t.time*60)%64:n,o||(r.uKeep.value=n/(n+1),r.uShift.value.set(0,0,0),r.uWas.value.copy(this.was)),r.uOld.value=i[0].texture,e.setRenderTarget(this.raw),this.look.render(e),e.setRenderTarget(i[1]),this.smooth.render(e),i.reverse();e.setRenderTarget(s),O.uCloudView.value=i[0].texture}hide(){this.front=!1,this.last=NaN,O.uCloudView.value=null,E.uCloudDark.value=0}dispose(){for(let e of[this.shadow,this.light,this.veil])e.dispose();for(let e of[this.raw,...this.kept])e.dispose();A.uCloudBlock.value?.dispose(),A.uCloudMap.value?.dispose();for(let e of[this.look,this.smooth])e.material.dispose(),e.dispose()}},li=[[`Hochstaufen`,12.8483,47.755,1771],[`Watzmann`,12.9222,47.5547,2713],[`Hochfelln`,12.5617,47.7625,1674],[`Kampenwand`,12.3622,47.7558,1669],[`Geigelstein`,12.3347,47.7044,1808],[`Wilder Kaiser`,12.3022,47.5633,2344],[`Wendelstein`,12.0122,47.7008,1838],[`Rotwand`,11.9344,47.6503,1884],[`Hinteres Sonnwendjoch`,11.9417,47.5925,1986],[`Risserkogel`,11.8133,47.6472,1826],[`Wallberg`,11.7936,47.6628,1722],[`Guffert`,11.7897,47.5456,2194],[`Rofanspitze`,11.7894,47.4617,2259],[`Rossstein`,11.6856,47.6358,1698],[`Brauneck`,11.5247,47.6639,1555],[`Schafreuter`,11.4889,47.5108,2102],[`Benediktenwand`,11.4661,47.6531,1801],[`Birkkarspitze`,11.4375,47.4114,2749],[`Jochberg`,11.3742,47.6172,1565],[`Herzogstand`,11.3119,47.6142,1731],[`Heimgarten`,11.2844,47.6081,1790],[`Westliche Karwendelspitze`,11.2967,47.4406,2385],[`Krottenkopf`,11.1953,47.5414,2086],[`Dreitorspitze`,11.1222,47.3986,2682],[`Alpspitze`,11.0497,47.4294,2628],[`Zugspitze`,10.9853,47.4211,2962],[`Kreuzspitze`,10.9172,47.5253,2185],[`Hochplatte`,10.8406,47.5517,2082],[`Säuling`,10.7547,47.5347,2047],[`Hochvogel`,10.4372,47.38,2592]],ui=520,di=6371e3*1.15,fi=2048,pi=[112,236];function mi([e,t,n,r]){let i=(t-j.lon)*111320*Math.cos((n+j.lat)/2*Math.PI/180),a=-Ee(j.lon,n)[1],o=Math.hypot(i,a),s=Math.atan((r-ui-o*o/(2*di))/o);return{name:e,bearing:(Math.atan2(i,a)*180/Math.PI+360)%360,away:o,rise:s*180/Math.PI}}var hi=e=>{let t=Math.sin(e*127.1)*43758.5453;return t-Math.floor(t)},gi=e=>{let t=0;for(let n=0,r=.5,i=2.1;n<5;n++,r/=2,i*=2.2){let a=e*i,o=a-Math.floor(a);t+=r*((hi(Math.floor(a)+n*57)*(1-o)+hi(Math.floor(a+1)+n*57)*o)*2-1)}return t};function _i(e=fi){let t=new Float32Array(e*4),n=li.map(mi),[r,i]=pi;for(let a=0;a<e;a++){let o=r+(i-r)*(a+.5)/e,s=gi(o);for(let e of[!0,!1]){let c=0,l=60;for(let t of n){if(t.away>72e3!==e)continue;let n=Math.abs(o-t.bearing),r=t.rise*(.3*Math.exp(-((n*1.1)**1.4))+.7*Math.exp(-((n/7)**2)));r<=c||(c=r,l=t.away/1e3)}let u=Math.min(o-r,i-o,8)/8,d=a*4+(e?0:2);t[d]=Math.max(c*(1+.3*s)*u,0),t[d+1]=l}}return t}function vi(){let e=new y(_i(),fi,1);return e.format=_,e.type=d,e.minFilter=e.magFilter=v,e.needsUpdate=!0,e}var yi=`
uniform highp sampler2D uAlps;
vec2 alpsAt(float column, bool far) {
	float x = column * ${fi}.0 - 0.5, f = fract(x);
	vec4 a = texelFetch(uAlps, ivec2(clamp(int(floor(x)), 0, 2047), 0), 0);
	vec4 b = texelFetch(uAlps, ivec2(clamp(int(floor(x)) + 1, 0, 2047), 0), 0);
	vec4 m = mix(a, b, f);
	return far ? m.xy : m.zw;
}
vec3 withAlps(vec3 behind, vec3 dir, vec3 lit, float clear) {
	if (dir.y > 0.03 || dir.y < -0.004 || clear <= 0.0) return behind;
	float bearing = degrees(atan(dir.x, -dir.z));
	if (bearing < 0.0) bearing += 360.0;
	float column = (bearing - ${pi[0]}.0) / ${pi[1]-pi[0]}.0;
	if (column <= 0.0 || column >= 1.0) return behind;
	float up = degrees(asin(dir.y)), soft = max(fwidth(up), 0.002);
	for (int i = 0; i < 2; i++) {
		vec2 ridge = alpsAt(column, i == 0);
		float inside = smoothstep(-soft, soft, ridge.x - up) * clear;
		
		float high = clamp(up / max(ridge.x, 0.05), 0.0, 1.0);
		float snow = smoothstep(0.55, 0.95, high + 0.25 * (fract(sin(floor(column * 900.0) * 12.9) * 4375.5) - 0.5));
		vec3 rock = mix(vec3(0.05, 0.065, 0.06), vec3(0.62, 0.66, 0.72), i == 0 ? snow : snow * 0.25) * lit;
		
		float over = smoothstep(-0.15, 0.7, up / max(ridge.x, 0.3));
		vec3 kept = exp(-ridge.y * vec3(0.010, 0.0145, 0.023)) * over;
		behind = mix(behind, rock * kept + behind * (1.0 - kept) * mix(vec3(1.0), vec3(0.84, 0.89, 0.95), over), inside);
	}
	return behind;
}`,bi={minX:1216,minZ:-2880,maxX:1920,maxZ:-2032},xi=260,J=e=>e.toFixed(1),Si={west:2816,east:2816,north:2432,south:1e3},Ci=`
uniform vec3 uLand;
uniform float uWhite;
const float LAND_Y = -6.0;
float landHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float landNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(landHash(i), landHash(i + vec2(1, 0)), f.x),
		mix(landHash(i + vec2(0, 1)), landHash(i + vec2(1, 1)), f.x), f.y);
}
 
vec3 landAt(vec2 p, float pixel) {
	float green = landNoise(p / 900.0) * 0.6 + landNoise(p / 260.0) * 0.4;
	float out_ = smoothstep(2500.0, 9000.0, length(p));
	vec3 wood = mix(vec3(0.045, 0.07, 0.03), vec3(0.11, 0.14, 0.055), landNoise(p / 140.0));
	
	float turn = floor(landNoise(p / 1500.0) * 5.0) * 0.4;
	vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p / vec2(26.0, 17.0);
	float kind = landHash(floor(q));
	vec3 roof = kind < 0.42 ? vec3(0.27, 0.12, 0.075) : kind < 0.7 ? vec3(0.2, 0.19, 0.19)
		: kind < 0.85 ? vec3(0.33, 0.3, 0.26) : vec3(0.07, 0.09, 0.045);
	roof *= 0.75 + 0.5 * landHash(floor(q) + 7.0);
	roof = mix(roof, vec3(0.19, 0.155, 0.125), smoothstep(6.0, 30.0, pixel));
	float woods = smoothstep(0.5 - 0.22 * out_, 0.62 - 0.22 * out_, green);
	vec3 colour = mix(roof, wood, woods);
	return mix(colour, vec3(0.74, 0.78, 0.84), uWhite * mix(0.8, 0.35, woods)) * uLand;
}
 
float rimOf(vec2 p) {
	vec2 before = (p - vec2(${J(M.minX)}, ${J(M.minZ)})) / vec2(${J(Si.west)}, ${J(Si.north)});
	vec2 behind = (vec2(${J(M.maxX)}, ${J(M.maxZ)}) - p) / vec2(${J(Si.east)}, ${J(Si.south)});
	vec2 least = min(before, behind);
	float far = 1.0 - min(least.x, least.y);
	float ragged = landNoise(p / 130.0) * 0.12;
	vec2 low = vec2(${J(bi.minX)}, ${J(bi.minZ)}), high = vec2(${J(bi.maxX)}, ${J(bi.maxZ)});
	float beside = length(max(max(low - p, p - high), 0.0));
	return smoothstep(0.8, 0.98, far + ragged - 0.04) * smoothstep(0.0, ${J(xi)}, beside);
}
 
vec3 pastRim(vec3 ground, vec2 p, float pixel) {
	float rim = rimOf(p);
	if (rim <= 0.0) return ground;
	vec3 land = landAt(p, pixel);
	return rim < 1.0 ? mix(ground, land, rim) : land;
}
`,wi=`
varying vec3 vDir;
void main() {
	vec4 seen = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
	vDir = transpose(mat3(viewMatrix)) * (seen.xyz / seen.w);
	gl_Position = vec4(position.xy, 1.0, 1.0);
}`,Ti=`
varying vec3 vDir;
${jr}
${Ci}
${yi}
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
	
	light = mix(light, uGrey, uLid * uLid * smoothstep(0.09, 0.03, dir.y));
	if (uCloudy) {
		vec4 clouds = texture2D(uCloudView, gl_FragCoord.xy / uScreen);
		light = light * clouds.a + clouds.rgb;
	}
	gl_FragColor = vec4(light, 1.0);
}`,Ei=class{mesh;constructor(){let e=new T({uniforms:{...O,uSlab:A.uSlab,uAlps:{value:vi()},uClear:{value:1},uCloudy:{value:!1}},vertexShader:wi,fragmentShader:Ti,depthWrite:!1,fog:!1}),t=new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),n=new re().setAttribute(`position`,new pe(t,3));this.mesh=new ue(n,e),this.mesh.name=`sky`,this.mesh.frustumCulled=!1,this.mesh.matrixAutoUpdate=!1,this.mesh.renderOrder=1e3}update(e){let t=this.mesh.material.uniforms;t.uClear.value=e,t.uCloudy.value=O.uCloudView.value!==null}dispose(){this.mesh.material.uniforms.uAlps.value.dispose(),this.mesh.material.dispose(),this.mesh.geometry.dispose()}},Di=[.47,.41,.34],Oi=[.18,.17,.155],ki=[.75,.77,.8],Ai=.6,ji=.9,Mi=.5,Ni=[.52,.44,.35],Pi=1.6;function Fi(e,t,n,r,i,a){let o=Math.max(n,0),s=Math.sqrt(1-o*o),c=Math.min(ji*o/Math.max(s,1e-4),1),l=s/Math.PI*c,u=(e,t,n)=>{let a=Oi[n]+(ki[n]-Oi[n])*r,s=e*l+.5*Ai*t+.5*a*(e*o+t),c=Di[n]*s/(1-Mi*Di[n]);return Math.min(c/Math.max(t,1e-4),3)*(1-i)+Ni[n]*i};return a.setRGB(u(e.r,t.r,0),u(e.g,t.g,1),u(e.b,t.b,2))}var Ii=.7,Li={sun:.36,sky:.45};function Ri(e,t,n,r){let i=Ii*n;return r.copy(e).multiplyScalar(1-i*(1-Li.sky)).add(zi.copy(t).multiplyScalar(i*Li.sun))}var zi=new se,Y=(e,t,n)=>e+(t-e)*Math.min(Math.max(n,0),1),X=(e,t,n)=>{let r=Math.min(Math.max((n-e)/(t-e),0),1);return r*r*(3-2*r)},Bi=e=>.2126*e.r+.7152*e.g+.0722*e.b,Vi=.22;function Hi(e){let t=.2126*e[0]+.7152*e[1]+.0722*e[2];for(let n=0;n<3;n++)e[n]+=(t-e[n])*Vi}var Ui=e=>Math.min(Math.max((3-e)/9,0),1),Wi=4096,Gi=.8,Ki=.35,qi=(e,t)=>Re((e+136)%365+1,t-9),Ji=class{sun=new n(0xffffff,3);fill=new ee(0xbfd4ee,7037525,1);heaven=new te;now=Re(ze.summer,12);moon=qi(ze.summer,12);exposure=1;clouded=()=>!1;pictured=!1;prepare;lid=0;gain=[0,0,0];moonlight=0;glow=0;level=new se;dir=new t(0,1,0);day=zr();above=new se;direct=new se;open=new se;flashed=0;air;constructor(e){this.sun.castShadow=!0,this.sun.shadow.mapSize.set(Wi,Wi),this.sun.shadow.bias=-25e-5,e.add(this.sun,this.sun.target,this.fill,this.heaven),e.userData.light=this}set(e){this.air=e,this.now=Re(ze[e.season],e.hour),this.moon=qi(ze[e.season],e.hour);let t=this.now.altitude,n=qr(t,this.day);Hi(n.sun),Hi(n.low),Hi(n.high),Hi(n.sky),this.lid=this.clouded()?X(.6,.94,e.cover):0,this.gain=n.skyGain;let r=X(-3,-10,t);this.moonlight=Gi*r*X(-2,10,this.moon.altitude),this.glow=.075*X(2,-8,t),O.uSunDir.value.set(...this.now.dir),O.uMoonDir.value.set(...this.moon.dir),O.uNightly.value=r,O.uPale.value=Y(1,.42,r),O.uMoonGlow.value=Y(.7,4,r)*X(-1,2,this.moon.altitude),this.shine(e),this.balance(e),this.haze(e);let i=Math.max(this.lid*(1-.7*X(.6,1,e.rain)),X(.4,1,e.fog));this.exposure=Y(.5,.31,(t+9)/24)*(1+i*Y(.1,.6,(t+4)/14))*(1+.2*e.snowfall),this.flash(0)}shine(e){let{sun:t,day:n,lid:r}=this,i=this.now.altitude>-2.5;this.dir.set(...(i?this.now:this.moon).dir),O.uLightDir.value.copy(this.dir);let a=Math.exp(-(e.fog**2.6)*1.1)*(1-.98*r);i?(t.color.setRGB(...n.sun),O.uLow.value.setRGB(...n.low),O.uHigh.value.setRGB(...n.high)):(t.color.setRGB(.66,.79,1).multiplyScalar(this.moonlight*Ki),O.uLow.value.copy(t.color),O.uHigh.value.copy(t.color));let{r:o,g:s,b:c}=t.color,l=Math.max(o,s,c,1e-5);t.color.multiplyScalar(1/l),t.intensity=l*a}balance(e){let{day:t,level:n,above:r,lid:i}=this,a=Math.max(this.dir.y,0);r.setRGB(...t.sky),r.r+=this.moonlight*.1+this.glow*2.4,r.g+=this.moonlight*.13+this.glow*2.2,r.b+=this.moonlight*.2+this.glow*2,O.uFill.value.copy(r).multiplyScalar(1/Math.PI),n.copy(O.uLow.value).multiplyScalar(a).add(r);let o=Y(.5,.2,e.rain)*(1+.35*e.snow),{uGrey:s,uLand:c,uBounce:l}=O;s.value.setScalar(Bi(n)*.8).lerp(n,.2);let u=this.glow*i*1.6,d=Y(Y(.52,o,i),.85,X(.4,1,e.fog))/Math.PI;s.value.setRGB(s.value.r*d+u,s.value.g*d+u*.78,s.value.b*d+u*.6),r.multiplyScalar(1-i),r.r+=s.value.r*Math.PI*i,r.g+=s.value.g*Math.PI*i,r.b+=s.value.b*Math.PI*i,c.value.copy(O.uLow.value).multiplyScalar(a*(1-i)*t.hold/Math.PI),c.value.r+=r.r/Math.PI,c.value.g+=r.g/Math.PI,c.value.b+=r.b/Math.PI;let f=this.direct.copy(this.sun.color).multiplyScalar(this.sun.intensity),p=Ui(this.now.altitude);Ri(r,O.uLow.value,e.cover*(1-i),this.open),Fi(f,this.open,a,e.snow,p,O.uWalls.value),O.uWhiteWall.value=Bi(this.open)/Math.PI*(1+Pi*p),l.value.copy(c.value).multiplyScalar(Y(.2,.5,e.snow)),l.value.r+=this.glow*.9,l.value.g+=this.glow*.62,l.value.b+=this.glow*.4}haze(e){let t=.026*e.fog**2.6+e.snowfall*.0022+e.rain*3e-4,n=Y(1.1,2.4,X(.4,.9,e.cover))+.8*X(16,3,this.now.altitude);O.uThick.value.set(n+e.rain*2,t,Y(160,46,X(.35,1,e.fog))),O.uLid.value=Math.max(this.lid,X(.4,1,e.fog)),O.uShine.value.copy(this.sun.color).multiplyScalar(this.sun.intensity*.5),O.uWhite.value=e.snow}flash(e){this.flashed=e;let{fill:t,above:n}=this;this.pictured?(t.color.setRGB(.72,.84,1),t.groundColor.setRGB(.3,.34,.4),t.intensity=e*5):(t.color.copy(n),t.groundColor.copy(O.uBounce.value).multiplyScalar(Math.PI),t.intensity=1.2+this.flashed*5)}follow(e,t){let n=Math.min(Math.max(e.position.distanceTo(t)*1.15,90),1500),r=2*n/Wi,i=Math.round(t.x/r)*r,a=Math.round(t.z/r)*r;this.sun.target.position.set(i,t.y,a),this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir,2600),this.sun.shadow.normalBias=r*2.4;let o=this.sun.shadow.camera;o.left=o.bottom=-n,o.right=o.top=n,o.near=200,o.far=5200,o.updateProjectionMatrix(),this.sun.target.updateMatrixWorld(),this.see(e)}see(e){e.updateMatrixWorld(),O.uEye.value.copy(e.position),k.uRay.value.extractRotation(e.matrixWorld).multiply(e.projectionMatrixInverse),k.uFar.value.set(e.near,e.far),this.air&&this.prepare?.(this.air)}},Yi=512,Xi=`
varying vec2 vUv;
uniform vec3 uLand;
uniform float uWhite;
uniform bool uCloudy;
${ei}
void main() {
	float turn = (vUv.x - 0.5) * 6.2831853, up = (vUv.y - 0.5) * 3.1415927;
	vec3 dir = vec3(cos(up) * cos(turn), sin(up), cos(up) * sin(turn));
	vec3 eye = vec3(0.0, 12.0, 0.0);
	vec3 above = vec3(dir.x, max(dir.y, 0.015), dir.z);
	
	vec3 light = skyAt(normalize(above), 0.6);
	if (uCloudy && dir.y > 0.0) {
		float way;
		vec4 clouds = cloudsAlong(eye, dir, 60000.0, 0.5, 48, way);
		
		vec3 cover = uGrey * (1.0 - clouds.a) * (0.72 + 0.6 * dir.y);
		
		light = light * clouds.a + mix(clouds.rgb * 0.8, cover, 0.85 * uLid);
	}
	
	light = mix(light, vec3(dot(light, vec3(0.2126, 0.7152, 0.0722))), ${Vi});
	light = mix(light, uGrey, uLid * smoothstep(0.1, 0.02, dir.y));
	light = throughFog(light, eye, normalize(above), 60000.0);
	
	vec3 walls = uLand * mix(vec3(0.27, 0.24, 0.2), vec3(0.4), uWhite * 0.5);
	
	walls += uBounce * uNightly * 1.6;
	vec3 ground = uBounce * uNightly * 0.6 + uLand * mix(vec3(0.21, 0.195, 0.175), vec3(0.72, 0.76, 0.82), uWhite);
	light = mix(mix(walls, light, 0.45), light, smoothstep(0.05, 0.3, dir.y));
	light = mix(ground, light, smoothstep(-0.06, 0.02, dir.y));
	gl_FragColor = vec4(light, 1.0);
}`,Zi=class{renderer;scene;picture=new w(Yi,Yi/2,{type:u,minFilter:S,magFilter:S,wrapS:C,depthBuffer:!1});material=new T({uniforms:{...O,...A,uDrift:{value:new g},uFlash:{value:O.uFlash.value.clone()},uLaneHigh:{value:0},uHeld:{value:.4},uVeils:{value:new ie},uEye:{value:new t},uCloudy:{value:!1}},vertexShader:W,fragmentShader:Xi,depthTest:!1,depthWrite:!1});quad=new L(this.material);blur;made=null;drawn=new Float64Array(8).fill(NaN);now=new Float64Array(8);bright=1;wait=0;constructor(e,t){this.renderer=e,this.scene=t,this.blur=new ve(e),this.picture.texture.mapping=303}changed(e,t){let{now:n,drawn:r}=this,i=t.now.altitude;n[0]=i/(i<12?.7:2.5),n[1]=e.cover/.05,n[2]=e.fog/.08,n[3]=e.snow/.12,n[4]=e.rain/.15,n[5]=e.snowfall/.2,n[6]=t.clouded()?9:0,n[7]=t.moonlight*30;let a=0;for(let e=0;e<8;e++){let t=Math.abs(n[e]-r[e]);a=Math.max(a,Number.isNaN(t)?99:t)}return a}update(e,t){let{r:n,g:r,b:i}=O.uLand.value,a=Math.max(.2126*n+.7152*r+.0722*i,1e-4),o=this.changed(e,t);this.wait--,(o>6||o>1&&this.wait<=0)&&(this.drawn.set(this.now),this.bright=a,this.wait=12,this.draw(t.clouded()));let s=Ui(t.now.altitude);this.scene.environmentIntensity=(1+Pi*s)*a/this.bright}draw(e){let{renderer:t,material:n}=this;n.uniforms.uCloudy.value=e;let r=t.getRenderTarget();t.setRenderTarget(this.picture),this.quad.render(t),t.setRenderTarget(r),this.made=this.blur.fromEquirectangular(this.picture.texture,this.made),t.setRenderTarget(r),this.scene.environment=this.made.texture}dispose(){this.picture.dispose(),this.made?.dispose(),this.blur.dispose(),this.material.dispose(),this.quad.dispose()}},Qi={uRoofAt:{value:new ie(0,0,1,0)},uRoofSize:{value:new g}},$i=`
uniform vec4 uRoofAt;
uniform vec2 uRoofSize;
float outOfDoors(vec3 p) {
	vec2 q = p.xz - uRoofAt.xy;
	float t = dot(q, uRoofAt.zw), s = abs(q.y * uRoofAt.z - q.x * uRoofAt.w);
	return t > 0.0 && t < uRoofSize.x && s < uRoofSize.y ? 0.0 : 1.0;
}`;function ea(e){e&&Qi.uRoofAt.value.set(...e.from,...e.dir),Qi.uRoofSize.value.set(e?.length??0,e?e.wide/2:0)}var[ta,na,ra]=[.3,.12,.35],ia=()=>({value:Array.from({length:8},()=>new ie)}),aa={uCarAt:ia(),uCarSize:ia()},Z=0,oa=`
uniform vec4 uCarAt[8], uCarSize[8];
float outOfCars(vec3 p) {
	for (int i = 0; i < 8; i++) {
		vec4 at = uCarAt[i], size = uCarSize[i];
		if (size.x <= 0.0) return 1.0;
		vec2 q = p.xz - at.xy;
		if (abs(dot(q, at.zw)) < size.x && abs(q.y * at.z - q.x * at.w) < size.y && p.y > size.z && p.y < size.w)
			return 0.0;
	}
	return 1.0;
}`;function sa(){Z=0,aa.uCarSize.value[0].set(0,0,0,0)}function ca({x:e,y:t,z:n,fx:r,fy:i,fz:a},{length:o,width:s,height:c}){if(Z>=8)return;let l=1/Math.max(Math.hypot(r,a),1e-6),u=Math.abs(i)*o/2;aa.uCarAt.value[Z].set(e,n,r*l,a*l);let d=aa.uCarSize.value;d[Z].set(o/2+ta,s/2,t-ra-u,t+c+na+u),Z++,d[Z]?.set(0,0,0,0)}var la=15e3,ua=8,da=20,fa=52,pa=`
attribute vec4 seed;
uniform vec3 uEye, uFall, uNearAt, uHalfAt, uWideAt;
uniform float uSnowing, uClock;
uniform vec2 uScreen;
varying vec2 vSide;
varying float vShow, vAway;
${$i}
${oa}
void main() {
	bool near = seed.w < 0.3, half_ = seed.w < 0.64;
	float box = near ? ${ua}.0 : half_ ? ${da}.0 : ${fa}.0;
	float own = fract(seed.w * 57.0);
	vec3 at = seed.xyz * box + (near ? uNearAt : half_ ? uHalfAt : uWideAt);
	vec3 off = mod(at - uEye + box * 0.5, box) - box * 0.5;
	if (uSnowing > 0.5) {
		float turn = uClock * (0.5 + own) + own * 40.0;
		off += vec3(sin(turn), 0.25 * sin(turn * 1.7), cos(turn * 0.8)) * (0.12 + 0.2 * own);
	}
	float away = length(off);
	vec3 along = normalize(uFall);
	vec3 across = normalize(cross(along, off));
	
	float pixel = away * 2.0 / (projectionMatrix[1][1] * uScreen.y);
	float wide, tall;
	if (uSnowing > 0.5) {
		float size = 0.007 + 0.013 * own * own;
		wide = tall = max(size, pixel * 0.9);
		vShow = min(size * size / (wide * wide) * 1.6, 1.0);
		across = normalize(cross(vec3(0.0, 1.0, 0.0), off));
		along = normalize(cross(off, across));
	} else {
		
		float size = 0.0006 + 0.0008 * own;
		wide = max(size, pixel * 0.6);
		tall = 0.045 + 0.05 * own;
		vShow = min(size / wide * 1.9, 1.0) * 0.42;
	}
	off += across * position.x * wide + along * position.y * tall;
	vShow *= smoothstep(uSnowing > 0.5 ? 0.35 : 0.7, uSnowing > 0.5 ? 1.4 : 2.6, away) * (1.0 - smoothstep(box * 0.36, box * 0.5, away));
	
	vShow *= outOfDoors(uEye + off);
	
	if (vShow > 0.0) vShow *= outOfCars(uEye + off);
	vSide = position.xy;
	vAway = away;
	gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * off, 1.0);
}`,ma=`
varying vec2 vSide;
varying float vShow, vAway;
uniform highp sampler2D uDepth;
uniform vec2 uScreen, uFar;
uniform float uSnowing;
uniform vec3 uGrey, uLand, uFill;
void main() {
	float deep = texture2D(uDepth, gl_FragCoord.xy / uScreen).r;
	float there = uFar.x * uFar.y / (uFar.y - deep * (uFar.y - uFar.x));
	float here = 1.0 / gl_FragCoord.w;
	float shape = uSnowing > 0.5 ? smoothstep(1.0, 0.2, length(vSide))
		: (1.0 - vSide.x * vSide.x) * (1.0 - vSide.y * vSide.y);
	float show = vShow * shape * smoothstep(0.0, 0.4, there - here);
	if (show < 0.004) discard;
	
	vec3 light = uSnowing > 0.5 ? uLand * 1.25 + uFill * 0.1 : uGrey * 1.25 + uFill * 0.4 + 0.012;
	gl_FragColor = vec4(light, show);
}`,ha=class{drops=la;scene=new h;geometry=new m;material=new T({uniforms:{...O,...k,...Qi,...aa,uDepth:{value:null},uFall:{value:new t(0,-1,0)},uNearAt:{value:new t},uHalfAt:{value:new t},uWideAt:{value:new t},uSnowing:{value:0}},vertexShader:pa,fragmentShader:ma,transparent:!0,side:2,depthTest:!1,depthWrite:!1});constructor(){let{geometry:e}=this;Se.add(this.material);let t=new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]);e.setAttribute(`position`,new pe(t,3)),e.setIndex([0,1,2,0,2,3]);let n=new Float32Array(la*4),r=e=>{let t=Math.sin(e*12.9898)*43758.5453;return t-Math.floor(t)};for(let e=0;e<n.length;e++)n[e]=r(e+1);e.setAttribute(`seed`,new c(n,4));let i=new ue(e,this.material);i.frustumCulled=!1,this.scene.add(i),this.scene.matrixWorldAutoUpdate=!1}draw(e,{air:t,time:n,camera:r},i){let a=Math.max(t.rain,t.snowfall);if(a<.01)return;let o=t.snowfall>t.rain,s=this.material.uniforms,c=s.uFall.value,l=t.wind*(o?.5:.32);c.set(t.windTo[0]*l,o?-1.25:-8.6,t.windTo[1]*l),this.move(s.uNearAt.value,c,n,ua),this.move(s.uHalfAt.value,c,n,da),this.move(s.uWideAt.value,c,n,fa),s.uSnowing.value=+!!o,s.uDepth.value=i,this.geometry.instanceCount=Math.ceil(la*Math.min(a,1));let u=e.autoClear;e.autoClear=!1,e.render(this.scene,r),e.autoClear=u}move(e,t,n,r){e.set(t.x*n%r,t.y*n%r,t.z*n%r)}dispose(){this.geometry.dispose(),this.material.dispose()}},ga=`
varying vec2 vUv;
uniform mat4 uRay;
uniform vec3 uEye;
uniform sampler2D uPicture, uCloudView;
uniform highp sampler2D uDepth;
uniform bool uFront, uOurs;
${jr}
${Ci}
void main() {
	
	vec4 before = texture2D(uPicture, vUv);
	vec3 colour = before.rgb;
	
	if (!uOurs) {
		gl_FragColor = before;
		return;
	}
	float deep = texture2D(uDepth, vUv).r;
	vec2 at = vUv * 2.0 - 1.0;
	vec4 there = uRay * vec4(at, deep * 2.0 - 1.0, 1.0);
	vec3 dir = normalize((uRay * vec4(at, 1.0, 1.0)).xyz);
	if (deep < 1.0) {
		vec3 way = there.xyz / there.w;
		vec3 spot = uEye + way;
		float far = length(way);
		
		vec3 open_ = mix(colour, pastRim(colour, spot.xz, far * 0.001), smoothstep(350.0, 900.0, far));
		colour = throughAir(open_, uEye, dir, far);
	} else if (dir.y < 0.0) {
		
		
		float way = uEye.y > LAND_Y ? (uEye.y - LAND_Y) / max(-dir.y, 1e-4) : 60000.0;
		colour = throughAir(colour, uEye, dir, min(way, 60000.0));
		
		vec3 level = normalize(vec3(dir.x, 0.0, dir.z));
		colour = mix(colour, mix(behindClouds(level), uGrey, uLid * uLid), smoothstep(12000.0, 60000.0, way));
	} else {
		
		float seen = uLid * (1.0 - smoothstep(0.0015, 0.006, uThick.y)) * smoothstep(0.0, 0.15, dir.y);
		colour = mix(throughFog(colour, uEye, dir, 60000.0), colour, 0.65 * seen);
	}
	if (uFront) {
		vec4 clouds = texture2D(uCloudView, vUv);
		colour = colour * clouds.a + clouds.rgb;
	}
	
	float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	gl_FragColor = vec4(colour * (0.993 + 0.014 * grain), before.a);
}`,_a=class{clouds;falling;heaven;weather;material=new T({uniforms:{...O,...k,uPicture:{value:null},uDepth:{value:null},uFront:{value:!1},uOurs:{value:!0}},vertexShader:W,fragmentShader:ga,depthTest:!1,depthWrite:!1});quad=new L(this.material);constructor(e,t,n,r){this.clouds=e,this.falling=t,this.heaven=n,this.weather=r}size(e,t){O.uScreen.value.set(e,t),this.clouds.size(e,t)}render(e,t,n,r){let{heaven:i,weather:a}=this,o=i.visible&&a.visible&&this.clouds.front;o&&this.clouds.draw(e,r,t.depth);let s=this.material.uniforms;s.uPicture.value=t.colour,s.uDepth.value=t.depth,s.uFront.value=o,s.uOurs.value=i.visible,e.setRenderTarget(n),this.quad.render(e),a.visible&&this.falling.draw(e,r,t.depth)}dispose(){this.material.dispose(),this.quad.dispose()}},va=5.2,ya=6,Q=e=>{let t=Math.sin(e*91.3458+4.1)*47453.5453;return t-Math.floor(t)},ba=()=>({power:0,bolt:!1,x:0,z:0,shape:0,turn:0});function xa(e,t,n){let r=Math.floor(e/va),i=e-(r+Q(r)*.75)*va;if(n.power=0,n.bolt=Q(r+.7)<.75,i<0||Q(r+.1)>t*.92)return n;let a=2+Math.floor(Q(r+.2)*3);for(let e=0,t=0;e<a;e++)i>=t&&(n.power+=Math.exp(-(i-t)/.05)*(1-.22*e)),t+=.05+.11*Q(r+e*.13);n.power=Math.min(n.power+.16*Math.exp(-i/.22),1);let o=r*2.39996+Q(r+.4)*.7,s=1500+3600*Q(r+.5)**1.6;return n.x=Math.cos(o)*s,n.z=Math.sin(o)*s,n.shape=Math.floor(Q(r+.6)*ya),n.turn=Q(r+.8)*Math.PI*2,n}function Sa(e,t,n,r){let i=[e,t];for(let e=0;e<6;e++){let t=[i[0]];for(let a=1;a<i.length;a++){let[o,s]=[i[a-1],i[a]],c=n/1.85**e,l=t=>(Q(r+e*13.1+a*1.7+t)-.5)*c;t.push([(o[0]+s[0])/2+l(0),(o[1]+s[1])/2+l(3)*.4,(o[2]+s[2])/2+l(6)],s)}i=t}return i}function Ca(e,t,n,r){for(let i=1;i<t.length;i++){let a=t[i-1],o=t[i],s=r?n*(1-i/t.length):n;for(let[t,n]of[[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]])e.a.push(...a),e.b.push(...o),e.corner.push(t,n),e.power.push(s)}}function wa(e){let t={a:[],b:[],corner:[],power:[]},n=e*101.3+3,r=Sa([0,1,0],[(Q(n)-.5)*.5,0,(Q(n+1)-.5)*.5],.34,n);Ca(t,r,1,!1);for(let e=0;e<9;e++){let i=r[Math.floor((.12+.7*Q(n+e*3.3))*r.length)],a=.1+.3*Q(n+e*5.1),o=Q(n+e*7.7)*6.28;Ca(t,Sa(i,[i[0]+Math.cos(o)*a*.8,Math.max(i[1]-a*.9,.03),i[2]+Math.sin(o)*a*.8],a*.5,n+e*11),.34,!0)}return t}var Ta={vertex:`
	attribute vec3 to;
	attribute vec2 corner;
	attribute float power;
	uniform vec3 uFoot;
	uniform vec2 uScreen;
	uniform float uTall, uTurn;
	varying vec2 vAcross;
	varying float vPower;
	vec4 seen(vec3 p) {
		float c = cos(uTurn), s = sin(uTurn);
		vec3 at = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c) * uTall;
		return projectionMatrix * viewMatrix * vec4(at + uFoot, 1.0);
	}
	void main() {
		vec4 a = seen(position), b = seen(to);
		vec2 way = normalize((b.xy / b.w - a.xy / a.w) * uScreen + 1e-5);
		gl_Position = corner.y > 0.5 ? b : a;
		
		float wide = (2.0 + 4.5 * power) * max(uScreen.y / 1080.0, 0.6);
		gl_Position.xy += vec2(-way.y, way.x) * corner.x * wide / uScreen * 2.0 * gl_Position.w;
		vAcross = corner;
		vPower = power * smoothstep(1.0, 0.8, position.y);
	}`,fragment:`
	varying vec2 vAcross;
	varying float vPower;
	uniform float uPower;
	void main() {
		float off = abs(vAcross.x);
		float core = smoothstep(0.3, 0.05, off) * 26.0 + exp(-off * off * 5.0) * 1.6 * (1.0 - off);
		gl_FragColor = vec4(vec3(0.74, 0.84, 1.0) * core * vPower * uPower, 1.0);
	}`},Ea=class{mesh;now=ba();starts=[0];constructor(){let e={a:[],b:[],corner:[],power:[]};for(let t=0;t<ya;t++){let n=wa(t);for(let t of[`a`,`b`,`corner`,`power`])e[t]=e[t].concat(n[t]);this.starts.push(e.power.length)}let t=new re,n=(e,n,r)=>t.setAttribute(e,new pe(new Float32Array(n),r));n(`position`,e.a,3),n(`to`,e.b,3),n(`corner`,e.corner,2),n(`power`,e.power,1);let r=new T({uniforms:{uFoot:{value:O.uFlash.value.clone()},uScreen:O.uScreen,uTall:{value:1e3},uTurn:{value:0},uPower:{value:0}},vertexShader:Ta.vertex,fragmentShader:Ta.fragment,blending:2,transparent:!0,depthWrite:!1,side:2});this.mesh=new ue(t,r),this.mesh.name=`lightning`,this.mesh.frustumCulled=!1,this.mesh.renderOrder=1002,this.mesh.visible=!1}update(e,t,n){let r=xa(e,t,this.now),i=this.mesh.material.uniforms;if(this.mesh.visible=r.power>.01&&r.bolt,O.uFlash.value.set(r.x,n+350,r.z,r.power*2.6),r.power<=0)return 0;i.uFoot.value.set(r.x,-5,r.z),i.uTall.value=n+260,i.uTurn.value=r.turn,i.uPower.value=r.power;let a=this.starts[r.shape];return this.mesh.geometry.setDrawRange(a,this.starts[r.shape+1]-a),r.power*Math.min(1800/Math.hypot(r.x,r.z),1)}dispose(){this.mesh.geometry.dispose(),this.mesh.material.dispose()}},$=[6.752,-16.72,-1.46,-.6,14.261,19.18,-.05,.6,18.616,38.78,.03,-.5,5.278,46,.08,.2,5.242,-8.2,.13,-.8,7.655,5.22,.34,0,5.919,7.41,.5,1,19.846,8.87,.77,-.3,4.599,16.51,.85,.8,16.49,-26.43,.96,1,13.42,-11.16,.97,-.9,7.755,28.03,1.14,.5,22.961,-29.62,1.16,-.4,20.69,45.28,1.25,-.4,10.139,11.97,1.35,-.7,6.977,-28.97,1.5,-.8,7.577,31.89,1.58,-.4,5.419,6.35,1.64,-.8,5.438,28.61,1.65,-.6,5.604,-1.2,1.69,-.9,5.679,-1.94,1.77,-.9,5.533,-.3,2.23,-.9,5.796,-9.67,2.09,-.9,11.062,61.75,1.79,.5,11.031,56.38,2.37,-.4,11.897,53.69,2.44,-.4,12.257,57.03,3.31,-.4,12.9,55.96,1.77,-.4,13.399,54.93,2.04,-.4,13.792,49.31,1.86,-.8,2.53,89.26,1.98,.1,14.845,74.16,2.08,.7,15.345,71.83,3,-.3,.675,56.54,2.24,.6,.153,59.15,2.28,0,.945,60.72,2.47,-.8,1.43,60.24,2.68,-.3,1.907,63.67,3.37,-.7,3.405,49.86,1.8,.1,3.136,40.96,2.12,-.6,.14,29.09,2.06,-.6,1.162,35.62,2.05,.9,2.065,42.33,2.26,.6,23.079,15.21,2.49,-.4,23.063,28.08,2.42,.9,.22,15.18,2.84,-.8,21.736,9.88,2.39,.7,2.12,23.46,2,.6,.726,-17.99,2.04,.5,20.371,40.26,2.23,.1,20.77,33.97,2.48,.5,19.75,45.13,2.87,-.5,19.512,27.96,3.05,.5,18.835,33.36,3.5,-.4,18.982,32.69,3.25,-.5,19.771,10.61,2.72,.7,10.333,19.84,2.08,.6,11.818,14.57,2.14,-.3,11.235,20.52,2.56,-.3,6.629,16.4,1.93,-.4,5.992,44.95,1.9,-.4,9.46,-8.66,1.98,.7,14.75,27.07,2.35,.5,15.578,26.71,2.22,-.4,16.504,21.49,2.78,.3,17.582,12.56,2.08,-.3,17.943,51.49,2.23,.7,16.006,-22.62,2.29,-.8,18.403,-34.38,1.85,-.4,18.921,-26.3,2.05,-.8,21.31,62.59,2.45,-.2,3.791,24.11,2.87,-.7,3.77,24.11,3.7,-.7,3.819,24.05,3.63,-.7,3.763,24.37,4.3,-.7,3.772,23.95,4.18,-.7,12.263,-17.54,2.59,-.5,7.14,-26.39,1.83,.1,6.378,-17.96,1.98,-.8],Da=420,Oa=Math.PI/180;function ka(e,t,n){let r=(100.46+.985647*(9496.5+e-1+t/24)+j.lon+15*t)*Oa,[i,a]=[Math.sin(r),Math.cos(r)],[o,s]=[Math.sin(j.lat*Oa),Math.cos(j.lat*Oa)];return n.set(-i,a,0,s*a,s*i,o,o*a,o*i,-s)}function Aa(e,t){let[n,r]=[e*15*Oa,t*Oa];return[Math.cos(r)*Math.cos(n),Math.cos(r)*Math.sin(n),Math.sin(r)]}var ja={vertex:`
	attribute vec2 light;
	uniform mat3 uTurn;
	uniform float uClock, uNightly;
	uniform vec2 uScreen;
	varying vec3 vLight;
	void main() {
		vec3 dir = uTurn * position;
		gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * dir * 20000.0, 1.0);
		gl_Position.z = gl_Position.w;
		float up = max(dir.y, 0.0);
		
		float air = exp(-0.28 / max(up, 0.02)) * 1.3;
		float seed = fract(position.x * 91.7 + position.y * 37.3) * 6.28;
		float flicker = 1.0 + (0.35 - 0.3 * up) * sin(uClock * (5.0 + 3.0 * sin(seed)) + seed)
			* sin(uClock * 3.1 + seed * 7.0);
		float power = pow(10.0, -0.4 * light.x);
		vec3 tint = mix(vec3(1.0, 0.95, 0.9), light.y > 0.0 ? vec3(1.0, 0.72, 0.5) : vec3(0.7, 0.82, 1.0),
			abs(light.y));
		vLight = tint * min(pow(power, 0.6) * 1.7, 3.0) * air * flicker * uNightly * step(0.01, dir.y);
		gl_PointSize = clamp(2.0 + 1.3 * power, 2.0, 4.0) * max(uScreen.y / 900.0, 0.9);
	}`,fragment:`
	varying vec3 vLight;
	uniform sampler2D uCloudView;
	uniform vec2 uScreen;
	uniform bool uCloudy;
	void main() {
		float r = length(gl_PointCoord - 0.5) * 2.0;
		float clear = uCloudy ? texture2D(uCloudView, gl_FragCoord.xy / uScreen).a : 1.0;
		gl_FragColor = vec4(vLight * clear * exp(-r * r * 3.0), 1.0);
	}`},Ma=class{points;turn=new ae;constructor(){let e=$.length/4+Da,t=new Float32Array(e*3),n=new Float32Array(e*2),i=e=>{let t=Math.sin(e*78.233)*43758.5453;return t-Math.floor(t)};for(let r=0;r<e;r++){let e=r*4<$.length,a=e?$[r*4]:i(r)*24,o=e?$[r*4+1]:Math.asin(i(r+.3)*2-1)/Oa;t.set(Aa(a,o),r*3),n[r*2]=e?$[r*4+2]:3.3+1.7*i(r+.6)**.6,n[r*2+1]=e?$[r*4+3]:i(r+.8)*1.4-.8}let a=new re;a.setAttribute(`position`,new pe(t,3)),a.setAttribute(`light`,new pe(n,2));let o=new T({uniforms:{uTurn:{value:this.turn},uClock:O.uClock,uNightly:O.uNightly,uScreen:O.uScreen,uCloudView:O.uCloudView,uCloudy:{value:!1}},vertexShader:ja.vertex,fragmentShader:ja.fragment,blending:2,depthWrite:!1,transparent:!0});this.points=new r(a,o),this.points.name=`stars`,this.points.frustumCulled=!1,this.points.renderOrder=1001}update(e,t){this.points.visible=O.uNightly.value>.01,this.points.visible&&(ka(e,t,this.turn),this.points.material.uniforms.uCloudy.value=O.uCloudView.value!==null)}dispose(){this.points.geometry.dispose(),this.points.material.dispose()}},Na=({scene:e,renderer:t,pass:n})=>{let r=e.userData.light,i=new te;i.name=`weather`;let[a,o,s]=[new mr,new Ei,new Ma],[c,l,u]=[new ci,new ha,new Ea],d=new Zi(t,e),f=()=>i.visible&&r.heaven.visible;i.add(u.mesh),r.heaven.add(o.mesh,s.points);let p=n(new _a(c,l,r.heaven,i));return r.clouded=f,r.pictured=!0,r.prepare=e=>{f()||(c.hide(),e.flash=0),a.update(t,r.gain,r.moonlight,r.glow),c.make(t,e,r.now.altitude),d.update(e,r);let n=ze[e.season];s.update(n,e.hour-(n>87&&n<300?2:1));let i=Math.max(1-e.fog*5-e.rain*2,0)*(1-r.lid*.7);o.update(i*(1-.75*O.uNightly.value))},{layer:`weather`,object:i,update(e){O.uClock.value=e.time;let{air:n}=e,i=Math.max(n.rain-.7,0)/.3;n.flash=u.update(e.time,i,c.field.base),r.flash(n.flash),c.update(t,e),o.mesh.material.uniforms.uCloudy.value=!c.front,s.points.material.uniforms.uCloudy.value=!c.front},dispose(){p(),r.heaven.remove(o.mesh,s.points),[r.prepare,r.pictured,r.clouded]=[void 0,!1,()=>!1],e.environment=null;for(let e of[a,o,s,c,l,u,d])e.dispose()}}};export{Ji as a,W as c,st as d,ea as i,dr as l,sa as n,ei as o,ca as r,jr as s,Na as t,Bn as u};