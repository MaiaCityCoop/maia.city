import{E as e,H as t,I as n,Qn as r,Rt as i,St as a,T as o,at as s,er as c,hn as l,ir as u,kn as d,ot as f,pt as p,vn as m}from"./BEgaXznR.js";import{r as h}from"./DF6cQgUo.js";import{r as g}from"./CiY4sv7S.js";import{t as _}from"./BU6AbeXP.js";import{t as v}from"./CmXZ7rlb.js";var y=1024,b=Math.max(h.maxX-h.minX,h.maxZ-h.minZ)/2,x=[(h.minX+h.maxX)/2,(h.minZ+h.maxZ)/2],S=2*b/y,C=10,w={spring:.5,summer:.7,autumn:.55,winter:.25};function T(e,t,n,r,i){let a=0;for(let o=0;o<C;o++){let s=i+(o+.5)/C-t;for(let t=0;t<C;t++){let i=r+(t+.5)/C-e;i*i+s*s<n*n&&a++}}return a/100}function E(e,t){let n=new Float32Array(y*y),r=new Float32Array(y*y);for(let{x:i,z:a,tall:o,wide:s}of e){let[e,c]=[(i-x[0]+b)/S,(a-x[1]+b)/S],l=s/2/S;if(e<l||c<l||e>=1024-l||c>=1024-l)continue;let u=t(i,a)+o;for(let t=Math.floor(c-l);t<=c+l;t++)for(let i=Math.floor(e-l);i<=e+l;i++){let a=T(e,c,l,i,t);if(!a)continue;let o=t*y+i,s=n[o]+a;r[o]=(r[o]*n[o]+u*a)/s,n[o]=Math.min(1-(1-n[o])*(1-a),1)}}return{cover:n,top:r}}function D({cover:n,top:r}){let i=new Uint16Array(y*y*2);for(let t=0;t<n.length;t++)i[t*2]=e.toHalfFloat(n[t]),i[t*2+1]=e.toHalfFloat(n[t]*r[t]);let a=new o(i,y,y,l,t);return a.minFilter=f,a.magFilter=s,a.generateMipmaps=!0,a.needsUpdate=!0,g(a)}var O=`
uniform sampler2D tCrowns;
 
uniform float uLeafy;
 
vec2 crownOver(vec2 at, float wide) {
	vec2 spot = (at - vec2(${(x[0]-b).toFixed(1)}, ${(x[1]-b).toFixed(1)})) / ${(2*b).toFixed(1)};
	vec2 c = textureLod(tCrowns, spot, max(log2(wide / ${S.toFixed(3)}), 0.0)).rg;
	return vec2(c.r, c.g / max(c.r, 1e-3));
}
`,k=(e={})=>new u(4,4,{type:t,minFilter:s,magFilter:s,depthBuffer:!1,...e}),A=e=>e.extensions.has(`EXT_color_buffer_float`)?n:t,j=new Set;function M(e,t,n={},r=`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`){let i=new d({uniforms:t,defines:n,vertexShader:r,fragmentShader:`varying vec2 vUv;\n${e}`,depthTest:!1,depthWrite:!1,toneMapped:!1});return j.add(i),i}function N(e){let t=Number.isInteger(e)?e.toFixed(1):String(e);return e<0?`(${t})`:t}var P=new _,F=P._mesh;function I(e,t,n){e.setRenderTarget(n),P.material=t,P.render(e)}var L=`
uniform vec2 uRange;
float metres(float depth) {
	return uRange.x * uRange.y / (uRange.y - depth * (uRange.y - uRange.x));
}
 
float turned(vec2 at) {
	ivec2 p = ivec2(at) & 3;
	int bits = ((p.x ^ p.y) & 1) << 3 | (p.y & 1) << 2 | ((p.x ^ p.y) & 2) | (p.y & 2) >> 1;
	return (float(bits) + 0.5) / 16.0;
}
`,R={uRange:{value:new r(.3,9e3)},uLens:{value:new c},uEye:{value:new p},uFull:{value:new r},tFar:{value:null},uBare:{value:0}},z=`
uniform highp sampler2D tFar;
uniform vec4 uLens;
uniform mat4 uEye;
uniform vec2 uFull;
float farAt(ivec2 p) {
	return texelFetch(tFar, clamp(p, ivec2(0), textureSize(tFar, 0) - 1), 0).r;
}
vec3 placeAt(ivec2 p) {
	
	vec2 at = (vec2(p * 2) + 0.5) * uFull * 2.0 - 1.0;
	float far = farAt(p);
	return vec3(at * uLens.xy * far, -far);
}
 
vec3 normalAt(ivec2 p, vec3 here) {
	vec3 e = placeAt(p + ivec2(1, 0)) - here, w = here - placeAt(p - ivec2(1, 0));
	vec3 n = placeAt(p + ivec2(0, 1)) - here, s = here - placeAt(p - ivec2(0, 1));
	
	ivec2 last = textureSize(tFar, 0) - 1;
	vec3 across = p.x > 0 && (p.x == last.x || abs(w.z) <= abs(e.z)) ? w : e;
	vec3 along = p.y > 0 && (p.y == last.y || abs(s.z) <= abs(n.z)) ? s : n;
	return normalize(cross(across, along));
}
`,B=()=>M(`
		${L}
		uniform highp sampler2D tDepth;
		void main() {
			gl_FragColor = vec4(metres(texelFetch(tDepth, ivec2(gl_FragCoord.xy) * 2, 0).r));
		}`,{tDepth:{value:null},uRange:R.uRange}),V=`
${O}
uniform sampler2D tHeights;
uniform mat4 uAbove;
uniform float uMetre;
 
float slice(float a, float b, float low) {
	float from = max(low, a < 0.0 ? atan(-a, b) : 0.0);
	if (b <= 0.0) { float until = atan(a, -b); if (until <= from) return 0.0;
		return 0.5 * (a * (until - from + 0.5 * (sin(2.0 * until) - sin(2.0 * from)))
			+ b * (sin(until) * sin(until) - sin(from) * sin(from))); }
	return 0.5 * (a * (1.5707963 - from - 0.5 * sin(2.0 * from)) + b * (1.0 - sin(from) * sin(from)));
}
 
float skyOver(vec3 at, vec3 up, float turn) {
	float open = 1e-4, seen = 0.0;
	vec3 from = at + up * 0.6;
	
	vec2 own = uLeafy > 0.0 ? crownOver(at.xz, 1.0) : vec2(0.0);
	float over = own.x * smoothstep(1.0, 7.0, own.y - at.y);
	for (int i = 0; i < 4; i++) {
		float angle = (float(i) + turn) * 1.5707963;
		vec2 way = vec2(cos(angle), sin(angle));
		float steepest = 0.0;
		float reach = 2.6 + turn * 1.2;
		vec3 rises = vec3(0.0), covers = vec3(0.0);
		for (int k = 0; k < 5; k++) {
			vec2 spot = (uAbove * vec4(from.x + way.x * reach, 0.0, from.z + way.y * reach, 1.0)).xy;
			float roof = textureLod(tHeights, spot, max(log2(reach * 0.34 * uMetre), 0.0)).r;
			steepest = max(steepest, (roof - from.y) / reach);
			if (uLeafy > 0.0 && k > 0 && k < 4) {
				vec2 crown = crownOver(from.xz + way * reach, reach * 0.34);
				rises[k - 1] = max((crown.y - from.y) / reach, 0.0);
				covers[k - 1] = crown.x;
			}
			reach *= 2.1;
		}
		float a = dot(way, up.xz);
		float free = slice(a, up.y, atan(steepest));
		
		float walls = steepest * steepest / (1.0 + steepest * steepest);
		vec3 leaves = covers * max(rises * rises / (1.0 + rises * rises) - walls, 0.0) / max(1.0 - walls, 1e-3);
		seen += free * (1.0 - uLeafy * max(over, max(leaves.x, max(leaves.y, leaves.z))));
		open += slice(a, up.y, 0.0);
	}
	return clamp(seen / open, 0.0, 1.0);
}
`,H=`
 
float nearby(ivec2 p, vec3 here, vec3 normal, float turn) {
	const float REACH = 0.7;
	float far = -here.z;
	float pixels = min(REACH * uLens.z / far, uLens.w);
	if (pixels < 1.5) return 1.0;
	vec3 eyeward = normalize(-here);
	float shift = fract(turn * 7.0 + 0.37);
	float seen = 0.0;
	for (int i = 0; i < SLICES; i++) {
		float angle = (float(i) + turn) * 3.14159265 / float(SLICES);
		vec3 way = vec3(cos(angle), sin(angle), 0.0);
		vec3 across = way - dot(way, eyeward) * eyeward;
		vec3 axis = normalize(cross(across, eyeward));
		vec3 flatNormal = normal - axis * dot(normal, axis);
		float size = length(flatNormal);
		float lean = sign(dot(across, flatNormal))
			* acos(clamp(dot(flatNormal, eyeward) / max(size, 1e-4), -1.0, 1.0));
		for (int side = -1; side <= 1; side += 2) {
			float low = cos(lean + float(side) * 1.5707963);
			float highest = low;
			for (int k = 0; k < REACHES; k++) {
				float t = (float(k) + shift) / float(REACHES);
				vec2 off = way.xy * float(side) * (t * t * pixels + 1.0);
				vec3 to = placeAt(p + ivec2(round(off))) - here;
				float away = length(to);
				float weight = clamp(1.0 - pow(away / REACH, 2.0), 0.0, 1.0);
				
				weight *= mix(1.0, smoothstep(0.3, 1.1, -here.z - to.z), smoothstep(0.03, 0.12, away));
				highest = max(highest, mix(low, dot(to / max(away, 1e-4), eyeward), weight));
			}
			float h = float(side) * acos(clamp(highest, -1.0, 1.0));
			h = lean + clamp(h - lean, -1.5707963, 1.5707963);
			seen += size * (cos(lean) + 2.0 * h * sin(lean) - cos(2.0 * h - lean)) * 0.25;
		}
	}
	return clamp(seen / float(SLICES), 0.0, 1.0);
}
`,U=({slices:e,reaches:t})=>M(`
		${L}
		${z}
		${V}
		#if SLICES > 0
		${H}
		#endif
		void main() {
			ivec2 p = ivec2(gl_FragCoord.xy);
			vec3 here = placeAt(p);
			if (-here.z > uRange.y * 0.9) { gl_FragColor = vec4(1.0, -1.0 / here.z, 1.0, 1.0); return; }
			vec3 normal = normalAt(p, here);
			float turn = turned(gl_FragCoord.xy);
			vec3 at = (uEye * vec4(here, 1.0)).xyz;
			float sky = skyOver(at, normalize(mat3(uEye) * normal), turn);
			float close = 1.0;
			#if SLICES > 0
			
			close = pow(nearby(p, here, normal, turn), 1.7);
			#endif
			gl_FragColor = vec4(sky, -1.0 / here.z, close, 1.0);
		}`,{...R,tHeights:{value:null},uAbove:{value:new p},uMetre:{value:1},tCrowns:{value:null},uLeafy:{value:0}},{SLICES:e,REACHES:Math.max(t,1)}),W=()=>M(`
		uniform highp sampler2D tRough;
		uniform int uFrom;
		vec3 at(ivec2 p) { return texelFetch(tRough, clamp(p, ivec2(0), textureSize(tRough, 0) - 1), 0).rgb; }
		 
		float slope(float here, float before, float after) {
			return abs(after - here) < abs(here - before) ? after - here : here - before;
		}
		void main() {
			ivec2 p = ivec2(gl_FragCoord.xy);
			vec3 here = at(p);
			float dx = slope(here.g, at(p - ivec2(1, 0)).g, at(p + ivec2(1, 0)).g);
			float dy = slope(here.g, at(p - ivec2(0, 1)).g, at(p + ivec2(0, 1)).g);
			vec2 sum = vec2(0.0);
			float all = 0.0;
			for (int y = uFrom; y < uFrom + 4; y++)
				for (int x = uFrom; x < uFrom + 4; x++) {
					vec3 v = at(p + ivec2(x, y));
					
					float off = abs(v.g - here.g - dx * float(x) - dy * float(y)) / here.g;
					float w = 1.0 / (1.0 + 4000.0 * off * off + 30.0 * off);
					sum += v.rb * w;
					all += w;
				}
			sum /= all;
			gl_FragColor = vec4(sum.x, here.g, sum.y, 1.0);
		}`,{tRough:{value:null},uFrom:{value:-2}}),G=class{renderer;heights;far;half=k({minFilter:a});seen=k({minFilter:a});crowns=null;shrink=B();smooth=W();occlude=new Map(Object.values(v).map(e=>[e,U(e)]));constructor(e,t){this.renderer=e,this.heights=t,this.far=k({format:m,type:A(e),minFilter:a,magFilter:a})}size(e,t){R.uFull.value.set(1/e,1/t);let[n,r]=[Math.ceil(e/2),Math.ceil(t/2)];for(let e of[this.far,this.half,this.seen])e.setSize(n,r)}shade(e,t){this.crowns?.dispose(),this.crowns=e.length?D(E(e,t)):null}render({camera:e,air:t},n,r,i=!1){let{renderer:a,far:o}=this;this.fit(i&&!n.slices);let s=this.occlude.get(n),c=e.projectionMatrixInverse.elements;R.uRange.value.set(e.near,e.far),R.uLens.value.set(c[0],c[5],o.height/(2*c[5]),o.height*.22),R.uEye.value.copy(e.matrixWorld),R.tFar.value=o.texture,this.shrink.uniforms.tDepth.value=r,I(a,this.shrink,o);let{uniforms:l}=s;l.tHeights.value=this.heights.map.texture,l.uAbove.value=this.heights.view.matrix,l.uMetre.value=1/this.heights.view.texel,l.tCrowns.value=this.crowns,l.uLeafy.value=this.crowns?w[t.season]:0,I(a,s,this.seen),this.even(this.seen,this.half,-2),this.even(this.half,this.seen,-1)}fit(e){R.uBare.value=+!!e;let t=e?l:i;if(this.seen.texture.format!==t)for(let e of[this.half,this.seen])e.texture.format=t,e.dispose()}even(e,t,n){this.smooth.uniforms.tRough.value=e.texture,this.smooth.uniforms.uFrom.value=n,I(this.renderer,this.smooth,t)}dispose(){this.crowns?.dispose();for(let e of[this.far,this.half,this.seen])e.dispose();for(let e of[this.shrink,this.smooth,...this.occlude.values()])e.dispose()}};export{A as a,k as c,j as d,L as i,F as l,z as n,N as o,R as r,I as s,G as t,M as u};