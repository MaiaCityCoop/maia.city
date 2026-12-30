import{$n as e,A as t,F as n,I as r,K as i,Q as a,Qn as o,R as s,Rt as c,St as l,T as u,V as d,a as f,at as p,bn as m,bt as h,er as g,j as _,mt as v,ot as y,pt as ee,q as te,vn as ne,w as re}from"./BEgaXznR.js";import{r as ie}from"./D_lzQuKz.js";import{a as ae,i as oe}from"./DeNm2sX7.js";import{r as se,t as ce}from"./Ck_E6Jty.js";import{n as le,r as ue}from"./B4AW7v59.js";import{i as b,n as de,r as fe,t as pe}from"./CHR4e5D6.js";import{n as x}from"./fT_rBTDA.js";var S={high:{blades:3e4,reach:64,flowers:9e3,flowerReach:40},medium:{blades:17e3,reach:45,flowers:5e3,flowerReach:28},low:{blades:7500,reach:23,flowers:2e3,flowerReach:15}},C=Math.SQRT2,me=7,w=1.07,T=1.19;function E(e,t){return(1-Math.min(Math.max((e-t*.22)/(t*.78),0),1))**1.5}var he=(e,t,n)=>t/Math.max(e,2)**2*E(e,n);function D(e){let t=[],n=0,r=2;for(;n<e-.01;){let i=Math.max(n,2/C)/me;t.push({from:n,to:Math.min(r,e),side:i,share:E(n,e)}),n=r,r*=C}return t}var O=(e,t,n,r=e.from)=>Math.ceil(he(Math.max(r,2),t,n)*e.side**2),ge=`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
	uniform highp sampler2DShadow directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
	uniform mat4 uCascade[4];
	uniform vec4 uCascadeSize[4];
	float sunOn(vec3 at, vec2 dice) {
		for (int i = 0; i < 4; i++) {
			vec3 there = (uCascade[i] * vec4(at, 1.0)).xyz;
			vec2 off = abs(there.xy - 0.5);
			if (max(off.x, off.y) > 0.47 || there.z > 1.0) continue;
			float texel = uCascadeSize[i].x, deep = uCascadeSize[i].y;
			vec2 wide = (dice - 0.5) * (2.5 / uCascadeSize[i].z + 0.12 / (texel * uCascadeSize[i].z));
			float z = there.z - (texel * 1.5 + 0.02) / deep;
			vec2 tile = vec2(i & 1, i >> 1);
			vec2 a = (clamp(there.xy + wide, 0.0015, 0.9985) + tile) * 0.5;
			vec2 b = (clamp(there.xy - wide.yx, 0.0015, 0.9985) + tile) * 0.5;
			return 0.5 * (textureLod(directionalShadowMap[0], vec3(a, z), 0.0)
				+ textureLod(directionalShadowMap[0], vec3(b, z), 0.0));
		}
		return 1.0;
	}
#else
	float sunOn(vec3 at, vec2 dice) { return 1.0; }
#endif
`,_e=`
uniform highp sampler2D uFloor;
float floorAt(vec2 p) {
	vec2 q = p / 0.5 - 0.5;
	ivec2 i = ivec2(floor(q));
	vec2 f = q - vec2(i);
	float a = texelFetch(uFloor, i & 255, 0).r, b = texelFetch(uFloor, (i + ivec2(1, 0)) & 255, 0).r;
	float c = texelFetch(uFloor, (i + ivec2(0, 1)) & 255, 0).r, d = texelFetch(uFloor, (i + 1) & 255, 0).r;
	return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`,ve=`
float ringRamp(float edge, float d) {
	return edge <= 0.0 ? 1.0 : clamp((d * ${w} - edge) / (edge * ${(w-1).toFixed(4)}), 0.0, 1.0);
}
 
float wanted(float d, float many, float reach, vec2 ring) {
	float left = 1.0 - clamp((d - reach * 0.22) / (reach * 0.78), 0.0, 1.0);
	float near_ = max(d, ${2 .toFixed(1)});
	return many / (near_ * near_) * left * sqrt(left)
		* ringRamp(ring.x, d) * (1.0 - ringRamp(ring.y, d));
}
vec4 dice4(vec2 p) {
	vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
	q += dot(q, q.wzxy + 33.33);
	return fract((q.xxyz + q.yzzw) * q.zywx);
}
 
vec2 windAt(vec2 p, float dice) {
	float speed = length(uWind);
	if (speed < 0.01) return vec2(0.0);
	vec2 to = uWind / speed;
	vec2 run = p - uWind * uTime * 0.75;
	float gust = textureLod(uPatches, run / 61.0, 0.0).g * 0.7 + textureLod(uPatches, run / 17.0, 0.0).r * 0.5;
	float shake = sin(uTime * (3.1 + 2.0 * dice) + dice * 40.0 + dot(p, to) * 1.7);
	float push = min(speed / 14.0, 1.2);
	return to * push * (gust * gust * 1.5 + 0.12 * shake) + vec2(-to.y, to.x) * push * 0.1 * shake;
}
`,ye=`
	vec2 rel = iSquare.xy + fract(seed.xy + vec2(iSquare.w, fract(iSquare.w * 7.31))) * iSquare.z;
	vec2 rootAt = uBase.xz + rel;
	float ground = floorAt(rootAt);
	vec3 bladeAt = vec3(rel.x, ground - uBase.y, rel.y);
	vec3 bladeOut = vec3(0.0, 1.0, 0.0);
	float d = distance(bladeAt + uBase, uMeadowEye);
	float want = wanted(d, uMany.x, uMany.y, iRing.xy) * iSquare.z * iSquare.z;
	bool gone = joint.z > want;
	if (!gone) {
		Green g = greenAt(rootAt);
		Sward s = swardAt(rootAt, g);
		vec4 dice = dice4(rootAt * 37.0 + seed.zw * 19.0);
		vec4 more = dice4(dice.zw * 91.0 + seed.wz * 53.0);
		float grow = clamp((want * s.cover - joint.z) / (want * 0.12 + 1.0), 0.0, 1.0);
		
		float lying = snowDeep(rootAt);
		gone = grow <= 0.0 || lying > s.tall * 1.6;
		
		float culm = step(more.w, s.stalks * (1.0 - s.clover)) * step(0.02, uYear.y - 0.6);
		bool dead = more.x < s.dead;
		float tall = s.tall * mix(0.5 + 0.95 * dice.x, 1.35 + 0.5 * dice.x, culm) * grow
			* (dead ? 0.72 : 1.0);
		float bend = mix(0.25 + 1.6 * dice.y * dice.y, 0.12 + 0.3 * dice.y, culm);
		bend += uYear.z * 0.7 * more.y + (dead ? 0.5 * more.y : 0.0) + 0.5 * smoothstep(0.1, 0.5, g.wear);
		float lean = mix(0.08 + 0.62 * dice.w * dice.w, 0.05, culm);
		float turn = dice.z * 6.2831853;
		vec2 to = vec2(cos(turn), sin(turn));
		if (g.mow > 0.0) {
			
			float way = (g.mow * 255.0 - 1.0) / 254.0 * 3.14159265;
			to = normalize(to + vec2(cos(way), sin(way)) * s.line * 0.8 + 1e-3);
		}
		float t = joint.y;
		
		float a0 = lean, a1 = lean + bend * t;
		float out_ = (cos(a0) - cos(a1)) / bend, up_ = (sin(a1) - sin(a0)) / bend;
		vec3 along = vec3(to.x * sin(a1), cos(a1), to.y * sin(a1));
		vec2 blown = windAt(rootAt, dice.w) * t * t * mix(1.0, 1.3, culm);
		vec3 point = vec3(to.x * out_ + blown.x, up_, to.y * out_ + blown.y);
		point.y -= min(dot(blown, blown) * 0.5, point.y * 0.7);
		vec3 side = vec3(-to.y, 0.0, to.x);
		
		vec3 look = normalize(bladeAt + uBase - uMeadowEye);
		vec3 across = normalize(vec3(-look.z, 0.0, look.x) + 1e-4);
		float far_ = smoothstep(3.0, 9.0, d);
		if (dot(across, side) < 0.0) across = -across;
		side = normalize(mix(side, across, far_ * 0.85));
		float wide = max(s.wide * (0.7 + 0.6 * more.z) * (dead ? 0.8 : 1.0), uPixel * d);
		wide *= mix(1.0, t > 0.7 ? 1.0 : 0.35, culm * (1.0 - far_));
		float slim = joint.x == 0.0 ? 0.0 : 1.0 - 0.62 * t * t;
		bladeAt += point * tall + side * (joint.x * slim * wide * 0.5);
		bladeAt.y -= 0.006 + lying;
		bladeOut = normalize(cross(side, along));
		
		float high = point.y * tall / max(s.tall, 0.004);
		float deep = clamp(1.0 - high * 0.72, 0.0, 1.0);
		float thick = 1.5 * s.cover * (1.0 - 0.5 * smoothstep(0.1, 0.5, g.wear));
		vDeep = vec3(exp(-0.15 * thick * deep * deep / max(uLamp.y, 0.3)),
			mix(1.08, 0.8, smoothstep(0.0, 0.9, deep)), far_);
		vSun = sunOn(bladeAt + uBase + uLamp * 0.03, more.yz);
		vec3 leaf = s.leaf * (0.72 + 0.8 * dice.x) * mix(vec3(0.94, 1.0, 1.05), vec3(1.22, 1.06, 0.8), more.z);
		vec3 through = s.through * (0.85 + 0.6 * dice.x);
		vec3 straw = s.straw * (0.55 + 0.6 * more.y);
		
		float tip = smoothstep(0.82, 1.0, t) * step(0.55, more.z) * (0.3 + s.dead);
		float dry = dead ? 1.0 : max(tip, 0.5 * smoothstep(0.35, 0.0, t));
		dry = max(dry, culm * mix(0.35, 0.75, smoothstep(0.6, 0.8, t)));
		vLeaf = mix(leaf, straw, dry);
		vThrough = mix(through, straw * 0.35, dry);
		vLeaf *= 1.0 - 0.28 * uWet;
		
		float frost = uFrost * (1.0 - 0.8 * g.shade) * (0.35 + 0.65 * t) * (0.55 + 0.6 * more.y);
		vLeaf = mix(vLeaf, vec3(0.62, 0.68, 0.74), clamp(frost, 0.0, 0.85));
		vThrough *= 1.0 - 0.8 * clamp(frost, 0.0, 1.0);
		vSide = side * joint.x;
	}
	if (gone) bladeAt = vec3(0.0, -9.0, 0.0);
`;function k(e,t,n){let r=Math.imul(e,374761393)^Math.imul(t,668265263)^Math.imul(n,0x7fffffff/7);return r=Math.imul(r^r>>>13,0x4bf19f61),((r^r>>>16)>>>0)/4294967296}var A=e=>e*e*e*(e*(e*6-15)+10);function be(e,t,n,r){let[i,a]=[e*n,t*n],[o,s]=[Math.floor(i),Math.floor(a)],[c,l]=[A(i-o),A(a-s)],u=(e,t)=>k((o+e)%n,(s+t)%n,r);return(u(0,0)*(1-c)+u(1,0)*c)*(1-l)+(u(0,1)*(1-c)+u(1,1)*c)*l}function j(e,t,n,r,i){let[a,o]=[0,1];for(let s=0;s<r;s++)a+=be(e,t,n<<s,i+s)*o,o*=.56;return a}function xe(e,t,n){let[r,i]=[e*n,t*n],[a,o]=[Math.floor(r),Math.floor(i)],s=0;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let[c,l]=[(a+t+n)%n,(o+e+n)%n],u=Math.hypot(a+t+k(c,l,91)-r,o+e+k(c,l,92)-i),d=k(c,l,93)**2.2,f=.45+.6*k(c,l,94);s=Math.max(s,d*Math.max(1-(u/f)**2,0))}return s}function Se(e){let t=Array.from(e.keys()).sort((t,n)=>e[t]-e[n]),n=new Uint8Array(e.length);return t.forEach((t,r)=>n[t]=Math.floor(r/e.length*256)),n}function Ce(){let e=65536,[t,n]=[new Float32Array(e),new Float32Array(e)],r=new Uint8Array(e*4);for(let e=0;e<256;e++)for(let i=0;i<256;i++){let[a,o,s]=[i/256,e/256,e*256+i];t[s]=j(a,o,4,5,3),n[s]=j(a,o,9,4,17),r[s*4+2]=Math.min(j(a,o,64,2,31)/1.56*256,255),r[s*4+3]=xe(a,o,24)*255}return[t,n].forEach((e,t)=>Se(e).forEach((e,n)=>r[n*4+t]=e)),r}var M;function we(){return M??=Te(),M}function Te(){let e=new u(Ce(),256,256,c);return e.wrapS=e.wrapT=m,e.minFilter=y,e.magFilter=p,e.generateMipmaps=!0,e.anisotropy=4,e.needsUpdate=!0,e}var N=e=>Math.round(Math.min(Math.max(e,0),1)*255),P=(e,t)=>(e%t+t)%t,F=class{ask;height;size;look;kind;floor;version=0;x=NaN;z=NaN;green=se();stale=0;anew=[];constructor(e,t,n,r){this.ask=e,this.height=t,this.size=n;let i=n.side*n.side;this.look=r?.subarray(0,i*4)??new Uint8Array(i*4),this.kind=r?.subarray(i*4,i*8)??new Uint8Array(i*4),this.floor=new Float32Array(t?i:0)}get span(){return this.size.side*this.size.step}move(e,t,n){let{side:r,step:i}=this.size,[a,o]=[Math.floor(e/i)-r/2,Math.floor(t/i)-r/2];if(!(Math.abs(a-this.x)<r&&Math.abs(o-this.z)<r)){[this.x,this.z]=[a,o];for(let e=0;e<r;e++)this.column(a+e);this.version++,this.stale=this.anew.length=0;return}let s=n;for(;this.x!==a&&s>0;){let e=Math.sign(a-this.x);this.x+=e,this.column(e>0?this.x+r-1:this.x),s-=r,this.stale++}for(;this.z!==o&&s>0;){let e=Math.sign(o-this.z);this.z+=e,this.row(e>0?this.z+r-1:this.z),s-=r,this.stale++}this.anew.length&&(s=this.renew(s));let c=this.x===a&&this.z===o;this.stale>(c&&n===1/0?0:r/32)&&(this.version++,this.stale=0)}*around(e,t){let{side:n,step:r}=this.size;[this.x,this.z]=[Math.floor(e/r)-n/2,Math.floor(t/r)-n/2];for(let e=0;e<n;e++)this.column(this.x+e),e%4==3&&(yield);this.version++}takes({look:e,kind:t,floor:n,x:r,z:i}){this.look.set(e),this.kind.set(t),this.floor.set(n),[this.x,this.z]=[r,i],this.stale=this.anew.length=0,this.version++}again({minX:e,minZ:t,maxX:n,maxZ:r}){let i=e=>Math.floor(e/this.size.step);this.anew.push({i0:i(e),i1:i(n),j:i(t),j1:i(r)})}renew(e){let{side:t}=this.size,n=e;for(let e=this.anew[0];e&&n>0;e=this.anew[0]){if(e.j=Math.max(e.j,this.z),e.j>Math.min(e.j1,this.z+t-1)){this.anew.shift(),!this.anew.length&&this.stale&&([this.version,this.stale]=[this.version+1,0]);continue}let[r,i]=[Math.max(e.i0,this.x),Math.min(e.i1,this.x+t-1)];for(let t=r;t<=i;t++)this.fill(t,e.j);e.j=i<r?e.j1+1:e.j+1,n-=Math.max(i-r+1,0),i>=r&&this.stale++}return n}middle(e){let{side:t,step:n}=this.size;e.set((this.x+t/2)*n,(this.z+t/2)*n)}column(e){for(let t=0;t<this.size.side;t++)this.fill(e,this.z+t)}row(e){for(let t=0;t<this.size.side;t++)this.fill(this.x+t,e)}fill(e,t){let{side:n,step:r}=this.size,[i,a]=[(e+.5)*r,(t+.5)*r],o=this.ask(i,a,this.green),s=P(t,n)*n+P(e,n),{look:c,kind:l}=this;c[s*4]=N((o.edge+2)/4),c[s*4+1]=N(o.wear),c[s*4+2]=N(o.damp),c[s*4+3]=N(o.shade),l[s*4]=N(o.meadow),l[s*4+1]=N(o.flowers),l[s*4+2]=N(o.bank),l[s*4+3]=o.mow===null?0:1+Math.round(P(o.mow,Math.PI)/Math.PI*254),this.height&&(this.floor[s]=this.height(i,a))}at(e,t){let{side:n,step:r}=this.size,i=P(Math.floor(t/r),n)*n+P(Math.floor(e/r),n);return this.look[i*4]/255*2*2-2}},I=[.5,2,8],Ee=512;function De(e){let t=new re(e,256,256,I.length*2);return t.format=c,t.wrapS=t.wrapT=m,t.minFilter=t.magFilter=p,t.needsUpdate=!0,t}var Oe=class{green;height;windows;place;sent=I.map(()=>0);uniforms={uGreen:{value:null},uFloor:{value:null},uPatches:{value:we()},uGreenAt:{value:I.map(()=>new o)},uMeadowEye:{value:new e}};constructor(e,t){this.green=e,this.height=t;let n=262144,i=new Uint8Array(n*2*I.length);this.windows=I.map((e,t)=>new F((e,t,n)=>this.asked(this.place,e,t,n),t?null:(e,t)=>this.high(this.place,e,t),{side:256,step:e},i.subarray(t*2*n,(t*2+2)*n))),this.uniforms.uGreen.value=De(i);let a=new u(this.windows[0].floor,256,256,ne,r);a.minFilter=a.magFilter=l,this.uniforms.uFloor.value=a}update(e,t=0){let{uGreen:n,uFloor:r,uGreenAt:i,uMeadowEye:a}=this.uniforms;a.value.copy(e),this.windows.forEach((a,o)=>{a.move(e.x,e.z,t>0?Ee:1/0),a.middle(i.value[o]),this.sent[o]!==a.version&&(this.sent[o]=a.version,n.value.addLayerUpdate(o*2),n.value.addLayerUpdate(o*2+1),n.value.needsUpdate=!0,o||(r.value.needsUpdate=!0))})}asked(e,t,n,r){return e?.holds(t,n)?e.green(t,n,r):this.green(t,n,r)}high(e,t,n){return e?.holds(t,n)?e.height(t,n):this.height(t,n)}*hosts(e,t,n){let r=I.map((t,n)=>new F((t,n,r)=>this.asked(e,t,n,r),n?null:(t,n)=>this.high(e,t,n),{side:256,step:t}));for(let e of r)yield*e.around(t,n);return t=>{this.place=t?e:void 0,t&&r?this.windows.forEach((e,t)=>e.takes(r[t])):this.again(e.box),r=void 0}}again(e){for(let t of this.windows)t.again(e)}edge(e,t){return this.windows[0].at(e,t)}floor(e,t){let{side:n,step:r}=this.windows[0].size,i=(Math.floor(e/r)%n+n)%n,a=(Math.floor(t/r)%n+n)%n;return this.windows[0].floor[a*n+i]}dispose(){let{uGreen:e,uFloor:t,uPatches:n}=this.uniforms;for(let r of[e,t,n])r.value?.dispose()}},L=`
uniform mediump sampler2DArray uGreen;
uniform sampler2D uPatches;
uniform vec2 uGreenAt[${I.length}];
struct Green { float edge, wear, damp, shade; vec3 kind; float mow; };
Green greenOf(vec2 p, int window, float step_) {
	vec2 uv = p / (step_ * 256.0);
	float l = float(window * 2);
	vec4 look = textureLod(uGreen, vec3(uv, l), 0.0);
	vec4 kind = textureLod(uGreen, vec3(uv, l + 1.0), 0.0);
	
	float way = texelFetch(uGreen, ivec3(ivec2(floor(p / step_)) & 255, window * 2 + 1), 0).a;
	return Green(look.r * 4.0 - 2.0, look.g, look.b, look.a, kind.rgb, way);
}
 
float knownGreen(float across, float along, float edge) {
	return (1.0 - smoothstep(0.9, 0.98, max(abs(across), abs(along)))) * smoothstep(-1.9, -1.0, edge);
}
Green greenAt(vec2 p) {
	vec2 a = abs(p - uGreenAt[0]) / ${(I[0]*256*.5).toFixed(1)};
	vec2 b = abs(p - uGreenAt[1]) / ${(I[1]*256*.5).toFixed(1)};
	float near_ = max(a.x, a.y), wide = max(b.x, b.y);
	int window = near_ < 0.9 ? 0 : wide < 0.93 ? 1 : 2;
	float t = window == 0 ? smoothstep(0.7, 0.9, near_) : window == 1 ? smoothstep(0.8, 0.93, wide) : 0.0;
	Green g = greenOf(p, window, window == 0 ? ${I[0].toFixed(1)} : window == 1 ? ${I[1].toFixed(1)} : ${I[2].toFixed(1)});
	if (t > 0.0) {
		Green h = greenOf(p, window + 1, window == 0 ? ${I[1].toFixed(1)} : ${I[2].toFixed(1)});
		g.edge = mix(g.edge, h.edge, t);
		g.wear = mix(g.wear, h.wear, t);
		g.damp = mix(g.damp, h.damp, t);
		g.shade = mix(g.shade, h.shade, t);
		g.kind = mix(g.kind, h.kind, t);
	}
	return g;
}
 
Green lawnAt(vec2 p) {
	Green g = greenAt(p);
	vec2 off = (p - uGreenAt[2]) / ${(I[2]*256*.5).toFixed(1)};
	float known = knownGreen(off.x, off.y, g.edge);
	g.edge = mix(2.0, g.edge, known);
	g.wear *= known;
	g.damp *= known;
	g.shade *= known;
	g.kind = mix(vec3(0.45, 0.0, 0.0), g.kind, known);
	if (known < 0.5) g.mow = 0.0;
	return g;
}
`,R={uLamp:{value:new e(0,1,0)}};function ke(e,n){let{value:r}=R.uLamp,i=e.parent;for(let e of i?.children??[])if(e instanceof t&&e.castShadow){r.copy(e.position).sub(e.target.position).normalize();return}r.set(...n.sun.dir)}var z={wider:1.37,turn:[.62,.7846],off:.37},Ae=7.3,B=[.42,.58],V=e=>e.toFixed(4),je=`
vec4 patchApart(vec2 p, float size) {
	float which = smoothstep(${V(B[0])}, ${V(B[1])}, PATCH(p / (size * ${V(Ae)})).g);
	vec2 far = mat2(${V(z.turn[0])}, ${V(z.turn[1])}, ${V(-z.turn[1])}, ${V(z.turn[0])}) * p
		/ (size * ${V(z.wider)}) + ${V(z.off)};
	return mix(PATCH(p / size), PATCH(far), which);
}
`,H={uLeaf:{value:new e},uThrough:{value:new e},uPoor:{value:new e},uStraw:{value:new e},uYear:{value:new g},uBloom:{value:new g},uSown:{value:0},uFrost:{value:0}};function Me(e){let t=pe[e.season];H.uLeaf.value.set(...t.leaf),H.uThrough.value.set(...t.through),H.uPoor.value.set(...t.poor),H.uStraw.value.set(...t.straw),H.uYear.value.set(t.dry,t.tall,t.laid,t.fallen),H.uBloom.value.set(t.daisy,t.dandelion,t.clock,t.clover),H.uSown.value=t.sown,H.uFrost.value=de(e)}var{lawn:Ne,meadow:Pe,flowers:Fe,bank:Ie}=ce,U=e=>`${Ne[e].toFixed(4)} * lawn
		+ dot(vec3(${[Pe,Fe,Ie].map(t=>t[e].toFixed(4)).join(`, `)}), g.kind)`,W=`
uniform vec3 uLeaf, uThrough, uPoor, uStraw;
uniform vec4 uYear, uBloom;
uniform float uFrost, uSown;
struct Sward {
	vec3 leaf, through, straw;
	 
	float tall, cover;
	 
	float dead, clover, tuft, line;
	float wide, stalks, litter;
};
#ifndef PATCH
	#define PATCH(at) texture2D(uPatches, at)
#endif
${je}
Sward swardAt(vec2 p, Green g) {
	Sward s;
	vec4 broad = PATCH(p / 173.0);
	vec4 mid = PATCH(mat2(0.8, 0.6, -0.6, 0.8) * p / 31.0);
	vec4 small = PATCH(mat2(0.6, -0.8, 0.8, 0.6) * p / 7.9);
	float lawn = clamp(1.0 - g.kind.x - g.kind.y - g.kind.z, 0.0, 1.0);
	s.wide = ${U(`wide`)};
	s.stalks = ${U(`stalks`)};
	s.litter = ${U(`litter`)};
	float uneven = ${U(`uneven`)};
	s.tall = ${U(`tall`)};
	
	
	float dug = PATCH(p / 43.0).a + 0.5 * (PATCH(p / 2.9).r - 0.5);
	g.wear = max(g.wear, 0.8 * lawn * smoothstep(0.2, 0.6, g.damp) * smoothstep(0.62, 0.9, dug));
	s.tuft = small.a * mix(0.55, 1.0, max(g.kind.z, g.kind.x)) * (1.0 - g.wear);
	float lumps = mid.g * 0.6 + small.r * 0.4;
	
	vec4 hand = patchApart(mat2(0.96, 0.28, -0.28, 0.96) * p, 1.9);
	s.tall *= uYear.y * (1.0 + uneven * (lumps - 0.5) * 1.5 + uneven * s.tuft * 1.4) * (1.0 + 0.35 * g.damp)
		* (0.62 + 0.76 * hand.g);
	s.tall *= mix(1.0, 0.3, smoothstep(0.08, 0.55, g.wear));
	
	float dry = uYear.x + (broad.r - 0.5) * 0.42 + (mid.g - 0.5) * 0.4 + (small.g - 0.5) * 0.26
		- 0.35 * g.damp - 0.12 * g.shade - 0.45 * s.tuft + 0.5 * smoothstep(0.1, 0.7, g.wear);
	float poor = smoothstep(0.12, 0.95, dry);
	
	float round_ = PATCH(mat2(-0.6, 0.8, -0.8, -0.6) * p / 19.0).g;
	s.clover = smoothstep(0.76, 0.9, round_ + 0.12 * (small.b - 0.5)) * (1.0 - g.kind.z)
		* (1.0 - smoothstep(0.35, 0.7, g.wear)) * step(0.01, uYear.y - 0.6);
	s.leaf = mix(uLeaf, uPoor, poor);
	s.through = uThrough * mix(vec3(1.0), vec3(1.25, 0.95, 1.6), poor);
	
	s.through *= 1.0 - 0.6 * smoothstep(0.1, 0.5, g.wear);
	
	float other = mid.r;
	s.leaf *= mix(vec3(0.84, 0.9, 1.0), vec3(1.14, 1.08, 0.94), other);
	s.leaf *= mix(vec3(1.0), vec3(0.72, 0.84, 0.8), max(s.tuft, 0.6 * g.damp));
	s.leaf *= mix(vec3(0.84, 0.86, 0.9), vec3(1.16, 1.14, 1.05), hand.r);
	s.leaf = mix(s.leaf, uLeaf * vec3(0.84, 0.92, 0.95), s.clover * 0.75);
	s.through = mix(s.through, uThrough * vec3(0.85, 0.92, 1.1), s.clover * 0.75);
	s.leaf = mix(s.leaf, uLeaf * vec3(0.9, 0.96, 0.9), g.shade * 0.5);
	s.straw = uStraw * mix(0.8, 1.15, other);
	s.dead = clamp(uYear.z * 0.5 + poor * 0.42 * (0.4 + 0.6 * small.g + 0.6 * hand.r) - 0.2 * s.tuft
		- 0.3 * s.clover, 0.03, 0.85);
	s.tall *= mix(1.0, 0.62, s.clover * (1.0 - g.kind.y));
	s.line = 0.0;
	if (g.mow > 0.0) {
		float way = (g.mow * 255.0 - 1.0) / 254.0 * 3.14159265;
		s.line = sin(dot(p, vec2(-sin(way), cos(way))) * 3.14159265 / 2.6);
		s.line = clamp(s.line * 5.0, -1.0, 1.0);
	}
	
	float hold = hand.g * 0.4 + small.b * 0.2 + small.r * 0.25 + mid.b * 0.15;
	s.cover = 1.0 - smoothstep(-0.13, 0.13, g.wear - 0.32 - 0.5 * hold);
	s.cover *= 1.0 - 0.55 * smoothstep(0.35, 0.95, g.shade + 0.35 * (hold - 0.5));
	
	s.cover *= smoothstep(-0.03, 0.16, g.edge + (hold - 0.5) * 0.22);
	return s;
}
 
void bloomAt(vec2 p, Green g, Sward s, out vec4 wild, out vec4 others) {
	float open_ = (1.0 - smoothstep(0.35, 0.8, g.shade)) * (1.0 - smoothstep(0.3, 0.6, g.wear))
		* smoothstep(0.02, 0.2, g.edge) * (1.0 - g.kind.y) * (1.0 - 0.8 * g.kind.z);
	vec4 a = PATCH(mat2(0.28, 0.96, -0.96, 0.28) * p / 27.0);
	vec4 b = PATCH(mat2(-0.8, 0.6, -0.6, -0.8) * p / 43.0);
	
	wild.x = uBloom.x * smoothstep(0.45, 0.95, a.g) * (0.25 + 0.75 * smoothstep(0.3, 0.7, a.b));
	wild.yz = uBloom.yz * (0.12 + 0.88 * smoothstep(0.4, 0.9, b.g));
	wild.w = uBloom.w * s.clover;
	wild *= open_;
	others.x = 190.0 * s.clover * open_;
	others.y = uSown * g.kind.y * (0.3 + 0.9 * a.r) * smoothstep(0.02, 0.2, g.edge);
	others.z = uYear.w * 300.0 * (0.03 + 2.3 * g.shade + 0.08 * smoothstep(0.6, 1.0, b.r));
	others.w = 5.0 * g.damp * open_ * (1.0 - g.kind.z) * smoothstep(0.3, 0.8, a.r);
}
 
float snowDeep(vec2 p) {
	float gone = PATCH(p / 47.0).g * 0.32 + PATCH(mat2(0.8, 0.6, -0.6, 0.8) * p / 11.0).g * 0.3
		+ PATCH(mat2(0.6, -0.8, 0.8, 0.6) * p / 2.7).g * 0.22 + PATCH(p / 0.61).b * 0.16;
	return max(uSnow * 0.17 - 0.012 - 0.055 * gone * (1.0 - uSnow), 0.0);
}
`,G={uBase:{value:new e},uPixel:{value:.001}},Le=`
${fe}
void RE_Direct_Blade(const in IncidentLight directLight, const in vec3 geometryPosition,
	const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	float facing = dot(geometryNormal, directLight.direction);
	float between = dot(geometryViewDir, directLight.direction);
	vec3 own = facing > 0.0 ? bladeLeaf * facing : bladeThrough * -facing;
	vec3 all = 2.0 * leafScatter(bladeLeaf, bladeThrough, between);
	vec3 sun = directLight.color * vDeep.x;
	reflectedLight.directDiffuse += sun * RECIPROCAL_PI * mix(own, all, 0.25 + 0.6 * vDeep.z);
	
	reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * ${b} * vDeep.y
		* underSky(bladeLeaf, bladeThrough) * max(dot(bladeSky, directLight.direction), 0.0);
	vec3 gloss = facing > 0.0
		? facing * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material) : vec3(0.0);
	reflectedLight.directSpecular += sun * bladeWax
		* mix(gloss, vec3(2.0 * leafGloss(between) * RECIPROCAL_PI), vDeep.z * 0.8);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Blade
`,K=`
varying vec3 vBlade, vSide, vDeep;
varying float vSun;
`;function q(e,t,n){let r=new h({roughness:.42,side:2});r.alphaToCoverage=n.cut??!1,ie(r,{soak:0,film:.24,snow:!1,head:`${K}${n.varyings}
			vec3 bladeLeaf, bladeThrough;
			float bladeWax = 1.0;
			/** Up, as the camera has it. */
			vec3 bladeSky = vec3(0.0, 1.0, 0.0);
			${n.head??``}`,colour:`
			${n.colour}
			
			diffuseColor.rgb = (bladeLeaf + bladeThrough) * 0.62 * vDeep.y;`});let i=r.onBeforeCompile;return r.onBeforeCompile=(a,o)=>{i.call(r,a,o),Object.assign(a.uniforms,e.uniforms,H,G,R,{uMany:t}),a.vertexShader=a.vertexShader.replace(`#include <common>`,`#include <common>
				attribute vec4 iSquare, iRing;
				uniform vec3 uBase, uMeadowEye, uLamp;
				uniform vec2 uMany, uWind;
				uniform float uPixel, uTime, uSnow, uWet;
				${K}${n.varyings}
				#define PATCH(at) textureLod(uPatches, at, 0.0)
				${L}${W}${_e}${ve}${ge}
				${n.corners}`).replace(`#include <beginnormal_vertex>`,`${n.place}\nvec3 objectNormal = bladeOut;`).replace(`#include <begin_vertex>`,`vec3 transformed = bladeAt;
vBlade = bladeOut;`),a.fragmentShader=Re(a.fragmentShader,n.cut??!1)},r.customProgramCacheKey=()=>`meadow ${n.key}`,r}function Re(e,t){return e.replace(`#include <lights_physical_pars_fragment>`,`#include <lights_physical_pars_fragment>\n${Le}`).replace(`#include <normal_fragment_begin>`,`#include <normal_fragment_begin>
				{
					// A blade is a gutter, not a board: its light runs across it.
					vec3 out_ = normalize(vBlade);
					if (dot(out_, cameraPosition - vCity) < 0.0) out_ = -out_;
					normal = normalize((viewMatrix * vec4(out_ + vSide * 0.55, 0.0)).xyz);
					nonPerturbedNormal = normal;
					bladeSky = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
				}`).replace(`#include <lights_fragment_maps>`,`vec3 bladeNormal = geometryNormal;
				geometryNormal = normalize(mix(normal, bladeSky, 0.7));
				#include <lights_fragment_maps>
				geometryNormal = bladeNormal;`).replace(`#include <aomap_fragment>`,`reflectedLight.indirectSpecular *= vDeep.y * 0.5 * bladeWax;`).replace(`#include <opaque_fragment>`,`#include <opaque_fragment>
				${t?``:`gl_FragColor.a = mix(gl_FragColor.a, 1.0, 0.7);`}`).replace(`#include <lights_fragment_begin>`,`#define sunReaches(map, at) vSun
#include <lights_fragment_begin>
#undef sunReaches`)}var ze=class{frustum=new s;view=new ee;box=new f;eye=new e;baseX=0;baseZ=0;look(e,t,n){this.view.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),this.frustum.setFromProjectionMatrix(this.view),this.eye.copy(e.position),this.baseX=t,this.baseZ=n}fill(e,t,n,[r,i]){let{eye:a}=this,{side:o}=e,s=o/2,c=e.from/w,[l,u]=[Math.floor((a.x-e.to)/o),Math.floor((a.x+e.to)/o)],[d,f]=[Math.floor((a.z-e.to)/o),Math.floor((a.z+e.to)/o)];r.n=i.n=0;for(let p=d;p<=f;p++)for(let d=l;d<=u;d++){let l=(d+.5)*o,u=(p+.5)*o,f=Math.abs(l-a.x),m=Math.abs(u-a.z),h=Math.hypot(Math.max(f-s,0),Math.max(m-s,0));if(h>e.to)continue;let g=n.floor(l,u),_=Math.hypot(h,Math.max(Math.abs(a.y-g)-s*.4,0));if(_>e.to||Math.hypot(f+s,m+s,a.y-g+s*.4)<c||!this.seen(l,g,u,s,t)||!Be(n,l,u,o))continue;let v=_<e.from*1.19?r:i,y=v.n*8;y>=v.squares.length||(v.squares[y]=l-s-this.baseX,v.squares[y+1]=u-s-this.baseZ,v.squares[y+2]=o,v.squares[y+3]=Ve(d,p),v.squares[y+4]=e.from,v.squares[y+5]=e.to,v.n++)}}seen(e,t,n,r,i){let{box:a}=this,o=r*.4;return a.min.set(e-r-i,t-o,n-r-i),a.max.set(e+r+i,t+o+i*1.6,n+r+i),this.frustum.intersectsBox(a)}};function Be(e,t,n,r){let i=Math.max(Math.ceil(r/3),1),a=r/i*.71;for(let o=0;o<i;o++)for(let s=0;s<i;s++){let[c,l]=[(s+.5)/i-.5,(o+.5)/i-.5];if(e.edge(t+c*r,n+l*r)>-Math.min(a,1.9))return!0}return!1}function Ve(e,t){let n=Math.imul(e,374761393)^Math.imul(t,668265263);return n=Math.imul(n^n>>>13,0x4bf19f61),((n^n>>>16)>>>8)/16777216}var He=220;function Ue(e,t,n,r){let o=new i;for(let[t,n]of Object.entries(e.attributes))o.setAttribute(t,n);o.setIndex(e.index),o.setDrawRange(0,n*t);let s=new Float32Array(He*8),c=new te(s,8);c.setUsage(_),o.setAttribute(`iSquare`,new a(c,4,0)),o.setAttribute(`iRing`,new a(c,4,4)),o.instanceCount=0;let l=new v(o,r);return l.frustumCulled=!1,l.receiveShadow=!0,l.onBeforeRender=(e,t,n)=>{let r=e.getRenderTarget()?.height??e.domElement.height;G.uPixel.value=2/(n.projectionMatrix.elements[5]*r)},{squares:s,n:0,count:n,mesh:l,buffer:c}}var J=class{group=new d;all;constructor(e,t,n){this.all=e.map(e=>{let{geometry:r,each:i,counts:a}=t(e),o=e=>Ue(r,i,e,n);return{ring:e,lots:[o(a[0]),o(a[1])]}}),this.group.add(...this.all.flatMap(e=>e.lots.map(e=>e.mesh)))}lay(e,t,n){for(let{ring:r,lots:i}of this.all){e.fill(r,n,t,i);for(let{mesh:e,buffer:t,n}of i)e.geometry.instanceCount=n,e.visible=n>0,e.position.copy(G.uBase.value),n&&(t.clearUpdateRanges(),t.addUpdateRange(0,n*8),t.needsUpdate=!0)}}get laid(){let e=0;for(let{lots:t}of this.all)for(let n of t)e+=n.n*n.count;return e}dispose(){for(let{lots:e}of this.all)for(let{mesh:t}of e)t.geometry.dispose();this.group.clear()}},Y=e=>e<2?3:e<5?2:1;function X(e,t){let n=(n,r)=>((.5+e*n+(k(e,r,7)-.5)*t)%1+1)%1;return[n(.7548776662,1),n(.569840291,2)]}function We(e,t){let r=new i,a=t*2+1,o=new Float32Array(e*a*3),s=new Float32Array(e*a*4),c=[];for(let n=0;n<e;n++){let[e,r]=X(n,.035);for(let i=0;i<a;i++){let c=n*a+i,l=Math.floor(i/2)/t;o.set([i===a-1?0:i%2*2-1,l,n],c*3),s.set([e,r,k(n,3,7),k(n,4,7)],c*4)}for(let e=0;e+2<a;e++)c.push(n*a+e,n*a+e+1+e%2,n*a+e+2-e%2)}return r.setAttribute(`position`,new n(o,3)),r.setAttribute(`seed`,new n(s,4)),r.setIndex(c),r}var Ge=class{field;group=new d;many={value:new o};material;layers;effort;constructor(e){this.field=e,this.group.name=`blades`,this.material=q(e,this.many,{key:`blades`,varyings:`varying vec3 vLeaf, vThrough;`,corners:`attribute vec4 seed;
#define joint position`,place:ye,colour:`bladeLeaf = vLeaf; bladeThrough = vThrough;`})}build(e){this.layers?.dispose(),this.group.clear(),this.effort=e,this.many.value.set(e.blades,e.reach);let t=D(e.reach),n=(t,n)=>O(t,e.blades,e.reach,n),r=[1,2,3].map(e=>{let r=t.filter(t=>Y(t.from)===e).map(e=>n(e));return We(Math.max(0,...r),e)});this.layers=new J(t,e=>{let t=Y(e.from),i=[n(e),n(e,e.from*T)];return{geometry:r[t-1],each:(t*2-1)*3,counts:i}},this.material),this.group.add(this.layers.group)}update(e,t){let n=S[e.quality];this.effort!==n&&this.build(n),this.group.visible=e.above<n.reach,this.group.visible&&this.layers.lay(t,this.field,.7)}get laid(){return this.group.visible?this.layers?.laid??0:0}dispose(){this.layers?.dispose(),this.material.dispose()}},Ke={daisy:0,dandelion:1,clock:2,clover:3,leaf:4,poppy:5,fallen:6,feather:7,cornflower:8,oxeye:9,buttercup:10},qe={daisy:[.023,.018,.12,.35],dandelion:[.036,.03,-.25,.3],clock:[.044,.09,-.9,.1],clover:[.022,.02,-.85,.2],leaf:[.025,0,.18,.5],poppy:[.066,.12,.45,.5],fallen:[.075,-.004,.12,.7],feather:[.034,-.006,.1,.5],cornflower:[.036,.16,.3,.4],oxeye:[.046,.14,.08,.4],buttercup:[.024,.08,.5,.4]},Je=Object.values(qe).map(e=>`vec4(${e.map(e=>e.toFixed(4)).join(`, `)})`).join(`,
	`),Ye=`
attribute vec4 seed;
#define joint position
const vec4 BUILD[${Object.keys(qe).length}] = vec4[](
	${Je}
);
`,Xe=`
	vec2 rel = iSquare.xy + fract(seed.xy + vec2(iSquare.w, fract(iSquare.w * 7.31))) * iSquare.z;
	vec2 rootAt = uBase.xz + rel;
	vec3 bladeAt = vec3(rel.x, floorAt(rootAt) - uBase.y, rel.y);
	vec3 bladeOut = vec3(0.0, 1.0, 0.0);
	float d = distance(bladeAt + uBase, uMeadowEye);
	float room = iSquare.z * iSquare.z;
	vec4 dice = dice4(rootAt * 41.0 + seed.zw * 23.0);
	float nth = joint.z + dice.x;
	float want = wanted(d, uMany.x, uMany.y, iRing.xy) * room;
	bool gone = nth > want;
	if (!gone) {
		Green g = greenAt(rootAt);
		Sward s = swardAt(rootAt, g);
		vec4 wild, others;
		bloomAt(rootAt, g, s, wild, others);
		others.x *= 1.0 - smoothstep(7.0, 12.0, d);
		float all = dot(wild + others, vec4(1.0));
		
		float share = ringRamp(iRing.x, d) * (1.0 - ringRamp(iRing.y, d));
		float left = min(all * room * share, want);
		float grow = clamp((left - nth) * 3.0 + 0.35, 0.0, 1.0) * step(nth, left);
		gone = grow <= 0.0;
		vec4 more = dice4(dice.wy * 83.0 + seed.zw * 47.0);
		float pick = dice.y * all;
		int kind = 7;
		vec4 sum = vec4(wild.x, wild.x + wild.y, wild.x + wild.y + wild.z, dot(wild, vec4(1.0)));
		if (pick < sum.w) kind = pick < sum.x ? 0 : pick < sum.y ? 1 : pick < sum.z ? 2 : 3;
		else if (pick < sum.w + others.x) kind = 4;
		else if (pick < sum.w + others.x + others.y)
			kind = more.x < 0.18 ? 5 : more.x < 0.36 ? 8 : more.x < 0.68 ? 9 : 10;
		else if (pick < sum.w + others.x + others.y + others.z) kind = 6;
		vec4 build = BUILD[kind];
		
		float size = build.x * (kind == 7 ? 0.25 + 0.75 * dice.z * dice.z : 0.72 + 0.56 * dice.z) * grow;
		
		size = max(size, uPixel * d * 1.15 * step(0.01, grow));
		bool lies = kind == 6 || kind == 7;
		float high = lies ? s.tall * (0.35 + 0.5 * more.y) : s.tall * (0.85 + 0.3 * more.y) + build.y * (0.5 + more.z);
		if (g.kind.y > 0.5 && !lies) high = s.tall * (0.8 + 0.6 * more.y);
		float turn = dice.w * 6.2831853, tip = build.w * more.w;
		
		vec2 to = normalize(vec2(cos(turn), sin(turn)) + uLamp.xz * (lies ? 0.0 : 0.8));
		vec3 up = normalize(vec3(to.x * sin(tip), cos(tip), to.y * sin(tip)));
		vec3 one = normalize(cross(up, vec3(-to.y, 0.02, to.x)) + 1e-4);
		vec3 two = cross(up, one);
		vec2 blown = lies ? vec2(0.0) : windAt(rootAt, dice.w) * high * 0.8;
		
		float lying = snowDeep(rootAt);
		if (lying > 0.0) high = lies && more.z > 0.6 ? 0.006 : high - lying;
		vec3 middle = vec3(blown.x, high, blown.y);
		
		vFlower = vec4(joint.xy, float(kind), kind == 6 && uYear.w < 0.1 ? 0.7 + 0.3 * more.x : more.x);
		if (joint.x < 2.0) {
			float c = cos(turn), sn = sin(turn);
			vec2 at = mat2(c, sn, -sn, c) * joint.xy;
			float r2 = dot(joint.xy, joint.xy);
			bladeAt += middle + (one * at.x + two * at.y + up * build.z * (r2 - 0.5)) * size * 0.5;
			bladeOut = up;
			vSide = -(one * at.x + two * at.y) * build.z * 1.6;
		} else {
			
			vec3 look = normalize(bladeAt + uBase - uMeadowEye);
			vec3 side = normalize(vec3(-look.z, 0.0, look.x) + 1e-4);
			float thin = lies || kind == 4 && d > 4.0 ? 0.0 : 0.0016 * grow;
			bladeAt += middle * joint.y + side * (joint.x - 4.0) * thin * 0.5;
			bladeOut = -look;
			vSide = side * (joint.x - 4.0);
		}
		bool ball = kind == 2 || kind == 3;
		vDeep = vec3(joint.x < 2.0 ? (kind == 4 ? 0.7 : lies ? 0.85 : 1.0) : 0.6, joint.x < 2.0 ? (lies ? 0.7 : 1.1) : 0.5,
			ball ? 0.8 : smoothstep(3.0, 9.0, d) * 0.6);
		vSun = sunOn(bladeAt + uBase + uLamp * 0.03, more.yz);
		vGreen = s.leaf;
	}
	if (gone) bladeAt = vec3(0.0, -9.0, 0.0);
`,Z=e=>`kind == ${Ke[e]}`,Ze=`
	{
		int kind = int(vFlower.z + 0.5);
		vec2 q = vFlower.xy;
		float r = length(q), a = atan(q.y, q.x), dice = vFlower.w;
		float px = max(fwidth(r), 1e-4);
		
		float plain = smoothstep(0.12, 0.5, px);
		float edge = 0.98, inner = 0.0;
		bladeWax = 0.5;
		if (q.x > 2.0) {
			bladeLeaf = vGreen * vec3(0.9, 0.95, 0.9);
			bladeThrough = bladeLeaf * 0.3;
			edge = 99.0;
		} else if (${Z(`daisy`)} || ${Z(`oxeye`)}) {
			float n = ${Z(`daisy`)} ? 24.0 : 19.0, eye_ = ${Z(`daisy`)} ? 0.36 : 0.32;
			float petal = abs(sin(a * n * 0.5 + dice * 7.0));
			edge = mix(0.8 + 0.2 * sqrt(petal), 0.9, plain);
			inner = smoothstep(eye_ + 0.03, eye_ - 0.03, r);
			bladeLeaf = mix(vec3(0.74, 0.75, 0.74) * mix(0.66 + 0.34 * petal, 0.86, plain), vec3(0.72, 0.4, 0.012), inner);
			bladeLeaf = mix(bladeLeaf, vec3(0.62, 0.36, 0.42), smoothstep(0.75, 1.0, r) * 0.5 * step(0.7, dice) * (1.0 - inner));
			bladeThrough = mix(vec3(0.3, 0.3, 0.26), vec3(0.05, 0.03, 0.0), inner);
		} else if (${Z(`dandelion`)}) {
			float ray = abs(sin(a * 31.0 + floor(r * 5.0) * 1.7));
			edge = mix(0.78 + 0.22 * ray, 0.9, plain);
			bladeLeaf = vec3(0.82, 0.5, 0.008) * mix(0.55 + 0.5 * ray * r + 0.25 * r, 0.9, plain);
			bladeThrough = vec3(0.25, 0.14, 0.0);
		} else if (${Z(`clock`)}) {
			float ray = abs(sin(a * 17.0 + r * 9.0)) * abs(sin(r * 14.0 + 1.0));
			bladeLeaf = vec3(0.42, 0.41, 0.38);
			bladeThrough = vec3(0.4, 0.39, 0.36);
			inner = smoothstep(0.2, 0.12, r);
			bladeLeaf = mix(bladeLeaf, vec3(0.14, 0.1, 0.05), inner);
			diffuseColor.a = clamp(mix(0.25 + 0.6 * ray, 0.45, plain) + smoothstep(0.7, 0.95, r) * 0.35 + inner, 0.0, 1.0);
		} else if (${Z(`clover`)}) {
			float floret = abs(sin(a * 9.0 + floor(r * 4.0) * 2.4));
			bladeLeaf = mix(vec3(0.66, 0.64, 0.58), vec3(0.5, 0.2, 0.32), step(0.72, dice) * smoothstep(0.1, 0.8, r));
			bladeLeaf *= mix(0.55 + 0.5 * floret, 0.8, plain);
			bladeThrough = bladeLeaf * 0.4;
		} else if (${Z(`leaf`)}) {
			
			float third = 2.0943951, b = mod(a + third * 0.5, third) - third * 0.5;
			vec2 t = vec2(cos(b), sin(b)) * r;
			edge = length((t - vec2(0.52, 0.0)) * vec2(1.0, 1.08 - 0.25 * t.x)) / 0.47;
			float mark = smoothstep(0.09, 0.03, abs(t.x - 0.5 + abs(t.y) * 0.8)) * smoothstep(0.4, 0.2, abs(t.y));
			bladeLeaf = uLeaf * vec3(0.6, 0.8, 0.85) * (0.75 + 0.5 * dice) * (1.0 + 0.7 * mark) * (0.9 + 0.2 * smoothstep(0.0, 0.05, abs(t.y)));
			bladeThrough = uThrough * vec3(0.7, 0.85, 1.0);
			r = edge;
			edge = 1.0;
			px = max(fwidth(r), 1e-4);
			bladeWax = 0.8;
		} else if (${Z(`poppy`)}) {
			float fold = abs(sin(a * 2.0));
			edge = 0.86 + 0.12 * fold;
			inner = smoothstep(0.2, 0.14, r);
			bladeLeaf = mix(vec3(0.62, 0.028, 0.012) * (0.75 + 0.35 * fold), vec3(0.012, 0.01, 0.014), inner);
			bladeThrough = vec3(0.4, 0.02, 0.005) * (1.0 - inner);
		} else if (${Z(`cornflower`)}) {
			float ray = abs(sin(a * 4.5 + dice * 5.0));
			edge = mix(0.55 + 0.45 * sqrt(ray), 0.8, plain);
			bladeLeaf = mix(vec3(0.045, 0.085, 0.48), vec3(0.1, 0.03, 0.22), smoothstep(0.45, 0.3, r));
			bladeThrough = vec3(0.02, 0.04, 0.22);
		} else if (${Z(`buttercup`)}) {
			float petal = abs(cos(a * 2.5));
			edge = mix(0.7 + 0.3 * petal, 0.9, plain);
			bladeLeaf = vec3(0.8, 0.56, 0.01) * mix(0.8 + 0.25 * petal, 0.95, plain);
			bladeThrough = vec3(0.35, 0.22, 0.0);
			bladeWax = 1.6;
		} else if (${Z(`fallen`)}) {
			
			float wide = 0.62 * (1.0 - 0.45 * q.x) * sqrt(max(1.0 - q.x * q.x, 0.0));
			float vein = abs(sin((q.x * 1.4 - abs(q.y)) * 13.0));
			vec3 fresh = mix(vec3(0.52, 0.3, 0.035), vec3(0.42, 0.13, 0.03), fract(dice * 7.0));
			bladeLeaf = mix(fresh, vec3(0.15, 0.1, 0.057), smoothstep(0.25, 0.72, dice)) * mix(0.8 + 0.25 * vein, 0.95, plain);
			bladeLeaf *= 0.75 + 0.35 * smoothstep(0.0, 0.05, abs(q.y));
			bladeThrough = bladeLeaf * vec3(0.8, 0.6, 0.3);
			r = abs(q.y) / max(wide, 1e-3);
			px = max(fwidth(q.y) / max(wide, 0.08), 1e-4);
			bladeLeaf *= 1.0 - 0.35 * uWet;
		} else {
			float bow = q.y - 0.22 * q.x * q.x + 0.1;
			r = abs(bow) / (0.2 * sqrt(max(1.0 - q.x * q.x, 0.0)) + 0.012);
			px = max(fwidth(q.y) * 5.0, 1e-4);
			bladeLeaf = vec3(0.78, 0.78, 0.76) * (0.8 + 0.2 * step(0.02, abs(bow)));
			bladeThrough = vec3(0.3);
		}
		float mask = clamp((edge - r) / px + 0.5, 0.0, 1.0);
		diffuseColor.a = min(diffuseColor.a, mask);
		if (diffuseColor.a < 0.05) discard;
	}
`,Qe=190,Q=6;function $e(e,t){let r=new i,[a,o,s]=[[],[],[]],c=t?Array.from({length:7},(e,t)=>{let n=t/6*Math.PI*2;return t===6?[0,0]:[Math.cos(n)*1.155,Math.sin(n)*1.155]}):[[-1,-1],[1,-1],[1,1],[-1,1]],l=[[3,0],[5,0],[4,1]];for(let n=0;n<e;n++){let e=a.length/3,r=t?[...c,...l]:c,[i,u]=X(n,.3);for(let[e,t]of r)a.push(e,t,n),o.push(i,u,k(n,13,7),k(n,14,7));if(t){for(let t=0;t<6;t++)s.push(e+6,e+t,e+(t+1)%6);s.push(e+7,e+8,e+9)}else s.push(e,e+1,e+2,e,e+2,e+3)}return r.setAttribute(`position`,new n(a,3)),r.setAttribute(`seed`,new n(o,4)),r.setIndex(s),r}var et=class{field;group=new d;many={value:new o};material;layers;effort;constructor(e){this.field=e,this.group.name=`flowers`,this.material=q(e,this.many,{key:`flowers`,varyings:`varying vec4 vFlower; varying vec3 vGreen;`,corners:Ye,place:Xe,colour:Ze,head:`uniform vec3 uLeaf, uThrough;`,cut:!0})}build(e){this.layers?.dispose(),this.group.clear(),this.effort=e,this.many.value.set(e.flowers,e.flowerReach);let t=D(e.flowerReach),n=(t,n)=>Math.ceil(Math.min(O(t,e.flowers,e.flowerReach,n),Qe*t.side**2+1)),r=[!0,!1].map(e=>{let r=t.filter(t=>t.from<Q===e).map(e=>n(e));return $e(Math.max(0,...r),e)});this.layers=new J(t,e=>{let t=e.from<Q,i=[n(e),n(e,e.from*T)];return{geometry:r[+!t],each:t?21:6,counts:i}},this.material),this.group.add(this.layers.group)}update(e,t){let n=S[e.quality];this.effort!==n&&this.build(n),this.group.visible=e.above<n.flowerReach,this.group.visible&&this.layers.lay(t,this.field,.9)}get laid(){return this.group.visible?this.layers?.laid??0:0}dispose(){this.layers?.dispose(),this.material.dispose()}},$=ae(`lawn`),tt=`
uniform vec3 uMeadowEye;
uniform float uMeadowReach;
struct Turf {
	 
	vec3 leaf, through, sky;
	 
	vec3 earth;
	float cover, thick;
	 
	float under, dim;
	vec3 up;
	float snow, rough;
};
Turf turf;
float turfOn = 0.0;

 
vec3 soil(vec2 p, float px, float damp) {
	vec4 a = PATCH(p / 3.1), b = PATCH(mat2(0.8, -0.6, 0.6, 0.8) * p / 0.53);
	vec3 c = mix(vec3(0.145, 0.108, 0.072), vec3(0.235, 0.19, 0.138), a.g * 0.55 + a.b * 0.45);
	float stones = smoothstep(0.8, 0.95, b.r) * smoothstep(0.03, 0.006, px);
	c = mix(c, vec3(0.3, 0.28, 0.25) * (0.7 + 0.6 * b.g), stones * 0.7);
	return c * (1.0 - 0.5 * max(damp, uWet)) * (0.82 + 0.36 * b.b);
}

void growTurf(vec3 at, vec3 up) {
	vec2 p = at.xz;
	Green g = lawnAt(p);
	Sward s = swardAt(p, g);
	float d = distance(at, uMeadowEye);
	vec2 wide = fwidth(p);
	float px = max(wide.x, wide.y);
	CityPhoto photo = cityPhoto(${oe(`lawn`)}, p / ${$.metres.toFixed(2)}, vec2(${$.jump[0].toFixed(6)}));
	float grain_ = photoLight(photo.tone);
	turf.leaf = mix(s.leaf, s.straw, s.dead * 0.8);
	turf.through = mix(s.through, s.straw * 0.35, s.dead * 0.8);
	
	vec4 wild, others;
	bloomAt(p, g, s, wild, others);
	float far_ = smoothstep(uMeadowReach * 0.3, uMeadowReach * 0.75, d);
	vec3 petals = vec3(0.8) * (wild.x * 0.0004 + others.w * 0.001) + vec3(0.75, 0.45, 0.01) * wild.y * 0.0012
		+ vec3(0.6, 0.5, 0.52) * wild.w * 0.0004 + vec3(0.32, 0.17, 0.045) * min(others.z * 0.0028, 0.5);
	turf.leaf += petals * far_;
	turf.leaf = mix(turf.leaf, vec3(0.3, 0.17, 0.14), min(others.y * 0.0035, 0.4) * far_);
	
	
	vec4 bunch = patchApart(mat2(0.36, -0.93, 0.93, 0.36) * p, 0.46);
	float lit = 1.0 + (0.95 * (bunch.g - 0.5) + 1.3 * (bunch.b - 0.5)) * smoothstep(0.0, 0.5, s.cover);
	vec3 tone = mix(vec3(1.0), photo.tone, 0.9) * vec3(lit * 1.02, lit, lit * 0.95);
	turf.leaf *= tone * (1.0 - 0.28 * uWet);
	turf.through *= tone * (1.0 - 0.2 * uWet);
	
	float moss = smoothstep(0.35, 0.8, g.shade + (PATCH(p / 5.7).g - 0.5) * 0.7) * (1.0 - 0.6 * g.wear);
	vec3 earth = soil(p, px, g.damp);
	
	float cushion = smoothstep(0.32, 0.62, PATCH(p / 1.7).g * 0.5 + PATCH(p / 0.37).r * 0.3 + grain_ * 0.25);
	turf.earth = mix(earth, vec3(0.068, 0.076, 0.025) * (0.35 + 1.2 * grain_), moss * (0.2 + 0.6 * cushion));
	
	float bit = mix(PATCH(p / 0.83).g, grain_ * 0.6, 0.3);
	turf.cover = mix(smoothstep(-0.16, 0.16, s.cover - 0.08 - 0.84 * bit), s.cover, smoothstep(0.004, 0.03, px));
	turf.thick = 1.5 * s.cover * (1.0 - 0.5 * smoothstep(0.1, 0.5, g.wear));
	
	float near_ = 1.0 - smoothstep(uMeadowReach * 0.07, uMeadowReach * 0.3, d);
	near_ *= smoothstep(0.03, 0.08, s.tall);
	turf.under = near_ * s.cover;
	turf.earth = mix(turf.earth, mix(earth * 0.7, s.straw * 0.6, 0.55), turf.under);
	turf.leaf = mix(turf.leaf, mix(turf.leaf, s.straw * 0.8, 0.4 * s.litter), turf.under);
	turf.dim = mix(1.0, 0.9, turf.under);
	turf.sky = underSky(turf.leaf, turf.through);
	
	const float STEP_ = 0.06;
	vec2 q = mat2(0.6, -0.8, 0.8, 0.6) * p / 7.9;
	float here = PATCH(q).a + 0.35 * PATCH(q * 5.0).r;
	vec2 slope = vec2(PATCH(q + mat2(0.6, -0.8, 0.8, 0.6) * vec2(STEP_, 0.0) / 7.9).a
			+ 0.35 * PATCH((q + mat2(0.6, -0.8, 0.8, 0.6) * vec2(STEP_, 0.0) / 7.9) * 5.0).r - here,
		PATCH(q + mat2(0.6, -0.8, 0.8, 0.6) * vec2(0.0, STEP_) / 7.9).a
			+ 0.35 * PATCH((q + mat2(0.6, -0.8, 0.8, 0.6) * vec2(0.0, STEP_) / 7.9) * 5.0).r - here) / STEP_;
	slope *= s.tall * 0.28;
	slope += photo.lean * vec2(-1.0, 1.0) * 0.35 * smoothstep(0.08, 0.02, px);
	turf.up = normalize(up - vec3(slope.x, 0.0, slope.y));
	
	if (g.mow > 0.0) {
		float way = (g.mow * 255.0 - 1.0) / 254.0 * 3.14159265;
		vec2 to = normalize(p - uMeadowEye.xz + 1e-3);
		float laid = s.line * dot(to, vec2(cos(way), sin(way)));
		turf.leaf *= 1.0 + 0.16 * laid;
		turf.sky *= 1.0 + 0.16 * laid;
	}
	float lying = snowDeep(p);
	turf.snow = smoothstep(0.0, mix(0.34, 0.12, turf.under), lying / (s.tall * s.cover + 0.012));
	float frost = uFrost * (1.0 - 0.8 * g.shade) * 0.5;
	turf.leaf = mix(turf.leaf, vec3(0.55, 0.61, 0.67), frost * 0.7);
	turf.sky = mix(turf.sky, vec3(0.42, 0.47, 0.53), frost * 0.7);
	turf.earth = mix(turf.earth, vec3(0.45, 0.48, 0.52), frost * 0.4);
	turf.rough = mix(0.96, 0.72, uWet * (1.0 - s.cover));
}
 
vec3 turfLit(vec3 toLamp, vec3 toEye, vec3 up) {
	float sun = max(dot(up, toLamp), 0.0), eye = max(dot(up, toEye), 0.03);
	float between = dot(toLamp, toEye);
	
	float back = 1.0 + 0.55 * exp((between - 1.0) * 9.0);
	vec3 layer = 2.0 * (leafScatter(turf.leaf, turf.through, between) * back + leafGloss(between) * (1.0 - 0.4 * turf.under))
		* leafDepth(sun, eye);
	
	layer += turf.sky * ${b} * sun;
	float reached = mix(1.0, exp(-0.25 * turf.thick / max(sun, 0.3)) * 0.4 + 0.6, turf.under);
	vec3 lit = mix(turf.earth * sun, layer, turf.cover) * reached;
	return mix(lit, vec3(0.84, 0.87, 0.92) * sun, turf.snow);
}
`,nt=e=>`
	turfOn = clamp(${e}, 0.0, 1.0);
	if (turfOn > 0.0) {
		growTurf(vCity, normalize(vUpward));
		vec3 even = mix(turf.earth, turf.sky, turf.cover) * turf.dim;
		even = mix(even, vec3(0.84, 0.87, 0.92), turf.snow);
		diffuseColor.rgb = mix(diffuseColor.rgb, even, turfOn);
	}
`,rt=`
void RE_Direct_Turf(const in IncidentLight directLight, const in vec3 geometryPosition,
	const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	if (turfOn < 1.0) {
		IncidentLight rest = directLight;
		rest.color *= 1.0 - turfOn;
		RE_Direct_Physical(rest, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
	}
	if (turfOn > 0.0) reflectedLight.directDiffuse += directLight.color * turfOn * RECIPROCAL_PI
		* turfLit(directLight.direction, geometryViewDir, normalize((viewMatrix * vec4(turf.up, 0.0)).xyz));
}
#undef RE_Direct
#define RE_Direct RE_Direct_Turf
`;function it(e,t,n=`smoothstep(-0.02, 0.02, greenAt(vCity.xz).edge)`,r={value:64}){let i=e.onBeforeCompile,a=e.customProgramCacheKey;return e.onBeforeCompile=(a,o)=>{i.call(e,a,o),o&&le(o),Object.assign(a.uniforms,ue,t.uniforms,H,{uMeadowReach:r});let s=a.fragmentShader.includes(x)?``:x;a.fragmentShader=a.fragmentShader.replace(`void main() {`,`#define PATCH(at) texture2D(uPatches, at)
				${s}${L}${W}${fe}${tt}${rt}
				void main() {`).replace(`#include <roughnessmap_fragment>`,`${nt(n)}\n#include <roughnessmap_fragment>`).replace(`#include <lights_physical_fragment>`,`if (turfOn > 0.0) roughnessFactor = mix(roughnessFactor, mix(turf.rough, 0.9, turf.snow), turfOn);
#include <lights_physical_fragment>`).replace(`#include <aomap_fragment>`,`#include <aomap_fragment>
 reflectedLight.indirectSpecular *= 1.0 - 0.5 * turfOn * turf.cover;`).replace(`#include <opaque_fragment>`,`#include <opaque_fragment>
 gl_FragColor.a = mix(gl_FragColor.a, 1.0, 0.7 * turfOn * turf.cover);`)},e.customProgramCacheKey=()=>`${a.call(e)} green ${n}`,e}function at({green:e,height:t}){let n=new Oe(e,t),r=new Ge(n),i=new et(n),a=new ze,o={value:1},s=new d;return s.name=`meadow`,s.add(r.group,i.group),{layer:`map`,object:s,again:e=>n.again(e),hosts:(e,t,r)=>n.hosts(e,t,r),onGreen:(e,t)=>it(e,n,t,o),laid:()=>({blades:r.laid,flowers:i.laid}),update(e){let{camera:t}=e;t.updateMatrixWorld();let c=t.position;n.update(c,e.dt),Me(e.air),ke(s,e),G.uBase.value.set(Math.round(c.x),Math.round(c.y),Math.round(c.z)),a.look(t,G.uBase.value.x,G.uBase.value.z),o.value=e.above<S[e.quality].reach?S[e.quality].reach:.01,r.update(e,a),i.update(e,a)},dispose(){n.dispose(),r.dispose(),i.dispose()}}}export{W as n,at as t};