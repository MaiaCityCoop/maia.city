import{L as e,R as t,S as n,v as r,w as i,y as a}from"./CLGeQf2h.js";import{s as o,t as s}from"./DogJcMap.js";import{Lt as c,Qn as l,er as u,gt as d}from"./BEgaXznR.js";import{n as f}from"./ChfsTlsx.js";import{c as ee}from"./CiY4sv7S.js";import{n as p}from"./DIAsGSzT.js";import{t as m}from"./CkCb2oFH.js";var h=142,g={light:`#fff4e2`,white:`#f2f6ff`,amber:`#ff9a2a`,red:`#ff2a12`,blue:`#2f7dff`,grey:`#8a94a3`,night:`#1b2430`,green:`#5fd08a`},_=Object.keys(g),v=e=>(_.indexOf(e)+.5)/_.length;function y(e){let t=e.image,n=t.getContext(`2d`),[r,i]=[t.width/2/_.length,t.height/80];_.forEach((e,t)=>{n.fillStyle=g[e],n.fillRect(t*r,h/2*i,r,i)}),e.needsUpdate=!0;for(let t of ee(e,f.side));return e}var b=[];function x(e){let[t,r]=[JSON.stringify(e??[]),JSON.stringify(n)],a=b.find(n=>n.buses===r&&(!e||n.trams===t));if(a)return a.users++,a.sheet;let o=i([...e??[]]);if(!o)return null;let s={sheet:y(o),trams:t,buses:r,first:e?.length??0,users:1},c=o.dispose.bind(o);return o.dispose=()=>{--s.users||(b.splice(b.indexOf(s),1),c())},b.push(s),s.sheet}var S=e=>b.find(t=>t.sheet===e)?.first??0,C=e.reverse,w=([e,t,n])=>{let r=1/Math.hypot(e,t,n);return[e*r,t*r,n*r]},T=(e,t)=>[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]];function E(e,t){let n=w([e[0]-t[0],e[1]-t[1],e[2]-t[2]]),r=w([0,-.05,-1]);return w([r[0]-n[0],r[1]-n[1],r[2]-n[2]])}function D(e,t,n=24){let r=E(t.at,t.eye),i=w(T([0,1,0],r)),a=T(r,i),o=(e,o)=>Array.from({length:n+1},(s,c)=>{let l=c%n/n*Math.PI*2,u=n=>Math.sign(n)*Math.abs(n)**(1/t.square)*e,[d,f]=[u(Math.cos(l))*t.half[0],u(Math.sin(l))*t.half[1]];return[0,1,2].map(e=>t.at[e]+i[e]*d+a[e]*f-r[e]*o)}),[s,c]=[.004,t.deep],l=[o(1,0),o(1.04,-s),o(1.1,0),o(1.12,c*.35)];l.push(o(.95,c*.75),o(.6,c),o(1e-4,c*1.04)),e.of(`plastic`,t.motion,t.pivot).grid(l);let u=o(1,0),d=e=>{let r=e/n*Math.PI*2;return[Math.cos(r)*t.bend,Math.sin(r)*t.bend]};e.of(`reverse`,t.motion,t.pivot);for(let r=0;r<n;r+=2)e.quad(t.at,u[r],u[r+1],u[r+2],[[0,0],d(r),d(r+1),d(r+2)])}var[O,k]=[8,48],A=5;function j(e,t,n,r){let[i,a]=[Math.sin(t.yaw),Math.cos(t.yaw)],[o,s]=[t.x-i*14,t.z+a*14],[c,l]=[-a*n,-i*n];for(let n=2.5;n<k;n*=1.12){if(e.free(o+c*n,t.y+2.6,s+l*n,.15,.5))continue;let i=5,[a,u]=[o+c*(n+2.5),s+l*(n+2.5)];for(;i<32&&!e.free(a,t.y+i,u,.15,.5);)i+=2.5;return r.set(n,i)}return r.set(k,A)}var M=new l,te=class{uniforms={uRear:{value:new u(9,9,16,16)},uRearSun:{value:new l(0,1)},uRearLand:p.uLand,uRearFill:p.uFill,uRearBounce:p.uBounce};aim=new u(9,9,16,16);looked=-1;last=-1;update(e,t,n){if(!e)return;let r=Math.floor(t*O);r!==this.looked&&(this.looked=r,(r%2||this.last<0)&&(j(n,e,1,M),this.aim.x=M.x,this.aim.z=M.y),(!(r%2)||this.last<0)&&(j(n,e,-1,M),this.aim.y=M.x,this.aim.w=M.y));let i=t-this.last;this.last=t,this.uniforms.uRear.value.lerp(this.aim,i>0&&i<.5?o(i,.35):1);let a=p.uLightDir.value;this.uniforms.uRearSun.value.set(-a.x*Math.cos(e.yaw)-a.z*Math.sin(e.yaw),a.y)}},N=`
uniform vec4 uRear;
uniform vec2 uRearSun;
uniform vec3 uRearLand, uRearFill, uRearBounce;
float rearDice(vec2 p) {
	p = fract(p * vec2(0.1031, 0.1130));
	p += dot(p, p.yx + 33.33);
	return fract((p.x + p.y) * p.x * 7.13);
}
 
vec3 rearView(vec3 from, vec3 r) {
	bool left = r.x > 0.0;
	float d = left ? uRear.x : uRear.y, tall = left ? uRear.z : uRear.w, over = left ? uRear.w : uRear.z;
	float side = d / max(abs(r.x), 1e-4);
	float down = r.y < 0.0 ? from.y / -r.y : 1e5;
	vec3 shade = uRearFill * 0.42 + uRearBounce * 0.35;
	vec3 sun = max(uRearLand - uRearFill, 0.0) / max(uRearSun.y, 0.12);
	vec3 air = uRearFill * mix(1.35, 0.8, clamp(r.y * 2.0, 0.0, 1.0));
	float far = min(side, down);
	vec3 at = from + r * far;
	vec3 seen;
	if (down < side) {
		
		float paved = smoothstep(0.55, 0.62, abs(at.x) / d);
		float worn = rearDice(floor(at.xz * 3.0)) * 0.012;
		float line = step(abs(at.x - 1.9), 0.07) * step(fract(at.z / 9.0), 0.4);
		vec3 own = mix(vec3(0.06 + worn), vec3(0.2, 0.19, 0.18) + worn, paved) + line * 0.4;
		float by = uRearSun.x > 0.0 ? uRear.x - at.x : uRear.y + at.x;
		float roof = uRearSun.x > 0.0 ? uRear.z : uRear.w;
		float lit = step(roof * abs(uRearSun.x) / max(uRearSun.y, 0.05), by);
		seen = own * (shade * 1.5 + sun * uRearSun.y * lit);
	} else if (at.y < tall) {
		
		float house = floor(at.z / 14.0) + (left ? 0.0 : 57.0);
		float tint = rearDice(vec2(house, 3.0));
		vec3 own = tint < 0.3 ? vec3(0.62, 0.55, 0.4) : tint < 0.55 ? vec3(0.6, 0.58, 0.54)
			: tint < 0.8 ? vec3(0.55, 0.44, 0.33) : vec3(0.42, 0.44, 0.45);
		own *= 0.85 + 0.3 * rearDice(vec2(house, 8.0));
		vec2 cell = vec2(at.z / 2.4, at.y / 3.5), in_ = abs(fract(cell) - 0.5);
		float fine = max(fwidth(cell.x), fwidth(cell.y));
		float window = smoothstep(0.27, 0.23, in_.x) * smoothstep(0.32, 0.28, in_.y);
		window = mix(window, 0.24, clamp(fine * 1.6 - 0.3, 0.0, 1.0));
		if (tall < ${A}.5) { own = vec3(0.05, 0.08, 0.03); window = 0.0; }
		float to = left ? -uRearSun.x : uRearSun.x;
		float edge = over - (uRear.x + uRear.y) * uRearSun.y / max(to, 1e-3);
		vec3 light = shade + sun * max(to, 0.0) * smoothstep(edge - 0.3, edge + 0.3, at.y);
		seen = mix(own, vec3(0.05), window) * light;
		float home = step(0.62, rearDice(floor(cell) + house));
		seen += window * home * vec3(1.0, 0.7, 0.38) * uNight * uLamps * 0.1;
	} else seen = air;
	return mix(seen, air, 1.0 - exp(-far / 700.0)) * 0.86;
}
`,P=`
if (stuff == ${C}) {
	vec3 see = normalize(vSeen);
	vec3 n = normalize(cross(dFdx(vBody), dFdy(vBody)));
	n = faceforward(n, see, n);
	
	vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), n));
	n = normalize(n + across * vPaper.x + cross(n, across) * vPaper.y);
	outgoingLight = rearView(vBody, reflect(see, n));
}
#include <opaque_fragment>
`;function F(e,t,n,r,i,a,o=`still`,s){let c=[v(t),.5];e.of(`display`,o,s).quad(n,r,i,a,[c,c,c,c])}var I=.2,L=[.56,.335,.24],R=`
#include <aomap_fragment>
if (lamp(128.0)) {
	
	float under = mix(0.3, 0.72, smoothstep(0.35, 1.45, vBody.y));
	reflectedLight.indirectDiffuse *= under;
	reflectedLight.indirectSpecular *= under * 0.7;
	
	vec3 day = vec3(0.0);
#if NUM_HEMI_LIGHTS > 0
	day += hemisphereLights[0].skyColor + hemisphereLights[0].groundColor;
#endif
#ifdef USE_ENVMAP
	day += getIBLIrradiance(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
#endif
	reflectedLight.indirectDiffuse += diffuseColor.rgb * RECIPROCAL_PI * day * ${I};
}
`,z=`
roughnessFactor = look.a;
if (lamp(128.0) && (stuff == ${e.plastic} || stuff == ${e.leather})) {
	bool hide = stuff == ${e.leather};
	diffuseColor.rgb = max(diffuseColor.rgb, hide ? vec3(0.062, 0.058, 0.055) : vec3(0.038, 0.039, 0.042));
	roughnessFactor = hide ? 0.58 : 0.86;
}
`,B=(e,t,n)=>{if(!e.includes(t))throw Error(`the vehicles' shader no longer has "${t}"`);return e.replace(t,n)};function V(t,n){let r=a(t),{material:i}=r;i.side=2,r.paper.value=x();let o=i.onBeforeCompile.bind(i);i.onBeforeCompile=(t,r)=>{o(t,r);let i=t.uniforms.uLooks.value[e.skin];i.set(...L,i.w);let a=t.fragmentShader;a=B(a,`(lamp(64.0) ? 1.0 : 0.25)`,`(lamp(128.0) ? 0.0 : lamp(64.0) ? 1.0 : 0.25)`),a=B(a,`citySoaked = uWet`,`citySoaked = (lamp(128.0) ? 0.0 : 1.0) * uWet`),a=B(a,`* step(1.0, vPaint.w)`,`* 0.0`),a=B(a,`roughnessFactor = look.a;`,z),Object.assign(t.uniforms,n.uniforms),a=B(a,`void main() {`,`${N}\nvoid main() {`),a=B(a,`#include <opaque_fragment>`,P),t.fragmentShader=B(a,`#include <aomap_fragment>`,R)};let s=i.customProgramCacheKey();return i.customProgramCacheKey=()=>`garage ${s}`,r}function H(t){let n=r(t,new d({depthPacking:c})),i=n.onBeforeCompile.bind(n);return n.onBeforeCompile=(t,n)=>{i(t,n),t.fragmentShader.includes(`vStuff`)||(t.fragmentShader=B(B(t.fragmentShader,`#include <common>`,`#include <common>
flat varying float vStuff;`),`#include <clipping_planes_fragment>`,`#include <clipping_planes_fragment>
			if (abs(vStuff - ${e.glass}.0) < 0.5 || abs(vStuff - ${e.pane}.0) < 0.5) discard;`))},n.customProgramCacheKey=()=>`garage shadow`,n}var U=2.1,W=240/3.6,G=e=>-2.1+2*U*Math.min(Math.abs(e)/W,1);function K(e,t,n,r=99,i=`still`,a=[0,0,0]){for(let o=0;o<=24;o++){let s=-2.1+o/24*2*U,c=o%4==0,l=n*(c?.027:.015),u=(e,n)=>t(Math.sin(s)*e+Math.cos(s)*n,Math.cos(s)*e-Math.sin(s)*n),d=o>r?`red`:`white`,f=n*(c?.8:.9);F(e,d,u(f,l),u(n,l),u(n,-l),u(f,-l),i,a)}}function q(){let e=new t;return F(e,`red`,[.0011,-.006,0],[4e-4,.032,0],[-4e-4,.032,0],[-.0011,-.006,0]),e.of(`plastic`).egg([0,0,-5e-4],[.005,.005,.0015],12,5),e}var J=[0,.31,.755],Y=[0,.31,-.755],X=[0,.86,.43];function Z(e){let n=new t,r=e?7:14;return Q(n,J,.31,.055,`front`,e),Q(n,Y,.31,.082,`wheel`,e),ne(n,r),re(n,r),ae(n,r,e),n}function Q(e,t,n,r,i,a){let o=a?14:30,s=[[-.72,n-.115],[-1,n-.07],[-.62,n-.018],[0,n],[.62,n-.018],[1,n-.07],[.72,n-.115]],c=e=>e.map(([e,n])=>Array.from({length:o+1},(i,a)=>{let s=a%o/o*Math.PI*2;return[t[0]+e*r,t[1]+Math.sin(s)*n,t[2]+Math.cos(s)*n]}));e.of(`tyre`,i,t).grid(c(s)),e.of(`rim`,i,t).grid(c([[.72,n-.115],[.6,n-.135],[-.6,n-.135],[-.72,n-.115]]));for(let r=0;r<5;r++)for(let i of[-.13,.13]){let a=r/5*Math.PI*2+i,o=(e,n)=>[t[0],t[1]+Math.sin(n)*e,t[2]+Math.cos(n)*e];e.bar(o(.045,a+i),o(n-.13,a),.013,.01,5)}e.bar([t[0]-.06,t[1],t[2]],[t[0]+.06,t[1],t[2]],.05,.05,12,!0);let l=i===`front`?[-.085,.085]:[.1];e.of(`steel`,i,t);for(let n of l)e.bar([t[0]+n-.0025,t[1],t[2]],[t[0]+n+.0025,t[1],t[2]],.15,.15,24,!0)}function ne(e,t){e.of(`steel`).egg([0,.4,.06],[.15,.17,.24],t,8,2);for(let n of[-1,1])e.of(`grey`).bar([n*.12,.42,.1],[n*.3,.44,.1],.085,.09,t,!0),e.of(`steel`).egg([n*.335,.445,.1],[.055,.075,.09],t,6,1.6),e.of(`chrome`).bar([n*.3,.38,.16],[n*.2,.24,.2],.021,.021,8).bar([n*.2,.24,.2],[n*.13,.2,-.3],.021,.021,8),e.of(`plastic`).bar([n*.2,.3,-.16],[n*.3,.3,-.16],.014,.014,6,!0);e.of(`chrome`).bar([-.13,.2,-.3],[-.19,.36,-.86],.03,.055,14,!0),e.of(`steel`).bar([.06,.34,-.1],[.1,.31,-.755],.04,.034,8,!0).bar([.08,.66,.36],[.1,.5,-.2],.018,.018,6).bar([-.08,.66,.36],[-.1,.5,-.2],.018,.018,6).bar([.09,.62,-.1],[.08,.76,-.66],.015,.013,6).bar([-.09,.62,-.1],[-.08,.76,-.66],.015,.013,6)}function re(e,t){e.of(`paint`).egg([0,.86,.12],[.165,.135,.29],t+2,10,1.45),e.of(`chrome`).bar([0,.985,.16],[0,1,.16],.036,.034,14,!0),e.of(`leather`).egg([0,.81,-.28],[.145,.055,.24],t,6,1.8).egg([0,.85,-.58],[.12,.05,.19],t,6,1.8),e.of(`paint`).egg([0,.8,-.78],[.09,.045,.13],t,5,1.7),e.of(`taillight`).box([-.055,.795,-.925],[.055,.825,-.905]),e.of(`plastic`).bar([0,.78,-.84],[0,.55,-1],.03,.022,6).bar([-.12,.7,-.92],[.12,.7,-.92],.008,.008,5),e.of(`left`).egg([.13,.7,-.92],[.025,.018,.02],8,5),e.of(`right`).egg([-.13,.7,-.92],[.025,.018,.02],8,5),e.of(`plate`).quad([-.1,.46,-1.01],[-.1,.62,-1],[.1,.62,-1],[.1,.46,-1.01],[[1,0],[1,1],[0,1],[0,0]])}var $={left:.062,up:1.0345,ahead:.4655},ie={eye:s.motorcycle.eye,half:[.062,.043],square:1.8,deep:.03,bend:.06,motion:`fork`,pivot:X};function ae(e,t,n){let r=t=>e.of(t,`fork`,X);for(let e of[-.1,.1])r(`steel`).bar([e,.31,.755],[e,.62,.59],.028,.028,t),r(`chrome`).bar([e,.6,.6],[e,.97,.42],.021,.021,t);r(`plastic`).bar([-.12,.94,.43],[.12,.94,.43],.022,.022,8,!0).egg([0,.63,.74],[.06,.02,.17],t,5,1.6),r(`plastic`).egg([0,.86,.58],[.1,.1,.085],t+2,8),r(`headlight`).egg([0,.86,.62],[.085,.085,.055],t+2,8);for(let i of[-.062,.062])r(`plastic`).bar([i,1,.5],[i,1.03,.47],.055,.052,t+2,!0),r(`glass`).bar([i,1.03,.47],[i,1.032,.468],.046,.046,t+2,!0),n||K(e,(e,t)=>[i-e,$.up+.002+t*Math.SQRT1_2,$.ahead-.002+t*Math.SQRT1_2],.036,i>0?99:19,`fork`,X);for(let i of[-1,1])r(`chrome`).bar([0,.99,.4],[i*.16,1.02,.4],.0115,.0115,8).bar([i*.16,1.02,.4],[i*.27,1.07,.35],.0115,.0115,8),r(`plastic`).bar([i*.27,1.07,.35],[i*.41,1.065,.29],.0165,.0175,10,!0),r(`steel`).bar([i*.27,1.065,.38],[i*.41,1.06,.35],.006,.005,5,!0),r(`chrome`).bar([i*.25,1.07,.36],[i*.32,1.24,.35],.006,.006,6),D(e,{...ie,at:[i*.34,1.27,.34]},t*2),n||r(i>0?`left`:`right`).egg([i*.19,.84,.52],[.026,.018,.022],8,5)}function oe(e){let n=new t;for(let t of[-1,1]){let r=[t*.2,1.4,-.16],i=[t*.38,1.17,.06];e||n.of(`shirt`).bar(r,i,.062,.05,18,!0);let a={at:[t*.34,1.0675,.32],out:[0,.94,-.34]};m(n,{...a,along:[-t*.92,.01,.39],away:[0,.34,.94]},i,`leather`,.004);let o=[t*.24,.8,.14];n.of(`trousers`).bar([t*.1,.88,-.28],o,.09,.068,16,!0).bar(o,[t*.24,.4,-.14],.066,.046,16,!0),n.of(`leather`).egg([t*.25,.33,-.1],[.045,.05,.13],9,6,1.5)}return e||(n.of(`shirt`).egg([0,1.17,-.24],[.2,.32,.14],32,20,1.4),n.of(`leather`).egg([0,1.62,-.1],[.125,.145,.15],44,30,1.1),n.of(`steel`).bar([-.06,1.505,-.15],[.06,1.505,-.15],.012,.012,10,!0),n.of(`glass`).egg([0,1.62,-.03],[.1,.055,.095],28,14,1.3),n.of(`shirt`).bar([0,1.4,-.17],[0,1.52,-.12],.075,.062,18,!0)),n}export{G as a,H as c,te as d,D as f,x as h,oe as i,V as l,S as m,X as n,q as o,h as p,Z as r,K as s,$ as t,F as u};