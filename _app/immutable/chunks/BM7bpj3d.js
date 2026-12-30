import{$n as e,En as t,Fn as n,G as r,K as i,Qn as a,R as o,Rt as s,T as c,V as l,at as u,bn as d,bt as f,c as p,er as m,j as h,mt as g,ot as _,pt as v,s as y}from"./BEgaXznR.js";import{r as b}from"./D_lzQuKz.js";import{a as x,r as S}from"./CiY4sv7S.js";import{o as ee}from"./_volC2w7.js";import{t as C}from"./Cp-fpqdA.js";import{g as te,t as ne}from"./CLkZZdMV.js";import{t as re}from"./BUTMoBWE.js";import{a as ie,t as ae}from"./CHR4e5D6.js";var w=[[2.6,0,1],[1.9,28,.8],[1.35,-34,.7],[.9,12,.5]],T=[[4.7,20,.31,1],[3.4,95,.43,.9],[2.6,160,.57,.8],[1.9,60,.71,.55],[1.5,130,.9,.4]],oe=9.81,E=Math.PI*2,se=()=>({rise:0,brown:0,ice:0,leaves:0,windX:0,windZ:0,lake:w.map(()=>[0,0,0,0]),river:T.map(()=>[0,0,0,0])}),ce=(e,t,n)=>{let r=Math.min(Math.max((n-e)/(t-e),0),1);return r*r*(3-2*r)},le={spring:.16,summer:0,autumn:-.14,winter:-.18};function ue(e,t,n){let r=ce(.6,1,t.rain);e.rise=le[t.season]+.16*Math.min(t.rain/.6,1)+.75*r,e.brown=.22*Math.min(t.rain/.6,1)+.78*r,e.ice=t.season===`winter`?Math.min(.35+t.snow,1)*(1-t.wet):0,e.leaves=+(t.season===`autumn`),e.windX=t.windTo[0]*t.wind,e.windZ=t.windTo[1]*t.wind;let i=Math.min(.0016*t.wind**1.45,.06)*(1-e.ice*.7),a=Math.atan2(t.windTo[1],t.windTo[0]);return w.forEach(([t,r,o],s)=>{let c=E/t,l=a+r*Math.PI/180,u=e.lake[s];u[0]=Math.cos(l)*c,u[1]=Math.sin(l)*c,u[2]=-(Math.sqrt(oe*c)*n%E),u[3]=i*o}),T.forEach(([t,r,i,a],o)=>{let s=E/t,c=e.river[o];c[0]=Math.cos(r*Math.PI/180)*s,c[1]=Math.sin(r*Math.PI/180)*s,c[2]=i*E*n%E,c[3]=.055*a}),e}function de(e,t,n){let r=0;for(let i=0;i<e.length;i++){let a=e[i];r+=a[3]*Math.sin(a[0]*t+a[1]*n+a[2])}return r}var D={lake:w.length,river:T.length},O=e=>e.toFixed(4),k=`
uniform sampler2D tFlow, tBed;
 
uniform vec4 uFrame;
uniform vec2 uAtlas;
uniform float uRise, uBrown, uIce, uLeaves, uRain;
uniform vec2 uBreeze;
uniform vec4 uLake[${D.lake}], uRiver[${D.river}];

 
vec2 atlasAt(float slot, vec2 local) {
	return (vec2(mod(slot, ${O(60)}), floor(slot / ${O(60)})) * ${O(ne)} + 1.0 + local) / uAtlas;
}
 
vec4 bedAt(float slot, vec2 local) { return textureLod(tBed, atlasAt(slot, local), 0.0); }
 
vec4 flowAt(float slot, vec2 local) {
	vec4 v = textureLod(tFlow, atlasAt(slot, local), 0.0);
	return vec4((v.xy * 255.0 - 128.0) / 127.0 * ${O(6)}, v.zw);
}

float lumpy(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	vec4 v = fract(sin(vec4(0.0, 127.1, 311.7, 438.8) + dot(i, vec2(127.1, 311.7))) * 43758.5453);
	return mix(mix(v.x, v.y, f.x), mix(v.z, v.w, f.x), f.y) - 0.5;
}
 
float gnawed(vec2 at, float bed, float edge, float swing) {
	float where = smoothstep(0.75, 0.15, abs(bed + 0.05)) * smoothstep(0.0, 0.5, edge) * smoothstep(0.05, 0.15, swing);
	if (where <= 0.0) return 0.0;
	return where * mix(0.62, 0.16, smoothstep(0.3, 0.8, swing)) * (0.6 * lumpy(at * 0.83) + 0.4 * lumpy(at * 2.3));
}

 
float brokenAt(float slot, vec2 local, vec2 at, float swing) {
	vec2 off = 2.6 * vec2(lumpy(at * 0.31), lumpy(at * 0.31 + 17.0)) + 1.1 * vec2(lumpy(at * 1.3 + 5.0), lumpy(at * 1.3 + 31.0));
	off *= smoothstep(0.4, 0.8, swing);
	return textureLod(tFlow, atlasAt(slot, clamp(local + off, vec2(-0.9), vec2(32.9))), 0.0).z;
}

 
float stillness(float swing) { return clamp((0.12 - swing) / 0.1, 0.0, 1.0); }

 
vec3 heave(vec2 at, float still, float rough) {
	vec3 sum = vec3(0.0);
	if (still > 0.0)
		for (int i = 0; i < ${D.lake}; i++) {
			vec4 s = uLake[i];
			float turn = dot(s.xy, at) + s.z;
			sum += still * s.w * vec3(s.xy * cos(turn), sin(turn));
		}
	if (still < 1.0)
		for (int i = 0; i < ${D.river}; i++) {
			vec4 s = uRiver[i];
			float turn = dot(s.xy, at) + s.z;
			sum += (1.0 - still) * rough * s.w * vec3(s.xy * cos(turn), sin(turn));
		}
	return sum;
}
`,fe=`
uniform highp sampler2D tIndex;
 
vec2 tileAt(vec2 at) {
	vec2 cell = floor((at - uFrame.xy) / ${O(32)});
	if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= uFrame.z || cell.y >= uFrame.w) return vec2(-1.0, 0.0);
	return texelFetch(tIndex, ivec2(cell), 0).xy;
}
vec2 inTile(vec2 at) { return mod(at - uFrame.xy, ${O(32)}); }
 
float waterEdge(vec2 at) {
	float slot = tileAt(at).x;
	return slot < -0.5 ? -12.0 : bedAt(slot, inTile(at)).z;
}
`,A=Math.PI*2,pe=(e,t,n)=>{let r=Math.sin(e*127.1+t*311.7+n*74.7)*43758.5453;return r-Math.floor(r)};function j(e){let t=e+2,n=new Float32Array(t*t*2);for(let r=0;r<t;r++)for(let i=0;i<t;i++){let[a,o]=[(i-1+e)%e,(r-1+e)%e];n[(r*t+i)*2]=i-1+.1+.8*pe(a,o,e),n[(r*t+i)*2+1]=r-1+.1+.8*pe(a,o,e+1)}return(r,i)=>{let a=(r-Math.floor(r))*e,o=(i-Math.floor(i))*e,s=Math.floor(o)*t+Math.floor(a),c=9,l=9;for(let e=0;e<3;e++)for(let r=0;r<3;r++){let i=(s+e*t+r)*2,u=n[i]-a,d=n[i+1]-o,f=u*u+d*d;f<c?(l=c,c=f):f<l&&(l=f)}return 1-Math.min((Math.sqrt(l)-Math.sqrt(c))*1.5,1)}}function me(e){let t=new Float32Array(e*e),[n,r,i]=[j(7),j(17),j(41)];for(let a=0,o=0;a<e;a++)for(let s=0;s<e;s++,o++){let[c,l]=[s/e,a/e],u=c+.022*Math.sin(A*(2*l+c))+.008*Math.sin(A*(7*l-2*c)),d=l+.022*Math.sin(A*(3*c-l))+.008*Math.sin(A*(6*c+l)),f=Math.sin(A*(u+2*d))*Math.sin(A*(2*u-d)+1.3);t[o]=.4*n(u,d)+.3*r(u,d)+.2*i(u,d)+.13*f}let a=4096,o=new Uint32Array(4097),s=e=>Math.min(Math.max(Math.floor((e+.2)/1.3*a),0),4095);for(let e of t)o[s(e)+1]++;for(let e=1;e<=a;e++)o[e]+=o[e-1];return Uint8Array.from(t,e=>o[s(e)]/t.length*256)}function M(e){let t=e;return()=>{t=t+0x6d2b79f5|0;let e=Math.imul(t^t>>>15,1|t);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}function N(e,t){let n=new c(e,t,t,s);return n.wrapS=n.wrapT=d,n.magFilter=u,n.minFilter=_,n.generateMipmaps=!0,n.anisotropy=8,n.needsUpdate=!0,S(n)}var he=256;function ge(){let e=he,t=M(7),[n,r,i]=[new Float32Array(e*e),new Float32Array(e*e),new Float32Array(e*e)];for(let a=0;a<90;a++){let a=2+34*t()**1.7,o=(t()+t()+t()-1.5)*1.35,s=Math.round(a*Math.cos(o)),c=Math.round(a*Math.sin(o)),l=Math.hypot(s,c);if(l<1)continue;let u=l**-1.35,d=t()*Math.PI*2,[f,p]=[new Float32Array(e*2),new Float32Array(e*2)];for(let t=0;t<e;t++)f[t*2]=Math.sin(s*t*Math.PI*2/e+d),f[t*2+1]=Math.cos(s*t*Math.PI*2/e+d),p[t*2]=Math.sin(c*t*Math.PI*2/e),p[t*2+1]=Math.cos(c*t*Math.PI*2/e);for(let t=0,a=0;t<e;t++)for(let o=0;o<e;o++,a++){let e=f[o*2]*p[t*2+1]+f[o*2+1]*p[t*2],l=f[o*2+1]*p[t*2+1]-f[o*2]*p[t*2];i[a]+=u*e,n[a]+=u*s*l,r[a]+=u*c*l}}let a=e=>Math.sqrt(e.reduce((e,t)=>e+t*t,0)/e.length),[o,s]=[Math.hypot(a(n),a(r)),a(i)],c=new Uint8Array(e*e*4),l=me(e),u=e=>Math.min(Math.max(Math.round(e),0),255);for(let t=0;t<e*e;t++)c[t*4]=u(128+n[t]/o*45),c[t*4+1]=u(128+r[t]/o*45),c[t*4+2]=u(128+i[t]/s*42),c[t*4+3]=l[t];return N(c,e)}var _e=1024,P=2.6,F=[[178,172,158,30],[196,191,178,18],[214,210,199,8],[150,147,138,18],[165,153,131,11],[122,121,116,8],[92,93,92,4],[143,112,98,2],[128,134,118,3]];function ve(){let e=_e,n=M(23),r=new Float32Array(e*e).fill(-1),i=new Uint8Array(e*e*4);for(let t=0;t<e*e;t++){let e=96+n()*46;i.set([e,e*.95,e*.84,255],t*4)}let a=F.reduce((e,[,,,t])=>e+t,0),o=e/P;for(let t=0;t<12e3;t++){let s=(t<5e3?.006+n()*.011:.011+.052*n()**3.2)*o,c=s*(.58+.36*n()),l=n()*Math.PI,[u,d]=[Math.cos(l),Math.sin(l)],[f,p]=[n()*e,n()*e],m=n()*a,h=F.find(([,,,e])=>(m-=e)<=0)??F[0],g=.86+n()*.24,_=n()*.35,v=n()<.12?2+n()*3:0,y=Math.ceil(s),b=.08+n()*.6;for(let t=-y;t<=y;t++)for(let n=-y;n<=y;n++){let a=((n*u+t*d)/s)**2,o=((t*u-n*d)/c)**2,l=(a+o)*(1-b)+(a*a+o*o)*b;if(l>=1)continue;let m=_+Math.sqrt(1-l)*(.35+c/14),y=(p+t+e&1023)*e+(f+n+e&1023)|0;if(m<r[y])continue;r[y]=m;let x=g*(v&&Math.abs((n*u+t*d)/v%7)<.5?1.22:1)*(.52+.48*Math.min(1,(1-l)*3.5));i[y*4]=Math.min(h[0]*x,255),i[y*4+1]=Math.min(h[1]*x,255),i[y*4+2]=Math.min(h[2]*x,255)}}let s=new Uint8Array(e*e*4),c=(t,n)=>r[(n+e&1023)*e+(t+e&1023)];for(let t=0,n=0;t<e;t++)for(let i=0;i<e;i++,n++){let[e,a]=[c(i+1,t)-c(i-1,t),c(i,t+1)-c(i,t-1)];s[n*4]=Math.min(Math.max(128+e*150,0),255),s[n*4+1]=Math.min(Math.max(128+a*150,0),255),s[n*4+2]=Math.min(Math.max(r[n]*90,0),255),s[n*4+3]=255}let l=N(i,e);return l.colorSpace=t,{colour:l,shape:N(s,e)}}var ye=512,be=4.1,I=15,{floor:xe,sin:L,sqrt:Se,min:Ce}=Math;function we(){let e=M(41),t=new Float32Array(1575);for(let n=0;n<t.length;n+=7){let r=.03+.05*e()+(e()<.2?.3*e():0),i=[.08+.84*e(),.08+.84*e()];t.set([...i,.34*e()**2,r,e(),e()-.5,e()-.5],n)}return t}function Te(e){let t=we(),[n,r]=[new Float32Array(e*e),new Float32Array(e*e)],i=I/e,a=(t,n)=>Float32Array.from({length:e},(r,i)=>t*L(i*n/e*Math.PI*2)),[o,s,c,l]=[a(3,9),a(3,11),a(1,31),a(1,27)],u=Math.PI*2;for(let a=0,d=0;a<e;a++)for(let f=0;f<e;f++,d++){let p=f*i+.05*L(f*31/e*u+o[a])+.012*l[a],m=a*i+.05*L(a*27/e*u+s[f])+.012*c[f],[h,g]=[xe(p),xe(m)],_=9,v=9,y=0,b=0,x=0;for(let e=g-2;e<=g+2;e++){let n=(e+I)%I*I;for(let r=h-2;r<=h+2;r++){let i=(n+(r+I)%I)*7,a=p-r-t[i],o=m-e-t[i+1],s=a*a+o*o;if(s>4)continue;let c=Se(s)-t[i+2];c<_?(v=_,_=c,y=i,b=a,x=o):c<v&&(v=c)}}let S=(v-_)/2-t[y+3];if(S<=0)continue;let ee=1-(1-Ce(S/.13,1))**2,C=t[y+4],te=t[y+5]*b+t[y+6]*x;n[d]=ee*(.72+.28*C+.45*te),r[d]=C}return{high:n,tone:r}}function Ee(){let e=ye,{high:t,tone:n}=Te(e),r=new Uint8Array(e*e*4),i=(n,r)=>t[(r+e&511)*e+(n+e&511)],a=e=>Math.min(Math.max(Math.round(e),0),255);for(let o=0,s=0;o<e;o++)for(let c=0;c<e;c++,s++)r[s*4]=a(128+(i(c+1,o)-i(c-1,o))*130),r[s*4+1]=a(128+(i(c,o+1)-i(c,o-1))*130),r[s*4+2]=a(n[s]*255),r[s*4+3]=a(t[s]*215);return N(r,e)}var De=1.5,Oe=`
flat varying vec2 vTile;
centroid varying vec2 vLocal;

 
vec3 waterUp;
float isWater, waterRough, waterFlat, snowHere, wetHere;

uniform sampler2D tPebble, tPebbleShape, tBlocks;
 
uniform vec3 uTurf, uStraw;
uniform float uFallen;

 
vec3 stonesAt(vec2 at, vec2 gx, vec2 gy, out vec2 lean) {
	const float span = ${P.toFixed(2)};
	vec3 small = textureGrad(tPebble, at / span, gx / span, gy / span).rgb;
	const mat2 turned_ = mat2(0.8, 0.6, -0.6, 0.8);
	const float cobbles = ${(P*De).toFixed(2)};
	vec2 big = at * turned_ / cobbles;
	vec3 large = textureGrad(tPebble, big, gx * turned_ / cobbles, gy * turned_ / cobbles).rgb;
	float which = smoothstep(0.38, 0.68, cityNoise(at * 0.23) * 0.6 + cityNoise(at * 0.9) * 0.4);
	vec2 a = textureGrad(tPebbleShape, at / span, gx / span, gy / span).rg;
	vec2 b = textureGrad(tPebbleShape, big, gx / span, gy / span).rg;
	lean = (mix(a, transpose(turned_) * b, which) * 255.0 - 128.0) / 100.0;
	
	float close = smoothstep(0.004, 0.0015, max(length(gx), length(gy)));
	return mix(small, large, which) * (1.0 + close * (0.55 * cityNoise(at * 310.0) + 0.35 * cityNoise(at * 131.0 + 7.0) - 0.45));
}
 
vec4 blocksAt(vec2 at, vec2 gx, vec2 gy) {
	const float span = ${be.toFixed(2)};
	vec2 bent = at + 0.02 * (vec2(cityNoise(at * 17.0), cityNoise(at * 17.0 + 9.0)) - 0.5);
	return textureGrad(tBlocks, bent / span, gx / span, gy / span);
}
float dressedAt(float stony) { return smoothstep(0.62, 0.78, stony); }
 
float heapedAt(float stony) { return dressedAt(stony) * smoothstep(0.96, 0.88, stony); }

 
float knobs(vec2 at, float stony, vec2 gx, vec2 gy) {
	float broad = (cityNoise(at * 0.47) - 0.5) * 0.13 + (cityNoise(at * 1.7) - 0.5) * 0.09;
	float set_ = dressedAt(stony);
	float loose = 0.0;
	if (set_ < 1.0) {
		vec2 big = at * mat2(0.8, 0.6, -0.6, 0.8) / ${(P*De).toFixed(2)};
		loose = (textureGrad(tPebbleShape, big, gx / 7.0, gy / 7.0).b - 0.3) * 0.09;
	}
	float laid = 0.0;
	if (set_ > 0.0) laid = (blocksAt(at, gx, gy).a - 0.45) * mix(0.07, 0.24, heapedAt(stony));
	return broad + mix(loose, laid, set_);
}

 
vec3 gravelAt(vec2 at, float high, float patchy, float pixel, vec2 gx, vec2 gy, out vec2 lean) {
	vec3 stones = stonesAt(at, gx, gy, lean) * vec3(1.16, 1.11, 1.02);
	
	float sand = smoothstep(0.54, 0.7, cityNoise(at * RUNS * vec2(0.05, 0.19) + 11.0) * 0.72 + patchy * 0.28);
	float bare = sand * smoothstep(0.75, 0.35, dot(stones, vec3(0.8)) + 0.2 * cityNoise(at * 9.0));
	stones = mix(stones, vec3(0.4, 0.355, 0.28) * (0.86 + 0.28 * cityNoise(at * 31.0)), bare * 0.85);
	lean *= 1.0 - 0.8 * bare;
	
	
	for (int i = 0; i < 2; i++) {
		vec2 q = at * mat2(0.94, 0.34, -0.34, 0.94) * (i == 0 ? 1.7 : 3.9) + float(i) * 5.3, cell = floor(q);
		float roll = chance(cell), odd = chance(cell + 3.3);
		vec2 to = fract(q) - 0.5 - 0.44 * (vec2(odd, chance(cell + 6.1)) - 0.5);
		float off = length(to * vec2(1.0, 1.2 + 0.7 * odd)) / (0.13 + 0.15 * roll * roll);
		float there = step(0.45, fract(roll * 7.7)) * smoothstep(0.25, 0.08, pixel * (i == 0 ? 1.0 : 2.2));
		stones *= 1.0 - 0.45 * there * smoothstep(1.45, 0.95, off);
		vec3 own = mix(vec3(0.2, 0.19, 0.175), vec3(0.56, 0.54, 0.49), roll) * (0.8 + 0.4 * cityNoise(at * 23.0));
		stones = mix(stones, own * (1.08 - 0.3 * off * off), there * smoothstep(1.0, 0.86, off));
	}
	
	
	float patches = 0.36 * cityNoise(at * 1.1 + 5.0) + 0.34 * cityNoise(at * 3.3)
		+ 0.3 * mix(cityNoise(at * 9.7), 0.5, smoothstep(0.03, 0.12, pixel));
	stones *= 1.0 + (smoothstep(0.3, 0.7, patches) - 0.5) * mix(0.1, 0.4, smoothstep(0.01, 0.05, pixel));
	float twigs = smoothstep(0.05, 0.0, abs(high - 0.3 - (patchy - 0.5) * 0.22)) * smoothstep(0.42, 0.62, cityNoise(at * 5.3 + 60.0));
	return mix(stones, vec3(0.105, 0.085, 0.06), twigs * 0.6);
}

 
vec3 masonryAt(vec2 at, float high, float heaped, float patchy, float pixel, vec2 gx, vec2 gy, out vec2 lean) {
	vec4 b = blocksAt(at, gx, gy);
	float far_ = smoothstep(0.06, 0.4, pixel);
	float block = mix(smoothstep(0.02, 0.16, b.a), 0.62, far_);
	float grain = 0.75 + 0.5 * mix(cityNoise(at * 41.0) * 0.5 + cityNoise(at * 13.0) * 0.5, 0.5, smoothstep(0.02, 0.1, pixel));
	float scoured = smoothstep(0.4, 0.64, cityNoise(at * RUNS * vec2(0.11, 0.24) + 3.0) * 0.62 + cityNoise(at * 0.83) * 0.38);
	scoured = max(scoured, heaped * 0.55);
	
	float silt = smoothstep(0.42, 0.66, cityNoise(at * RUNS * vec2(0.16, 0.41) + 50.0) * 0.55 + cityNoise(at * 1.9 + 8.0) * 0.45) * (1.0 - heaped);
	block *= 1.0 - silt * smoothstep(0.95, 0.55, b.a + 0.5 * (cityNoise(at * 7.0) - 0.5));
	vec3 pale = mix(vec3(0.33, 0.305, 0.265), vec3(0.62, 0.585, 0.52), mix(b.b, 0.5, far_ * 0.6));
	vec3 film = mix(vec3(0.27, 0.235, 0.19), vec3(0.36, 0.32, 0.265), b.b);
	vec3 stone = mix(film, pale, scoured * (0.35 + 0.65 * smoothstep(0.25, 0.6, b.b + patchy * 0.5)));
	vec3 mortar = mix(vec3(0.225, 0.198, 0.16), vec3(0.4, 0.37, 0.32), scoured * 0.6);
	mortar *= 0.8 + 0.4 * cityNoise(at * 23.0);
	
	mortar = mix(mortar, vec3(0.12, 0.105, 0.085), heaped * 0.8);
	vec3 colour = mix(mortar, stone, block) * grain;
	float weeds = smoothstep(0.6, 0.78, cityNoise(at * 0.62 + 20.0) * 0.55 + cityNoise(at * 2.9) * 0.45);
	colour = mix(colour, uTurf * 0.9, weeds * (1.0 - 0.75 * block) * smoothstep(0.25, 0.6, high));
	colour *= mix(1.0, 0.62 + 0.38 * smoothstep(0.0, 0.5, b.a), 1.0 - far_);
	lean = (b.rg * 255.0 - 128.0) / 100.0 * mix(1.1, 1.8, heaped);
	return colour;
}

 
float solid(vec3 p) {
	float y = floor(p.y), f = fract(p.y);
	return mix(cityNoise(p.xz + y * vec2(37.2, 17.7)), cityNoise(p.xz + (y + 1.0) * vec2(37.2, 17.7)), f * f * (3.0 - 2.0 * f));
}
 
vec3 grownAt(vec2 at, float high, float steep, float stony, vec2 rises, float pixel) {
	
	vec2 bent = at + 0.09 * vec2(cityNoise(at * 5.1), cityNoise(at * 5.1 + 23.0)) + 0.02 * vec2(cityNoise(at * 27.0 + 3.0), cityNoise(at * 27.0 + 41.0));
	vec3 p = vec3(bent.x, high, bent.y);
	const mat3 a = mat3(0.8, 0.0, 0.6, 0.0, 1.0, 0.0, -0.6, 0.0, 0.8), b = mat3(0.28, 0.0, 0.96, 0.0, 1.0, 0.0, -0.96, 0.0, 0.28);
	float wide = cityNoise(at * 0.31), clump = solid(a * p * 1.9), tuft = solid(b * p * 6.1);
	float fine = mix(solid(a * p * 19.0) * 0.6 + solid(b * p * 47.0) * 0.4, 0.5, smoothstep(0.015, 0.07, pixel));
	float dry = smoothstep(0.45, 0.9, wide * 0.4 + clump * 0.35 + fine * 0.35);
	vec3 grass = mix(uTurf, uStraw * 0.8, dry * 0.5);
	grass *= 0.42 + 0.44 * clump + 0.3 * tuft + 0.55 * (fine - 0.3);
	vec3 earth = mix(vec3(0.105, 0.083, 0.058), vec3(0.27, 0.222, 0.16), tuft * 0.45 + fine * 0.55);
	
	earth = mix(earth * 1.5, earth, max(steep, smoothstep(0.5, 1.1, high)));
	
	float crumbs = smoothstep(0.62, 0.8, solid(b * p * 23.0) * 0.6 + tuft * 0.4) * (1.0 - smoothstep(0.02, 0.08, pixel));
	earth = mix(earth, vec3(0.34, 0.3, 0.23), crumbs * 0.6);
	earth = mix(earth, uTurf * 0.7, smoothstep(0.55, 0.75, clump * 0.5 + cityNoise(at * 0.9 + 30.0) * 0.5) * 0.6);
	
	float washed = smoothstep(0.16, -0.1, high - 0.2 - (clump - 0.5) * 0.5 - (tuft - 0.5) * 0.3 - (wide - 0.5) * 0.5);
	float worn = smoothstep(0.02, ${te.toFixed(2)}, stony) * (0.55 + 0.6 * tuft);
	float bare = clamp(max(washed, worn) + 0.25 * steep * (tuft - 0.5), 0.0, 1.0);
	vec3 colour = mix(grass, earth, smoothstep(0.3, 0.6, bare + (fine - 0.5) * 0.5));
	
	float many = clamp(uFallen * mix(1.0, 3.6, wide * 0.6 + clump * 0.4) - 0.09, 0.0, 0.8);
	vec2 flat_ = abs(rises.x) > 1.2 && abs(rises.x) > abs(rises.y) ? vec2(at.y, high) : abs(rises.y) > 1.2 ? vec2(at.x, high) : at;
	vec3 litter = colour;
	
	for (int i = 0; i < 2; i++) {
		vec2 q = flat_ * (i == 0 ? 13.0 : 10.0) + float(i) * 7.3;
		vec2 cell = floor(q);
		float roll = chance(cell), turn = roll * 57.0;
		vec2 to = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (fract(q) - 0.5 - 0.3 * (vec2(chance(cell + 1.7), chance(cell + 5.1)) - 0.5));
		
		to *= 1.2 + 1.5 * chance(cell + 8.3);
		to.y += (roll - 0.5) * 1.1 * to.x * to.x;
		float broad = (0.3 - 1.25 * to.x * to.x) * (0.6 + 0.6 * chance(cell + 4.4));
		float leaf = step(chance(cell + 2.9), many) * smoothstep(-0.02, 0.03 + pixel * 4.0, broad - abs(to.y));
		vec3 tint = i == 0 ? mix(vec3(0.13, 0.08, 0.042), vec3(0.27, 0.175, 0.09), roll) : mix(vec3(0.24, 0.13, 0.045), vec3(0.45, 0.3, 0.085), roll * roll);
		
		litter = mix(litter, tint * (0.75 + 0.4 * fine) * (to.y > 0.0 ? 1.0 : 0.72), leaf);
	}
	return mix(litter, mix(colour, vec3(0.3, 0.19, 0.075), many * 0.75), smoothstep(0.02, 0.07, pixel));
}

 
vec3 bankAt(vec2 at, float high, float stony, vec2 rises, vec2 gx, vec2 gy, out vec2 lean) {
	float slope = length(rises), steep = smoothstep(0.2, 0.5, slope);
	float pixel = max(length(gx), length(gy));
	float patchy = cityNoise(at * 0.8) * 0.6 + cityNoise(at * 3.7) * 0.4;
	float dressed = dressedAt(stony);
	float gravel = smoothstep(0.18, 0.42, stony + (patchy - 0.5) * 0.24);
	
	gravel *= 1.0 - steep * mix(0.6, 1.0, smoothstep(0.05, 0.3, high + (patchy - 0.5) * 0.3)) * (1.0 - dressed);
	vec3 colour = vec3(0.0);
	lean = vec2(0.0);
	if (dressed < 1.0) {
		vec3 grown = gravel < 1.0 || high > 0.3 ? grownAt(at, high, steep, stony, rises, pixel) : vec3(0.0);
		vec3 stones = gravelAt(at, high, patchy, pixel, gx, gy, lean);
		
		float weeds = smoothstep(0.62, 0.8, cityNoise(at * 0.35 + 40.0) * 0.6 + patchy * 0.4) * smoothstep(0.35, 0.7, high);
		colour = mix(grown, stones, gravel * (1.0 - 0.75 * weeds));
		lean *= gravel * (1.0 - 0.7 * weeds);
	}
	if (dressed > 0.0) {
		vec2 blockLean;
		float heaped = heapedAt(stony);
		vec3 built = masonryAt(at, high, heaped, patchy, pixel, gx, gy, blockLean);
		if (heaped > 0.0) {
			
			const mat2 askew = mat2(0.94, 0.34, -0.34, 0.94) * 1.9;
			vec2 fillLean;
			vec3 fill = masonryAt(askew * at, high, 1.0, patchy, pixel, askew * gx, askew * gy, fillLean);
			built = mix(built, fill, heaped);
			blockLean = mix(blockLean, fillLean * askew / 1.9, heaped);
		}
		colour = mix(colour, built, dressed);
		lean = mix(lean, blockLean, dressed);
	}
	return colour;
}


 
float nets(vec2 at, vec2 flow, vec2 gx, vec2 gy) {
	float a = ripple(at - flow * 0.12 * sin(uTime * 0.9) + uTime * vec2(0.11, 0.07), 1.7, gx, gy).z;
	float b = ripple(at.yx * vec2(1.0, -1.0) - uTime * vec2(0.09, -0.12) + 5.0, 1.3, gx, gy).z;
	float line = max(1.0 - abs(a + b) * 0.75, 0.0);
	return line * line;
}
 
vec4 leavesOn(vec2 at, float edge, float pixel) {
	float many = uLeaves * mix(0.16, 0.6, smoothstep(10.0, 0.5, edge)) * smoothstep(0.3, 0.75, cityNoise(at * 0.12 + 3.0) + 0.15);
	if (many < 0.01) return vec4(0.0);
	vec2 p = (at - uBreeze * 0.012 * uTime) * 3.1;
	vec2 cell = floor(p);
	float roll = chance(cell);
	vec2 to = fract(p) - 0.5 - 0.5 * (vec2(chance(cell + 3.1), chance(cell + 7.7)) - 0.5);
	float turn = roll * 40.0;
	to = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * to;
	float shape = smoothstep(0.15, 0.1, length(to * vec2(1.0, 1.9)));
	vec3 colour = mix(vec3(0.42, 0.21, 0.05), vec3(0.5, 0.36, 0.08), chance(cell + 1.3));
	colour = mix(colour, vec3(0.16, 0.09, 0.04), step(0.7, chance(cell + 5.9)));
	float close = smoothstep(0.35, 0.1, pixel * 3.1);
	return vec4(colour, (roll < many ? shape : 0.0) * close + many * 0.07 * (1.0 - close));
}

 
void waterKind(float still, float stony, out vec3 swallow, out vec3 own, out float murk) {
	
	swallow = mix(vec3(0.66, 0.4, 0.5), vec3(0.72, 0.46, 0.95), still);
	own = mix(vec3(0.118, 0.146, 0.118), vec3(0.036, 0.044, 0.021), still);
	murk = 0.95;
	
	swallow = mix(swallow, vec3(1.6, 1.9, 2.6), uBrown * (1.0 - still));
	own = mix(own, vec3(0.25, 0.243, 0.196), uBrown * (1.0 - still));
	murk = mix(murk, 6.0, uBrown * (1.0 - still));
}

 
vec3 waterColour() {
	vec2 at = vCity.xz;
	vec2 gx = dFdx(at), gy = dFdy(at);
	float pixel = max(length(gx), length(gy));
	
	if (isnan(pixel) || pixel > 60.0) {
		gx = vec2(60.0, 0.0);
		gy = vec2(0.0, 60.0);
		pixel = 60.0;
	}
	vec4 bed = bedAt(vTile.x, vLocal);
	if (bed.z < -0.07) discard;
	bed.y += gnawed(at, bed.y, bed.z, bed.w);
	vec4 flow = flowAt(vTile.x, vLocal);
	flow.z = brokenAt(vTile.x, vLocal, at, bed.w);
	float still = stillness(bed.w);
	
	vec4 e = bedAt(vTile.x, vLocal + vec2(0.5, 0.0)), w = bedAt(vTile.x, vLocal - vec2(0.5, 0.0));
	vec4 n = bedAt(vTile.x, vLocal - vec2(0.0, 0.5)), s = bedAt(vTile.x, vLocal + vec2(0.0, 0.5));
	vec2 falls = vec2(e.x - w.x, s.x - n.x), rises = falls + vec2(e.y - w.y, s.y - n.y);
	vec3 wave = eisbachWave(at);
	float deep = bed.w * uRise - bed.y + max(wave.x, 0.0);
	vec3 toEye = normalize(cameraPosition - vCity);
	Skin skin = skinAt(at, gx, gy, flow.xy, flow.z, wave.y, still, deep, bed.z);
	skin = withWave(skin, at, wave);
	
	float lap = 0.018 * sin(uTime * 1.4 + cityNoise(at * 1.7) * 9.0) * (0.4 + flow.z);
	
	float dry = -deep;
	if (abs(deep) < 0.45) dry += knobs(at, flow.w, gx, gy) * smoothstep(0.45, 0.2, abs(deep)) * (1.0 - still);
	isWater = smoothstep(-0.006, 0.022 + pixel * 0.04, lap - dry);
	
	
	float ashore = smoothstep(0.2, 0.45, length(vec2(e.y - w.y, s.y - n.y)));
	isWater *= 1.0 - ashore * smoothstep(0.05, 0.16, vCity.y - vTile.y - bed.x - bed.w * uRise - wave.x);
	vec2 stoneLean;
	vec3 bank = vec3(0.0);
	stoneLean = vec2(0.0);
	
	if (isWater < 1.0) bank = bankAt(at, dry, flow.w, rises, gx, gy, stoneLean);
	
	float soaks = dressedAt(flow.w);
	float damp = smoothstep(mix(0.2, 0.42, soaks), mix(0.02, 0.16, soaks), dry + (cityNoise(at * 5.0) - 0.5) * 0.12 + (cityNoise(at * 0.7) - 0.5) * 0.1);
	
	wetHere = max(uWet, damp * mix(0.2, 0.5, soaks)) * (1.0 - isWater);
	snowHere = uSnow * smoothstep(0.1, 0.3, dry) * (1.0 - isWater);
	bank *= 1.0 - mix(0.3, 0.5, soaks) * damp * vec3(0.94, 1.0, 1.1);
	
	vec2 lie = rises * min(1.0, 0.75 / max(length(rises), 1e-3));
	vec3 bankUp = normalize(vec3(-lie.x - stoneLean.x * 0.55, 1.0, -lie.y - stoneLean.y * 0.55));
	waterRough = 0.92;
	waterFlat = 0.0;
	waterUp = bankUp;
	if (isWater <= 0.0) return bank;

	vec2 slope = falls + skin.slope;
	vec3 up = normalize(vec3(-slope.x, 1.0, -slope.y));
	
	vec3 eased = normalize(vec3(-slope.x * 0.6, 1.0, -slope.y * 0.6));
	vec3 below = refract(-toEye, eased, 0.752);
	float dive = max(-below.y, 0.25);
	vec2 shift = below.xz / dive * min(deep, 1.6);
	vec4 under = bedAt(vTile.x, clamp(vLocal + shift, vec2(-0.9), vec2(32.9)));
	float there = max(under.w * uRise - under.y + max(wave.x, 0.0), 0.0);
	there = mix(deep, there, 0.7);
	vec2 bedPlace = at + below.xz / dive * there;
	vec3 swallow, own;
	float murk;
	waterKind(still, flow.w, swallow, own, murk);
	vec2 lean;
	
	float shaken = 1.05 + 5.0 * smoothstep(0.1, 0.6, flow.z) * smoothstep(0.1, 0.5, there);
	vec3 stones = stonesAt(bedPlace, gx * shaken, gy * shaken, lean);
	
	float coat = smoothstep(0.03, 0.4, there) * (0.45 + 0.5 * cityNoise(bedPlace * 0.7));
	vec3 bottom = stones * mix(vec3(0.6), vec3(0.47, 0.48, 0.37), coat);
	vec3 mud = vec3(0.17, 0.15, 0.085) * (0.7 + 0.6 * cityNoise(bedPlace * 1.9));
	bottom = mix(mud, bottom, max(smoothstep(0.1, 0.45, flow.w), 1.0 - still) * (1.0 - 0.75 * still));
	float bright = smoothstep(2.4, 0.15, there) * smoothstep(0.12, 0.02, pixel) * smoothstep(0.03, 0.2, there);
	bright *= 1.0 - 0.85 * smoothstep(0.12, 0.45, flow.z);
	bottom *= 1.0 + bright * (nets(bedPlace, flow.xy, gx, gy) * 1.1 - 0.24) * (1.0 - uBrown);
	float path = there * (1.0 / dive + 1.12);
	vec3 seen = bottom * exp(-swallow * path) + own * (1.0 - exp(-murk * path));
	seen = mix(seen, mix(vec3(0.235, 0.29, 0.23), own * 1.25, uBrown), skin.milk * 0.72);
	float foam = skin.foam * (0.62 + 0.38 * skin.bubbles);
	vec3 froth = mix(vec3(0.36, 0.42, 0.37), vec3(0.84, 0.86, 0.85), skin.bubbles) * mix(vec3(1.0), vec3(0.88, 0.8, 0.66), uBrown);
	vec4 leaf = leavesOn(at, bed.z, pixel) * vec4(1.0, 1.0, 1.0, still);
	seen = mix(seen, leaf.rgb, leaf.a);
	seen = mix(seen, froth, foam);
	
	float calm = 1.0 - smoothstep(0.3, 1.0, length(flow.xy));
	float reach = uIce * calm * (mix(1.5, 11.0, still) + (cityNoise(at * 0.6) + cityNoise(at * 2.3) * 0.5 - 0.7) * mix(1.4, 5.0, still));
	float ice = uIce > 0.0 ? smoothstep(0.0, 0.12 + pixel, reach - bed.z) : 0.0;
	float cracks = smoothstep(0.03, 0.0, abs(cityNoise(at * 0.9 + 9.0) - 0.5)) * 0.25;
	seen = mix(seen, vec3(0.42, 0.47, 0.49) * (0.8 + 0.3 * cityNoise(at * 1.3)) + cracks, ice * 0.8);
	snowHere = max(snowHere, ice * smoothstep(0.3, 0.9, uSnow) * 0.9);

	float dull = max(foam, max(ice * 0.9, leaf.a));
	waterFlat = isWater * (1.0 - dull);
	waterRough = mix(waterRough, mix(clamp(sqrt(0.003 + skin.lost * 1.6), 0.055, 0.42), mix(0.75, 0.3, ice), dull), isWater);
	up = normalize(mix(up, vec3(0.0, 1.0, 0.0), ice * 0.93));
	waterUp = normalize(mix(bankUp, upright(up, toEye), isWater));
	return mix(bank, seen, isWater);
}
`,ke=10,Ae=.42,R=9,je=1.18,z=.6,B=7,Me=class{rings=new Float32Array(192).fill(0);alive=0;dropped=new Float64Array(192);next=0;followers=new Map;spot={x:0,z:0};follow(e,t,n=1){this.followers.set(e,{path:t,strength:n})}forget(e){this.followers.delete(e)}drop(e,t,n,r=1){let i=this.next*4;this.dropped[i]=e,this.dropped[i+1]=t,this.dropped[i+2]=n,this.dropped[i+3]=r,this.next=(this.next+1)%48}update(e,t,n){this.alive=0;for(let t=0;t<48;t++){let n=t*4,r=e-this.dropped[n+2];this.dropped[n+3]>0&&r>=0&&r<R&&this.put(this.dropped[n],this.dropped[n+1],this.dropped[n+2],this.dropped[n+3])}let{spot:r}=this;for(let{path:i,strength:a}of this.followers.values()){if(i(e,r),Math.abs(r.x-t)>160||Math.abs(r.z-n)>160)continue;let o=Math.floor(e/Ae);for(let e=0;e<ke&&this.alive<48;e++){let t=(o-e)*Ae;i(t,r),this.put(r.x,r.z,t,a)}}}put(e,t,n,r){if(this.alive>=48)return;let i=this.alive++*4;this.rings[i]=e,this.rings[i+1]=t,this.rings[i+2]=n,this.rings[i+3]=r}height(e,t,n){let r=0;for(let i=0;i<this.alive*4;i+=4){let a=e-this.rings[i],o=t-this.rings[i+1],s=n-this.rings[i+2],c=1.4+z*s*1.5,l=a*a+o*o;if(s<0||s>R||l>c*c*4)continue;let u=Math.sqrt(l),d=.35+.13*s,f=(u-.2-z*s)/d;r+=this.rings[i+3]*.035*Math.cos(B*(u-je*s))/(1+.55*s)*Math.exp(-f*f)*(1-s/R)}return r}},Ne=new Me,Pe=`
uniform vec4 uRings[48];
uniform int uRingCount;
 
vec3 ringsOn(vec2 at) {
	vec3 sum = vec3(0.0);
	for (int i = 0; i < uRingCount; i++) {
		vec4 ring = uRings[i];
		vec2 to = at - ring.xy;
		float age = uTime - ring.z;
		float reach = 2.8 + ${(z*3).toFixed(3)} * age;
		float off2 = dot(to, to);
		if (off2 > reach * reach || age > ${R.toFixed(1)}) continue;
		float off = sqrt(off2) + 1e-4;
		float front = (off - 0.2 - ${z.toFixed(3)} * age) / (0.35 + 0.13 * age);
		float high = ring.w * 0.035 / (1.0 + 0.55 * age) * exp(-front * front) * (1.0 - age / ${R.toFixed(1)});
		float turn = ${B.toFixed(1)} * (off - ${je.toFixed(3)} * age);
		sum += vec3(-sin(turn) * ${B.toFixed(1)} * high * to / off, cos(turn) * high);
	}
	return sum;
}
`,V={at:[911.4,-680.4],down:[.02,-.9998],half:5.9,crest:.93,trough:.22,speed:4.2},H=(e,t)=>Math.exp(-((e/t)**2)),Fe=e=>e*e*(1+1.5*Math.max(e,0)),Ie=(e,t,n)=>{let r=Math.min(Math.max((n-e)/(t-e),0),1);return r*r*(3-2*r)};function Le(e,t,n,r){let i=e-V.at[0],a=t-V.at[1];if(i*i+a*a>700)return!1;let o=i*V.down[0]+a*V.down[1],s=a*V.down[0]-i*V.down[1],c=Math.min(Math.max(s/V.half,-1),1),l=o+Fe(c)-.16*Math.sin(s*.62+.8)-.07*Math.sin(n*2.3+s),u=1+.05*Math.sin(n*1.7+s*.7)+.035*Math.sin(n*2.9-s*1.3),d=Ie(.35,.8,Math.abs(c)),f=V.crest*u*(1-.24*d),p=.7-1.5*d;return r.foam=Ie(p,p+.6,l)*Math.exp(-Math.max(l-2,0)/6.5),r.lift=f*H(l,l<0?1.5:1.25)-V.trough*H(l+3,1.7)-.17*H(l-3,1.2)+.22*H(l-5.3,1.4)+.1*H(l-9.4,1.6)+r.foam*(.09*Math.sin(1.9*l-5.1*n+2.1*Math.sin(.9*s+1.3*n))+.07*Math.sin(1.7*s+1.9*n+.8*l)*Math.sin(.9*l-3.3*n)+.03*Math.sin(4.3*l-8.7*n+2.7*s)),r.speed=V.speed*H(Math.min(l+1,0),5)*(l>0?Math.exp(-l/6):1),!0}var U=e=>e.toFixed(4),Re=`
float bump_(float u, float wide) { return exp(-(u * u) / (wide * wide)); }
 
vec3 eisbachWave(vec2 at) {
	vec2 p = at - vec2(${U(V.at[0])}, ${U(V.at[1])});
	if (dot(p, p) > 700.0) return vec3(0.0);
	vec2 down = vec2(${U(V.down[0])}, ${U(V.down[1])});
	float v = p.y * down.x - p.x * down.y;
	float e = clamp(v / ${U(V.half)}, -1.0, 1.0);
	float u = dot(p, down) + e * e * (1.0 + 1.5 * max(e, 0.0)) - 0.16 * sin(v * 0.62 + 0.8) - 0.07 * sin(uTime * 2.3 + v);
	float breath = 1.0 + 0.05 * sin(uTime * 1.7 + v * 0.7) + 0.035 * sin(uTime * 2.9 - v * 1.3);
	float shoulder = smoothstep(0.35, 0.8, abs(e));
	float high = ${U(V.crest)} * breath * (1.0 - 0.24 * shoulder);
	float start = 0.7 - 1.5 * shoulder;
	float foam = smoothstep(start, start + 0.6, u) * exp(-max(u - 2.0, 0.0) / 6.5);
	float lift = high * bump_(u, u < 0.0 ? 1.5 : 1.25) - ${U(V.trough)} * bump_(u + 3.0, 1.7)
		- 0.17 * bump_(u - 3.0, 1.2) + 0.22 * bump_(u - 5.3, 1.4) + 0.1 * bump_(u - 9.4, 1.6)
		+ foam * (0.09 * sin(1.9 * u - 5.1 * uTime + 2.1 * sin(0.9 * v + 1.3 * uTime))
			+ 0.07 * sin(1.7 * v + 1.9 * uTime + 0.8 * u) * sin(0.9 * u - 3.3 * uTime)
			+ 0.03 * sin(4.3 * u - 8.7 * uTime + 2.7 * v));
	float glass = smoothstep(-9.0, -7.0, u) * (1.0 - smoothstep(start - 0.3, start + 0.3, u));
	return vec3(lift, foam, glass);
}
`,ze=`
uniform sampler2D tRipple;
${Re}
${Pe}
 
vec3 sound(vec3 light, float most) {
	float sum = light.r + light.g + light.b;
	return isnan(sum) || isinf(sum) ? vec3(0.0) : clamp(light, vec3(0.0), vec3(most));
}
struct Skin {
	 
	vec2 slope;
	 
	float lost;
	 
	float foam;
	 
	float bubbles;
	 
	float milk;
};
 
const mat2 RUNS = mat2(0.42, -0.91, 0.91, 0.42);

float chance(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloudy(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(chance(i), chance(i + vec2(1, 0)), f.x),
		mix(chance(i + vec2(0, 1)), chance(i + vec2(1, 1)), f.x), f.y);
}
 
vec4 ripple(vec2 at, vec2 span, vec2 gx, vec2 gy) {
	vec4 v = textureGrad(tRipple, at * RUNS / span, gx * RUNS / span, gy * RUNS / span);
	return (v * 255.0 - 128.0) / ${45 .toFixed(1)};
}
 
vec3 upright(vec3 up, vec3 toEye) {
	vec3 ray = reflect(-toEye, up);
	if (ray.y >= 0.03) return up;
	return normalize(normalize(vec3(ray.x, 0.03, ray.z)) + toEye);
}
 
vec4 carried(vec2 at, vec2 flow, vec2 span, float beat, vec2 gx, vec2 gy) {
	float turn = uTime / beat + cloudy(at * 0.21) * 0.9;
	float a = fract(turn), b = fract(turn + 0.5);
	float w = abs(a * 2.0 - 1.0);
	vec4 one = ripple(at - flow * (a - 0.5) * beat + floor(turn) * 3.7, span, gx, gy);
	vec4 two = ripple(at - flow * (b - 0.5) * beat + floor(turn + 0.5) * 3.7 + 19.0, span, gx, gy);
	vec4 v = one * (1.0 - w) + two * w;
	v /= sqrt(w * w + (1.0 - w) * (1.0 - w));
	return vec4(v.xy * transpose(RUNS), v.zw);
}
vec4 ripple(vec2 at, float span, vec2 gx, vec2 gy) { return ripple(at, vec2(span), gx, gy); }
vec4 carried(vec2 at, vec2 flow, float span, float beat, vec2 gx, vec2 gy) {
	return carried(at, flow, vec2(span), beat, gx, gy);
}
 
vec2 pattering(vec2 at) {
	vec2 lean = vec2(0.0);
	for (int i = 0; i < 2; i++) {
		vec2 p = at * (2.4 + float(i) * 1.9) + float(i) * 17.3;
		vec2 cell = floor(p);
		float when = uTime * 1.3 + chance(cell) * 7.0;
		float age = fract(when);
		vec2 to = fract(p) - 0.5 - 0.3 * (vec2(chance(cell + floor(when)), chance(cell - floor(when))) - 0.5);
		float away = length(to);
		float off = away - age * 0.45;
		lean += to / max(away, 1e-3) * sin(off * 60.0) * smoothstep(0.09, 0.0, abs(off)) * (1.0 - age);
	}
	return lean;
}
 
float gone(float span, float pixel) { return smoothstep(span * 0.02, span * 0.2, pixel); }
 
vec2 frothOf(vec4 coarse, vec4 fine, float many, float pixel) {
	float lace = 0.5 + 0.244 * (0.62 * coarse.w + 0.38 * fine.w);
	float soft = 0.07 + 0.45 * gone(0.9, pixel);
	float cover = smoothstep(1.0 - many - soft, 1.0 - many + soft, lace) * smoothstep(0.0, 0.15, many);
	return vec2(cover, clamp((lace - 1.0 + many) * 1.3 + many * 0.25 + 0.09 * fine.z, 0.0, 1.0));
}

 
Skin skinAt(vec2 at, vec2 gx, vec2 gy, vec2 flow, float rough, float white, float still, float deep, float edge) {
	Skin s;
	float pixel = max(length(gx), length(gy));
	float speed = length(flow);
	float free = clamp(deep / 0.5, 0.0, 1.0);
	float wind = length(uBreeze);
	s.slope = heave(at, still, rough).xy * free * (1.0 - gone(2.2, pixel));
	s.lost = 0.0;
	s.foam = 0.0;
	s.bubbles = 0.5;
	s.milk = 0.0;
	if (still < 1.0) {
		float run = (1.0 - still) * min(0.35 + free, 1.0);
		
		float boils = smoothstep(0.3, 0.7, cloudy(at * RUNS * vec2(0.075, 0.17) + 3.0) * 0.6 + cloudy(at * 0.42) * 0.4);
		float fine = run * mix(0.6, 1.5, boils) * (0.014 + 0.021 * min(speed, 3.0) + 0.17 * rough + 0.004 * min(wind, 10.0));
		vec4 a = carried(at, flow, 7.3, 1.9, gx, gy);
		vec4 b = carried(at + 31.0, flow * 0.85, 2.9, 1.3, gx, gy);
		
		
		vec2 strewn = vec2(cloudy(at * 0.19 + 41.0), cloudy(at * 0.19 + 67.0)) * 5.0 + 0.9 * vec2(cloudy(at * 0.83), cloudy(at * 0.83 + 23.0));
		vec4 c = ripple(at + strewn + 0.05 * a.xy, vec2(3.3, 5.9), gx, gy);
		c.xy = c.xy * transpose(RUNS);
		s.slope += fine * (0.75 * a.xy + 0.65 * b.xy) + run * 0.24 * rough * c.xy;
		s.lost += fine * fine * (gone(7.3, pixel) + gone(2.9, pixel)) * 0.8
			+ run * rough * rough * 0.045 * gone(4.0, pixel);
		
		float grain = smoothstep(0.6, 2.2, speed) * (1.0 - gone(0.95, pixel));
		if (grain > 0.01) s.slope += run * grain * 0.075 * carried(at + 47.0, flow * 0.9, 0.95, 0.7, gx, gy).xy;
		s.lost += run * smoothstep(0.6, 2.2, speed) * 0.004 * gone(0.95, pixel);
		
		
		s.lost += run * mix(0.5, 1.3, boils) * (0.011 * smoothstep(0.3, 1.2, speed) + 0.13 * rough * smoothstep(0.08, 0.36, rough));
		
		
		float broken = smoothstep(0.1, 0.36, rough) * mix(0.25, 1.0, boils);
		
		float flock = smoothstep(0.36, 0.68, cloudy(at * RUNS * vec2(0.11, 0.26) + 71.0) * 0.7 + cloudy(at * 0.57 + 13.0) * 0.3);
		float low = mix(1.7, 0.3, flock);
		float crests = broken * mix(smoothstep(low, low + 0.95, 0.42 * a.z + 0.85 * c.z), 0.3 * flock, gone(4.0, pixel));
		float many = max(max(smoothstep(0.55, 1.0, rough) * 0.82, crests * 0.94), white);
		if (many > 0.01) {
			
			
			vec4 d = carried(at + 5.0, flow * 0.8, vec2(5.3, 2.1), 1.1, gx, gy);
			vec4 e = carried(at + 17.0 + 0.09 * d.xy, flow * 0.65, vec2(1.37, 0.73), 0.6, gx, gy);
			vec2 froth = frothOf(d, e, many, pixel);
			s.foam = froth.x;
			s.bubbles = froth.y;
			s.milk = many * smoothstep(0.0, 0.3, many);
			
			s.slope += s.foam * (0.2 * d.xy + 0.3 * e.xy) * (1.0 - gone(0.7, pixel)) + s.milk * 0.1 * d.xy;
		}
	}
	if (still > 0.0) {
		
		vec2 way = uBreeze / max(wind, 1e-3);
		vec2 cross_ = vec2(-way.y, way.x);
		vec2 on = vec2(dot(at, way) - uTime * wind * 0.45, dot(at, cross_));
		float gust = cloudy(on * vec2(0.013, 0.03)) * 0.65 + cloudy(on * vec2(0.05, 0.11) + 7.0) * 0.35;
		gust = mix(smoothstep(0.32, 0.68, gust), 1.0, clamp(wind / 14.0, 0.0, 1.0));
		float fine = still * free * smoothstep(0.0, 9.0, edge) * (0.006 + min(0.0145 * wind, 0.16) * gust);
		vec2 drift = way * (0.35 + 0.03 * wind);
		vec4 a = carried(at, drift, 4.3, 3.1, gx, gy);
		vec4 b = carried(at * 1.03 + 11.0, drift * 0.6 + cross_ * 0.12, 1.7, 2.3, gx, gy);
		s.slope += fine * (0.8 * a.xy + 0.6 * b.xy);
		s.lost += fine * fine * (gone(4.3, pixel) + gone(1.7, pixel)) * 0.6;
	}
	s.slope += ringsOn(at).xy * free;
	if (uRain > 0.02) s.slope += pattering(at) * uRain * 0.09 * smoothstep(0.07, 0.01, pixel);
	s.lost += uRain * 0.003;
	return s;
}
 
Skin withWave(Skin s, vec2 at, vec3 wave) {
	if (wave.x == 0.0 && wave.y == 0.0) return s;
	const float o = 0.06;
	vec2 lean = vec2(eisbachWave(at + vec2(o, 0.0)).x, eisbachWave(at + vec2(0.0, o)).x) - wave.x;
	s.slope = s.slope * mix(1.0, 0.45, wave.z) + lean / o;
	s.foam *= 1.0 - wave.z;
	s.milk *= 1.0 - wave.z;
	return s;
}
`,W=e=>Array.from({length:e},()=>new m);function Be(e,t){return Ve(e.textures(t),e.meta)}function Ve({flow:t,bed:n,index:r},i){let{minX:o,minZ:s,wide:c,high:l}=i,u=ve(),d=t.image,f=e=>({value:e});return{tFlow:f(t),tBed:f(n),tIndex:f(r),tRipple:f(ge()),tPebble:f(u.colour),tPebbleShape:f(u.shape),tBlocks:f(Ee()),uTurf:f(new e),uStraw:f(new e),uFallen:f(0),uFrame:f(new m(o,s,c,l)),uAtlas:f(new a(d.width,d.height)),uRise:f(0),uBrown:f(0),uIce:f(0),uLeaves:f(0),uRain:f(0),uBreeze:f(new a),uLake:f(W(D.lake)),uRiver:f(W(D.river)),uRings:f(W(48)),uRingCount:f(0)}}var He=(e,t)=>{for(let n=0;n<t.length;n++){let r=t[n];e[n].set(r[0],r[1],r[2],r[3])}};function Ue(e,t,n,r){e.uRise.value=t.rise,e.uBrown.value=t.brown,e.uIce.value=t.ice,e.uLeaves.value=t.leaves,e.uRain.value=r.rain;let{leaf:i,through:a,straw:o,fallen:s}=ae[r.season],[c,l,u]=[0,1,2].map(e=>1.35*ie(i[e],a[e]));e.uTurf.value.set(c,l,u),e.uStraw.value.set(...o),e.uFallen.value=s,e.uBreeze.value.set(t.windX,t.windZ),He(e.uLake.value,t.lake),He(e.uRiver.value,t.river),e.uRingCount.value=n.alive;for(let t=0;t<n.alive;t++)e.uRings.value[t].fromArray(n.rings,t*4)}var We=`
attribute vec4 aTile;
 
attribute float aStep;
flat varying vec2 vTile;
centroid varying vec2 vLocal;
uniform float uTime;
`,Ge=`
vec2 local = position.xz;
vec2 at = aTile.xy + local;
vec4 bed = bedAt(aTile.z, local);
if (aStep > 1.5 && bed.z < 0.0) {
	
	vec2 inward = vec2(bedAt(aTile.z, local + vec2(1.0, 0.0)).z - bedAt(aTile.z, local - vec2(1.0, 0.0)).z,
		bedAt(aTile.z, local + vec2(0.0, 1.0)).z - bedAt(aTile.z, local - vec2(0.0, 1.0)).z);
	vec2 edge = clamp(local - inward / max(length(inward), 0.1) * bed.z, vec2(-0.5), vec2(32.5));
	bed.xy = bedAt(aTile.z, edge).xy;
}
if (aStep < 1.5) bed.y += gnawed(at, bed.y, bed.z, bed.w);
float still = stillness(bed.w);
float deep = bed.w * uRise - bed.y;
float free = clamp(deep / 0.5, 0.0, 1.0);
float high = heave(at, still, flowAt(aTile.z, local).z).z * free + eisbachWave(at).x;
vec3 transformed = vec3(at.x, aTile.w + bed.x + max(bed.w * uRise + high, bed.y) - position.y, at.y);
vTile = aTile.zw;
vLocal = local;
`,Ke=e=>e.replace(/\bvarying vec3 (vCity|vUpward|vViewPosition);/g,`centroid varying vec3 $1;`);function qe(e){let t=b(new f({roughness:1}),{soak:.3,film:.24,head:`${k}\n${ze}\n${Oe}`,colour:`diffuseColor.rgb = waterColour();
			#define uSnow snowHere
			#define uWet wetHere`,rough:`roughnessFactor = waterRough;`}),n=t.onBeforeCompile;return t.onBeforeCompile=(r,i)=>{n.call(t,r,i),Object.assign(r.uniforms,e),r.vertexShader=r.vertexShader.replace(`#include <common>`,`#include <common>\n${We}\n${k}\n${Re}`).replace(`#include <beginnormal_vertex>`,`vec3 objectNormal = vec3(0.0, 1.0, 0.0);`).replace(`#include <begin_vertex>`,Ge),r.fragmentShader=r.fragmentShader.replace(`#include <normal_fragment_maps>`,`normal = normalize((viewMatrix * vec4(waterUp, 0.0)).xyz);`).replace(`#include <lights_physical_fragment>`,`#include <lights_physical_fragment>
				// Water throws back half as much as stone does when one looks straight down.
				material.specularColor = mix(material.specularColor, vec3(0.0204), waterFlat);
				material.specularColorBlended = mix(material.specularColorBlended, vec3(0.0204), waterFlat);
				material.specularF90 = mix(1.0, 1.0 - 1.5 * material.roughness, waterFlat);`).replace(`#include <opaque_fragment>`,`outgoingLight = sound(outgoingLight, 9.0);
#include <opaque_fragment>`),r.vertexShader=Ke(r.vertexShader),r.fragmentShader=Ke(r.fragmentShader)},t.customProgramCacheKey=()=>`water`,ee(t,`isWater > 0.5`),t}var G=[{step:.25,near:90,most:6},{step:1,near:95,most:80},{step:4,near:420,most:420},{step:16,near:1/0,most:1776}],Je=.3;function Ye(e,t){let n=32/e,a=[],o=[];for(let t=0;t<=n;t++)for(let r=0;r<=n;r++)a.push(r*e,0,t*e);let s=(e,t)=>t*(n+1)+e;for(let e=0;e<n;e++)for(let t=0;t<n;t++){let[n,r,i,a]=[s(t,e),s(t+1,e),s(t,e+1),s(t+1,e+1)];e+t&1?o.push(n,i,r,r,i,a):o.push(n,i,a,n,a,r)}let c=[];for(let e=0;e<n;e++)c.push([e,0]);for(let e=0;e<n;e++)c.push([n,e]);for(let e=n;e>0;e--)c.push([e,n]);for(let e=n;e>0;e--)c.push([0,e]);let l=a.length/3;for(let[t,n]of c)a.push(t*e,Je,n*e);c.forEach(([e,t],n)=>{let r=(n+1)%c.length,[i,a]=[s(e,t),s(c[r][0],c[r][1])];o.push(i,a,l+n,a,l+r,l+n)});let u=new i;u.setAttribute(`position`,new y(Float32Array.from(a),3)),u.setIndex(o),u.setAttribute(`aStep`,new y(new Float32Array(a.length/3).fill(e),1));let d=new r(new Float32Array(t*4),4);return d.setUsage(h),u.setAttribute(`aTile`,d),u.instanceCount=0,u}function Xe({bases:e,fields:{bank:t,bed:n,swing:r}}){return Uint8Array.from(e,(e,i)=>{for(let e=i*C;e<(i+1)*C;e++)if(t[e]>.08&&t[e]<1&&r[e]>.05&&Math.abs(n[e])<.5)return 1;return 0})}var Ze=class{bases;object=new l;meshes;corners;frustum=new o;view=new v;ball=new n(new e,25);gnawed;seen=0;constructor(e,t,n,r=Xe(e)){this.bases=t,this.meshes=G.map(({step:e,most:r})=>{let i=new g(Ye(e,Math.min(r,t.length)),n);return i.name=`water, ${e} m`,i.frustumCulled=!1,i.receiveShadow=!0,i.renderOrder=5,i}),this.object.add(...this.meshes),this.corners=new Float32Array(t.length*2),t.forEach((t,n)=>this.corners.set(e.corner(n),n*2)),this.gnawed=r}place(e,[t,n]){this.corners.set([t,n],e*2)}update(e){let{frustum:t,view:n,ball:r,meshes:i,bases:a,corners:o}=this;e.updateMatrixWorld(),t.setFromProjectionMatrix(n.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse));let s=e.position,c=Math.tan(e.fov*Math.PI/360)/.577;for(let e of i)e.geometry.instanceCount=0;this.seen=0;for(let e=0;e<a.length;e++){if(Number.isNaN(a[e]))continue;let n=o[e*2],l=o[e*2+1];if(r.center.set(n+16,a[e],l+16),!t.intersectsSphere(r))continue;this.seen++;let u=Math.max(s.distanceTo(r.center)-23,0)*c,d=Math.abs(r.center.x-V.at[0])<20&&Math.abs(r.center.z+685)<24||this.gnawed[e]===1&&u===0;for(let t=+!d;t<G.length;t++){let r=i[t].geometry;if(!(u>G[t].near||r.instanceCount>=G[t].most)){r.getAttribute(`aTile`).setXYZW(r.instanceCount++,n,l,e,a[e]);break}}}for(let{geometry:e}of i){let t=e.getAttribute(`aTile`);t.needsUpdate=e.instanceCount>0}}dispose(){for(let{geometry:e}of this.meshes)e.dispose()}},K=.05,Qe=.24,$e=100,q=200,et=300,tt=400,nt=6,J=.38;function Y({at:e,stone:t,faces:n},r,i,a){let o=e.length/3;for(let[n,o,s,c]of r)e.push(n,o,s),t.push(c,o-i.wet,i.top-i.wet+a);i.side>0?n.push(o,o+1,o+2,o+2,o+1,o+3):n.push(o,o+2,o+1,o+2,o+3,o+1)}var X=(e,t,n)=>[e.x+e.outX*t,n,e.z+e.outZ*t,e.along],rt=(e,t,n)=>{t.grown||n.grown||Y(e,[t,n].flatMap(e=>[X(e,0,e.top),X(e,0,e.foot)]),t,0)},it=(e,t,n)=>{(t.grown||n.grown)&&Y(e,[t,n].flatMap(e=>[X(e,-.25,e.top-.12),X(e,-.25,e.wet-.5)]),t,et)},at=(e,t,n)=>{if(t.grown||n.grown)return;let r=(r,i,a,o)=>Y(e,[t,n].flatMap(e=>[X(e,r,e.top+i),X(e,a,e.top+o)]),t,0);r(-.42,.002,K,.002),r(K,.002,K,-.24),r(K,-.24,0,-.24)},ot=(e,t,n)=>{if(!t.great||!n.great)return;let r=[[0,.74],[.3,.52],[.62,-.7]];for(let i=1;i<r.length;i++){let[[a,o],[s,c]]=[r[i-1],r[i]];Y(e,[t,n].flatMap(e=>[X(e,a,e.wet+o),X(e,s,e.wet+c)]),t,$e)}},st=(e,t,n)=>{let r=Math.ceil(t.along/nt)*nt;if(!t.great||!n.great||r>=n.along||n.along-t.along<2*J)return;let i=(r-t.along)/(n.along-t.along),[a,o]=[(n.x-t.x)/(n.along-t.along),(n.z-t.z)/(n.along-t.along)],[s,c]=[t.x+(n.x-t.x)*i,t.z+(n.z-t.z)*i],l=t.top-Qe-.12,u=(e,n,i)=>[s+a*e+t.outX*n,i,c+o*e+t.outZ*n,r+e],[d,f]=[.2,.44],p=t.wet-.7;Y(e,[u(-.38,d,l),u(-.38,f,p),u(J,d,l),u(J,f,p)],t,q),Y(e,[u(-.38,0,l),u(-.38,0,p),u(-.38,d,l),u(-.38,f,p)],t,q),Y(e,[u(J,d,l),u(J,f,p),u(J,0,l),u(J,0,p)],t,q),Y(e,[u(-.38,0,l+.1),u(-.38,d,l),u(J,0,l+.1),u(J,d,l)],t,0)},Z={x:[312,399],z:[890,968]},Q=2,$=1.08,ct=[[$,.024],[.86,.011],[.64,.011],[.42,.011],[.2,.011]],lt=.14,ut=(e,t,n)=>{let r=({x:e,z:t})=>e>Z.x[0]&&e<Z.x[1]&&t>Z.z[0]&&t<Z.z[1];if(!t.great||!n.great||!r(t)||!r(n))return;let i=(r,i,a,o)=>Y(e,[t,n].flatMap(e=>[X(e,r,e.top+i),X(e,a,e.top+o)]),t,tt);for(let[e,t]of ct)i(-.14+t,e+t,-.14+t,e-t),i(-.14-t,e-t,-.14-t,e+t),i(-.14-t,e+t,-.14+t,e+t);let a=n.along-t.along,[o,s]=[(n.x-t.x)/a,(n.z-t.z)/a];for(let r=Math.ceil(t.along/Q)*Q;r<n.along;r+=Q){let i=(r-t.along)/a,c=t.top+(n.top-t.top)*i,l=(e,n,i)=>[t.x+o*(r-t.along+e)+t.outX*(n-lt),c+i,t.z+s*(r-t.along+e)+t.outZ*(n-lt),r+e],u=.02;for(let[n,r,i,a]of[[-.02,u,u,u],[u,u,u,-.02],[u,-.02,-.02,-.02],[-.02,-.02,-.02,u]])Y(e,[l(n,r,$),l(n,r,0),l(i,a,$),l(i,a,0)],t,tt)}},dt=.09,ft=1.5,pt=.08,mt=1.7;function ht(e,t,n=[rt],r=ft){let i={at:[],stone:[],faces:[]},a=e.arrays.ringSizes,o=e.arrays.ringPoints,s=0;for(let c of a){let a=null,l=0;for(let u=0;u<c;u++){let d=(s+u)*2,f=(s+(u+1)%c)*2,[p,m]=[o[d]/100,o[d+1]/100],[h,g]=[o[f]/100-p,o[f+1]/100-m],_=Math.hypot(h,g);if(_<.01)continue;let v=Math.max(Math.ceil(_/r),1);for(let r=0;r<=v;r++){let o=r/v,s=gt(e,[p+h*o,m+g*o,-g/_,h/_],t);if(!s)a=null;else{if(s.along=l+_*o,a&&r>0)for(let e of n)e(i,a,s);a=s}}l+=_}s+=c}let c=new p;return c.setAttribute(`position`,new y(Float32Array.from(i.at),3)),c.setAttribute(`aStone`,new y(Float32Array.from(i.stone),3)),c.setIndex(i.faces),c.computeVertexNormals(),c}function gt(e,[t,n,r,i],a){let{here:o}=e,s=(e.read(t+r*.8,n+i*.8)?o.edge:-12)>(e.read(t-r*.8,n-i*.8)?o.edge:-12)?1:-1,[c,l]=[t+r*.8*s,n+i*.8*s];if(!e.read(c,l)||o.edge<.2)return null;let u=e.bankOf(c,l)>pt;if(a&&!a(c,l))return null;let d=o.level,f=Math.min(d+o.bed,d)-.6,p=e.height(t-r*.15*s,n-i*.15*s),[m,h]=[r*s,i*s];return{x:t+m*dt,z:n+h*dt,outX:m,outZ:h,foot:f,wet:d,side:s,grown:u,along:0,top:Math.max(p+.05,d+.12),great:!u&&o.swing>.6&&p-d>mt}}var _t=`
	vec2 wall = vStone.xy;
	float wallPixel = max(length(dFdx(wall)), length(dFdy(wall)));
	float close = smoothstep(0.045, 0.012, wallPixel);
	
	
	float length_ = wall.x / 5.5, part = floor(length_);
	float tone = cityHash(vec2(part, 3.0));
	const mat2 lie = mat2(0.8, 0.6, -0.6, 0.8);
	float grain = mix(cityNoise(lie * wall * 9.0) * 0.5 + cityNoise(wall * lie * 31.0) * 0.5, 0.5, 1.0 - close);
	float blotch = cityNoise(wall * vec2(0.13, 0.42) + 5.0) * 0.5 + cityNoise(lie * wall * 1.1) * 0.3 + cityNoise(wall * lie * 3.4) * 0.2;
	diffuseColor.rgb = mix(vec3(0.3, 0.28, 0.235), vec3(0.54, 0.51, 0.44), smoothstep(0.2, 0.8, blotch + 0.12 * (tone - 0.5)));
	diffuseColor.rgb *= 0.84 + 0.32 * grain;
	float board = abs(fract(wall.y / 0.19 + 0.02 * cityNoise(vec2(wall.x * 0.8, 1.0))) - 0.5);
	diffuseColor.rgb *= 1.0 - 0.13 * close * smoothstep(0.44, 0.5, board);
	diffuseColor.rgb *= 1.0 - 0.6 * close * smoothstep(0.4972, 0.4988, abs(fract(length_) - 0.5));
	float kind = floor(vStone.z / 100.0 + 0.5);
	float under = vStone.z - kind * 100.0 - wall.y;
	float cap = smoothstep(0.24, 0.225, under);
	
	float slab = abs(fract(wall.x / 1.5 + 0.13) - 0.5);
	vec3 lid = vec3(0.5, 0.475, 0.415) * (0.72 + 0.34 * grain + 0.24 * blotch) * (0.94 + 0.1 * cityHash(vec2(floor(wall.x / 1.5 + 0.13), 8.0)));
	lid = mix(lid, vec3(0.31, 0.3, 0.25), smoothstep(0.55, 0.75, cityNoise(wall * 4.7 + 3.0)) * 0.5);
	lid *= 1.0 - 0.55 * close * smoothstep(0.494, 0.498, slab);
	diffuseColor.rgb = mix(diffuseColor.rgb, lid, cap * step(kind, 0.5));
	if (kind > 2.5) {
		
		diffuseColor.rgb = mix(vec3(0.105, 0.09, 0.06), vec3(0.085, 0.1, 0.045), blotch) * (0.75 + 0.5 * grain);
	} else if (kind > 1.5) {
		
		vec2 course = vec2(wall.x / 0.76, wall.y / 0.3);
		course.x += 0.5 * mod(floor(course.y), 2.0);
		vec2 joint = abs(fract(course) - 0.5) * vec2(0.76, 0.3);
		float seam = max(smoothstep(0.355, 0.372, joint.x), smoothstep(0.128, 0.146, joint.y)) * close;
		diffuseColor.rgb = mix(vec3(0.1, 0.092, 0.072), vec3(0.27, 0.25, 0.205), cityHash(floor(course)) * 0.6 + blotch * 0.5) * (0.65 + 0.7 * grain);
		diffuseColor.rgb *= 1.0 - 0.6 * seam;
	} else if (kind > 0.5) {
		
		float bits = mix(cityNoise(wall * lie * 21.0) * 0.6 + cityNoise(lie * wall * 53.0) * 0.4, 0.5, 1.0 - close);
		diffuseColor.rgb = mix(vec3(0.15, 0.135, 0.105), vec3(0.5, 0.46, 0.38), smoothstep(0.3, 0.75, bits) * 0.75 + 0.35 * (blotch - 0.3));
	}
	diffuseColor.rgb *= 1.0 - 0.45 * step(kind, 0.5) * smoothstep(0.03, 0.0, abs(under - 0.245)) * smoothstep(0.06, 0.01, wallPixel);
	
	float runs = cityNoise(vec2(wall.x * 2.3, wall.y * 0.18)) * 0.6 + cityNoise(vec2(wall.x * 7.1, wall.y * 0.3 + 4.0)) * 0.4;
	float streak = smoothstep(0.42, 0.8, runs) * smoothstep(0.25, 0.7, cityNoise(vec2(wall.x * 0.31, 7.0)));
	diffuseColor.rgb *= 1.0 - 0.55 * streak * smoothstep(-0.2, 1.4, wall.y) * (1.0 - cap * 0.7);
	float lime = smoothstep(0.75, 0.9, cityNoise(vec2(wall.x * 3.9 + 40.0, wall.y * 0.5))) * smoothstep(0.6, 0.8, cityNoise(vec2(wall.x * 0.17, 2.0)));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.59, 0.54), lime * 0.35 * (1.0 - cap));
	
	float line = wall.y + (cityNoise(vec2(wall.x * 0.9, 3.0)) - 0.5) * 0.5 + (cityNoise(vec2(wall.x * 4.1, 6.0)) - 0.5) * 0.2 + (grain - 0.5) * 0.12;
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.13, 0.08) * (0.7 + 0.6 * grain), smoothstep(kind > 0.5 && kind < 1.5 ? 0.3 : 0.75, 0.05, line) * 0.72);
	float moss = cityNoise(wall * vec2(0.35, 0.6) + 20.0) * 0.55 + cityNoise(lie * wall * 2.6) * 0.3 + grain * 0.15;
	moss = smoothstep(0.52, 0.74, moss + 0.16 * smoothstep(1.2, 0.0, line));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.145, 0.07) * (0.75 + 0.5 * grain), moss * 0.5 * (1.0 - 0.6 * cap));
	
	if (kind > 3.5) diffuseColor.rgb = mix(vec3(0.05, 0.053, 0.055), vec3(0.11, 0.06, 0.035), smoothstep(0.62, 0.8, cityNoise(wall * 5.0)) * 0.6);
	float wallWet = smoothstep(0.22, 0.05, line);`,vt=(e,t)=>[ht(e,t),ht(e,t,[at,ot,st]),ht(e,t,[it,ut],8)];function yt(){let e=b(new f({roughness:.9}),{soak:.3,head:`varying vec3 vStone;`,colour:_t,rough:`roughnessFactor = mix(0.92, 0.3, wallWet);`}),t=e.onBeforeCompile;return e.onBeforeCompile=(n,r)=>{t.call(e,n,r),n.vertexShader=n.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec3 aStone;
varying vec3 vStone;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vStone = aStone;`)},e}function bt(e,t){let n=vt(e,t),r=new g(re(n),yt());for(let e of n)e.dispose();return r.name=`walls of the water`,r.receiveShadow=!0,x(r),r}export{se as _,Ve as a,ze as c,Me as d,Ne as f,fe as g,k as h,Ue as i,V as l,M as m,yt as n,Be as o,P as p,Ze as r,qe as s,bt as t,Le as u,de as v,ue as y};