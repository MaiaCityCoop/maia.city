import{n as e}from"./BLXQ4ufn.js";import{B as t,Et as n,On as r,Rt as i,Wn as a,at as o,ir as s,kn as c,ot as l}from"./BEgaXznR.js";import{$t as u,A as d,At as f,Bt as p,Ct as m,D as ee,Dt as h,E as te,Et as ne,Ft as re,G as ie,Gt as g,Ht as _,It as ae,J as v,Jt as oe,K as y,Kt as b,Lt as se,Mt as ce,N as le,O as ue,Ot as de,Qt as x,R as fe,St as pe,Tt as S,Ut as me,Vt as he,Wt as ge,Xt as _e,Yt as ve,Zt as ye,_t as be,a as xe,at as Se,bt as Ce,ct as we,dt as Te,ft as Ee,g as C,gt as De,ht as Oe,i as ke,it as Ae,j as je,jt as Me,kt as Ne,lt as Pe,m as Fe,mt as w,n as Ie,nt as T,ot as Le,pt as Re,qt as ze,r as Be,rt as Ve,st as He,t as Ue,tn as We,tt as Ge,ut as Ke,v as qe,vt as E,wt as Je,xt as Ye,y as Xe,yt as D,z as Ze}from"./B3h2X_Nj.js";import{a as Qe,n as O,o as $e,t as k}from"./B07A6rjk.js";import{c as et,i as tt,n as nt,o as rt,t as it}from"./BeB-wuoI.js";import{n as at}from"./ChfsTlsx.js";import{t as ot}from"./CiY4sv7S.js";import{n as st}from"./CUx_NUg_.js";import{t as ct}from"./au5WWz26.js";import{a as lt,c as ut,d as dt,f as ft,i as pt,l as mt,m as ht,n as gt,o as _t,p as vt,r as yt,s as bt,t as xt,u as St}from"./CZRdNNRF.js";var Ct=.6,wt=_.thighL[1]-_.shinL[1],Tt=_.shinL[1]-_.footL[1],Et=_.footL[1],Dt=.063,Ot=-.147,kt=.3,At=-.85,jt=(e,t,n)=>{let r=Math.min(Math.max((n-e)/(t-e),0),1);return r*r*(3-2*r)},Mt=e=>e-Math.floor(e);function Nt(e,t){let n=kt*(1-jt(0,.09,e))+At*jt(.34,.63,e),r=-t*Ct*.42+t*e,i=n>0?Dt:Ot,[a,o]=[Math.cos(n),Math.sin(n)];return{y:Et*a+i*o,z:r+i+Et*o-i*a,pitch:n}}function Pt(e,t){let n=Mt(e);if(n<=Ct)return Nt(n,t);let r=(n-Ct)/.4,[i,a]=[Nt(Ct,t),Nt(0,t)],o=t*.4,[s,c]=[r*r,r*r*r],l=(2*c-3*s+1)*i.z+(c-2*s+r)*o+(3*s-2*c)*a.z+(c-s)*o;return{y:k(i.y,a.y,jt(0,1,r))+.035*Math.sin(Math.PI*Math.min(r*1.15,1)),z:l,pitch:k(i.pitch,a.pitch,jt(0,.85,r))}}function Ft(e,t){let n=Math.min(Math.hypot(e,t),(wt+Tt)*.9995),r=Math.atan2(t,e),i=(wt**2+n**2-Tt**2)/(2*wt*n),a=(wt**2+Tt**2-n**2)/(2*wt*Tt);return{thigh:r+Math.acos(Math.min(i,1)),knee:Math.acos(Math.max(a,-1))-Math.PI}}function It(e,t){let n=e*Math.PI*2,[r,i]=[Math.cos(n),Math.sin(n)],a=t/1.4,[o,s]=[.0225+.0444*(t-1.24),.0185+.0415*(t-1.24)],c={shift:[-.017*i,-o-s*Math.cos((e-.01)*Math.PI*4),0],hips:[-.03,-.085*a*r,-.045*i],chest:[-.03*a,.17*a*r,.055*i],head:[.035,-.08*r,0],upperL:[-.36*a*r-.04,0,-.05],upperR:[.36*a*r-.04,0,.05],foreL:[.3-.17*a*r,0,.055],foreR:[.3+.17*a*r,0,-.055],handL:[.05,0,0],handR:[.05,0,0]},l=ge(c),u=n=>{let o=Pt(n===`L`?e:e+.5,t),s=me(l[p.hips],_[`thigh${n}`]),{thigh:u,knee:d}=Ft(s.y-o.y,s.z-o.z),f=n===`L`?.035:-.035;c[`thigh${n}`]=[u+.03,.085*a*r,f+.045*i],c[`shin${n}`]=[d,0,0],c[`foot${n}`]=[o.pitch-u-d,n===`L`?.1:-.1,0]};return u(`L`),u(`R`),c}var Lt=[1.24,1.42,1.6],Rt=e=>e<1.24?0:e<1.5?1:2,A=(e,t,n=0)=>Math.sin((e*t+n)*Math.PI*2),zt=(e,t=0)=>{let n=A(e,1,t);return Math.sign(n)*Math.min(Math.abs(n)*2.2,1)};function Bt(e){let t=A(e,1),n={shift:[-.04+.006*t,-.012,-.022+.004*A(e,2)],hips:[.05,.05,-.06-.008*t],chest:[.035+.008*A(e,3),-.03,.085+.01*t],head:[-.13+.03*A(e,2,.2),.16*A(e,1,.6),-.02],upperL:[0,0,-.03],foreL:[.2,0,.045],handL:[.06,.12,0],upperR:[-.06,0,.045],foreR:[.32,0,-.05],handR:[.1,-.2,0]};return lt(n,{x:.012,z:.012,out:.2},{x:.03,z:-.045,out:-.36})}function Vt(e){let t=A(e,1,.15),n={shift:[.03+.006*t,-.022,.034+.006*A(e,2)],hips:[.01,.16,.045+.006*t],chest:[-.02+.008*A(e,3),-.13+.02*t,-.065],head:[-.03+.02*A(e,2),.2*zt(e,.3),.02],upperL:[.1,0,-.045],foreL:[.26,0,.05],handL:[.04,.2,0],upperR:[-.04,0,.035],foreR:[.15,0,-.03],handR:[.05,-.05,0]};return lt(n,{x:.005,z:-.13,out:.1},{x:.012,z:.075,out:-.4})}function Ht(e){let t=A(e,1),n=.5+.5*zt(e,.1),r={shift:[.045+.006*t,-.012,.006],hips:[.01,.07+.05*n,.065],chest:[.012+.008*A(e,3),.05+.2*n,-.09-.01*t],head:[-.03+.02*A(e,2,.4),.1+.42*n,.03],upperL:[-.05,0,-.04],foreL:[.34,0,.06],handL:[.12,.1,0],upperR:[.07,0,.04],foreR:[.17,0,-.045],handR:[.03,-.25,0]};return lt(r,{x:-.02,z:-.03,out:.42},{x:.012,z:.015,out:-.1})}function Ut(e){let t=([e,t,n])=>[e,-t,-n],n={};for(let[r,i]of Object.entries(e)){if(r===`shift`||r===`hold`)continue;let e=r.replace(/[LR]$/,e=>e===`L`?`R`:`L`);n[e]=t(i)}let[r,i,a]=e.shift??[0,0,0];return{...n,shift:[-r,i,a]}}var Wt=(e,t,n,r)=>[{name:e,poses:t,round:n,at:r},{name:`${e}2`,poses:t,round:n*1.13,at:e=>Ut(r(e))}],Gt=[...Wt(`slouch`,20,11,Bt),...Wt(`halted`,20,13.5,Vt),...Wt(`turned`,20,16,Ht)];function Kt(e){let t=e*Math.PI*2,n=e=>{let n=t+e;return[.42*Math.cos(n),Math.max(-Math.sin(n),0)*.8]},[r,i,a,o]=[n(0),n(Math.PI),n(Math.PI/2),n(Math.PI*1.5)];return{shift:[0,.008*Math.cos(t*2),0],head:[.06*Math.cos(t*2),.05*Math.sin(t),0],thighL:[r[0]+r[1]*.5,0,0],shinL:[-r[1],0,0],thighR:[i[0]+i[1]*.5,0,0],shinR:[-i[1],0,0],upperL:[a[0],0,0],foreL:[-a[1],0,0],upperR:[o[0],0,0],foreR:[-o[1],0,0],handL:[0,.35*Math.sin(t*2),0]}}function qt(e){let t=e*Math.PI*2;return{head:[-.12+.12*Math.sin(t),.4*Math.sin(t),.05*Math.sin(t*2)],handL:[0,.4*Math.sin(t*6),0]}}var Jt=[...Lt.map((e,t)=>({name:`walk${t}`,poses:20,round:e,at:t=>It(t,e)})),...yt,{name:`dogWalk`,poses:12,round:.8,at:Kt},{name:`dogStand`,poses:16,round:4,at:qt},...pt,...Gt],Yt=[],Xt=0;for(let{name:e,poses:t,round:n}of Jt)Yt.push({name:e,row:Xt,poses:t,round:n}),Xt+=t;var Zt=xt.map(({name:e,poses:t,round:n})=>{let r={name:e,row:Xt,poses:t,round:n};return Xt+=t,r}),Qt=Xt,j=e=>Yt.findIndex(t=>t.name===e),$t=(e,t)=>j(e===`stand`?[`stand`,`lounge`,`wait`][Math.floor(Math.abs(t)*7.31%1*3)]:e),en=[`stand`,`lounge`,`wait`,...Gt.map(e=>e.name)].map(j),tn=(e,t)=>e===`stand`?en[Math.floor(Math.abs(t)*.7548%1*en.length)]:$t(e,t),M=e=>Zt.findIndex(t=>t.name===e),nn=he.length*3,rn,an=()=>(rn??=st(on())).slice();function*on(){let e=new Float32Array(nn*Qt*4),t=(t,n,r)=>{let i=ge(n),a=i[p.chest].clone().invert();i.forEach((n,i)=>{let o=(r?a.clone().multiply(n):n).elements;for(let n=0;n<3;n++)for(let r=0;r<4;r++)e[(t*nn+i*3+n)*4+r]=o[r*4+n]})};for(let[e,n]of Jt.entries()){for(let r=0;r<n.poses;r++)t(Yt[e].row+r,n.at(r/n.poses),!1);yield}for(let[e,n]of xt.entries()){for(let r=0;r<n.poses;r++)t(Zt[e].row+r,n.at(r/n.poses),!0);yield}return e}var N=e=>e.toFixed(5),{from:sn,nape:cn,jaw:ln,middle:un,out:dn,ahead:fn}=f,pn=e=>`(code / ${e}) % 2 == 1`,mn=`
float bellOf(float v, float wide) { v /= wide; return exp(-v * v); }
 
float ownOf(float seed, float salt) {
	float a = fract(sin(seed * 91.7 + salt * 12.9898) * 43758.5453);
	float b = fract(sin(seed * 47.3 + salt * 78.233) * 24634.6345);
	return a + b - 1.0;
}
struct Own { vec4 wide, nose, form, off; };
Own ownHead(float seed) {
	return Own(vec4(ownOf(seed, 1.0), ownOf(seed, 2.0), ownOf(seed, 3.0), ownOf(seed, 4.0)),
		vec4(ownOf(seed, 5.0), ownOf(seed, 6.0), ownOf(seed, 7.0), ownOf(seed, 8.0)),
		vec4(ownOf(seed, 9.0), ownOf(seed, 10.0), ownOf(seed, 11.0), ownOf(seed, 12.0)),
		vec4(ownOf(seed, 13.0), ownOf(seed, 14.0), ownOf(seed, 15.0), ownOf(seed, 16.0)));
}
 
vec3 pulled(Own o, vec3 r) {
	float ahead = smoothstep(0.03, -0.05, r.z);
	vec3 p = r;
	
	float jaw = bellOf(r.y - 1.572, 0.03), cheek = bellOf(r.y - 1.633, 0.026), brow = smoothstep(1.65, 1.71, r.y);
	p.x *= 1.0 + 0.085 * o.wide.x * jaw + 0.05 * o.wide.y * cheek + 0.035 * o.wide.z * brow;
	
	float chin = smoothstep(${N(v+.002)}, 1.558, r.y) * smoothstep(1.5, 1.545, r.y);
	p.y -= 0.0055 * o.wide.w * chin * ahead;
	p.y += 0.007 * o.form.w * smoothstep(1.69, 1.76, r.y);
	p.z += 0.007 * o.form.x * smoothstep(0.03, 0.1, r.z) * smoothstep(1.52, 1.62, r.y);
	float side = abs(r.x);
	float bridge = bellOf(r.x, 0.0115) * ahead * step(r.z, -0.05);
	float tip = bellOf(r.y - 1.6235, 0.009) * bellOf(r.x, 0.017) * step(r.z, -0.075);
	p.z -= bridge * (0.0032 * o.nose.x * bellOf(r.y - 1.647, 0.012) + 0.0045 * o.nose.y * bellOf(r.y - 1.6245, 0.012));
	p.y += tip * 0.0032 * o.nose.z;
	p.x += r.x * tip * 0.24 * o.nose.w;
	
	p.z -= ahead * bellOf(r.x, 0.028) * (0.0042 * o.form.y * bellOf(r.y - 1.559, 0.014)
		+ 0.002 * o.off.w * bellOf(r.y - ${N(v)}, 0.01));
	p.z -= ahead * 0.0028 * o.form.z * bellOf(r.y - 1.6755, 0.01) * smoothstep(0.06, 0.035, side);
	
	p.x += sign(r.x) * 0.0016 * o.off.x * bellOf(side - ${N(y[0])}, 0.02) * bellOf(r.y - ${N(y[1])}, 0.02) * ahead;
	
	p.x += ahead * o.off.y * 0.0018 * smoothstep(1.665, 1.6, r.y) * smoothstep(1.5, 1.55, r.y);
	p.y += ahead * o.off.z * 0.0009 * clamp(r.x / 0.03, -1.0, 1.0) * bellOf(r.y - 1.64, 0.045);
	return p;
}
 
float sunkOf(float seed) { return 0.35 + 0.65 * fract(seed * 5.31); }
 
float jawAt(vec3 r) {
	return smoothstep(${N(dn[0])}, ${N(dn[1])}, length(vec2(r.x, r.z - ${N(un)}))) * smoothstep(${N(fn[0])}, ${N(fn[1])}, r.z);
}
 
float throatAt(vec3 r) {
	return (1.0 - jawAt(r)) * smoothstep(${N(fn[0])}, ${N(fn[1])}, r.z) * smoothstep(1.56, 1.52, r.y);
}
 
void carriedHead(float girth, float seed, inout vec3 r) {
	float heavy = clamp((girth - 1.0) * 5.0, -0.8, 1.0);
	
	float low = smoothstep(1.655, 1.575, r.y) * smoothstep(1.485, 1.55, r.y);
	r.x *= 1.0 + (heavy > 0.0 ? 0.1 : 0.06) * heavy * low;
	r.z += 0.006 * heavy * low * smoothstep(0.0, 0.06, r.z);
	
	
	r.z -= 0.007 * max(heavy, 0.0) * throatAt(r) * smoothstep(1.485, 1.515, r.y);
	
	float sunk = sunkOf(seed) * smoothstep(${N(sn)}, mix(${N(cn+.025)}, ${N(ln)}, jawAt(r)), r.y);
	r.y -= 0.015 * sunk;
	r.z -= 0.02 * sunk;
}
 
float blinkOf(float seed, float time) {
	float t = time / (2.6 + 2.8 * fract(seed * 17.3)) + seed * 91.0;
	float beat = fract(t + 0.25 * sin(floor(t) * 7.7));
	return smoothstep(0.0, 0.018, beat) * smoothstep(0.055, 0.025, beat);
}
 
float speechOf(float seed, float time) {
	float turn = smoothstep(0.1, 0.35, sin(time * 0.55 + seed * 40.0) + 0.35 * sin(time * 1.31 + seed * 9.0));
	float word = 0.55 + 0.45 * sin(time * 3.7 + seed * 23.0);
	return turn * word * (0.5 + 0.5 * sin(time * 17.0 + 2.0 * sin(time * 5.0 + seed * 70.0)));
}
void shutLid(float shut, inout vec3 r) {
	float side = sign(r.x);
	vec3 c = vec3(${N(y[0])} * side, ${N(y[1])}, ${N(y[2])});
	vec3 d = r - c;
	float far = length(d), t = (abs(r.x) - 0.0168) / 0.0294;
	
	shut *= smoothstep(-0.06, 0.06, t) * smoothstep(1.06, 0.94, t);
	if (shut <= 0.0 || far > 0.03) return;
	t = clamp(t, 0.0, 1.0);
	float low = -0.0017 + 0.0024 * t - 0.0044 * pow(sin(3.14159 * pow(t, 1.22)), 0.82);
	d.y = mix(d.y, low + max(far - ${N(ie+.0016)}, 0.0) * 0.5, shut);
	d.z = -sqrt(max(far * far - d.y * d.y - d.x * d.x, 1e-6));
	r = c + d;
}
void openJaw(float open, inout vec3 r) {
	float near = smoothstep(${N(v-.018)}, ${N(v-.002)}, r.y);
	float w = mix(1.0, smoothstep(0.027, 0.006, abs(r.x)), near) * smoothstep(0.0, -0.045, r.z)
		* smoothstep(1.53, 1.55, r.y);
	r.y -= open * w * 0.0105;
	r.z += open * w * 0.0035;
}
 
void turnLid(float by, inout vec3 r) {
	vec3 c = vec3(sign(r.x) * ${N(y[0])}, ${N(y[1])}, ${N(y[2])});
	float co = cos(by), si = sin(by);
	r.yz = c.yz + mat2(co, -si, si, co) * (r.yz - c.yz);
}
 
const vec2 SPEAKS = vec2(-0.0098, 0.0034);
 
float spoken(float told, float y, float z) {
	if (y > 1.632 || told > ${N(fe+.01)}) return 0.0;
	return told / ${N(fe)} * smoothstep(-0.005, -0.02, z) * max(smoothstep(1.606, 1.596, y), smoothstep(-0.03, -0.045, z));
}
 
float onJaw(vec3 r) {
	float front = smoothstep(-0.06, -0.1, r.z);
	float down = 1.0 - smoothstep(mix(1.54, 1.566, front), mix(1.615, 1.586, front), r.y);
	return down * (1.0 - smoothstep(-0.085, 0.0, r.z)) * smoothstep(1.5, 1.54, r.y - 0.7 * (r.z + 0.08));
}
 
void movedFace(float seed, int code, float shut, float open, inout vec3 r) {
	if (${pn(b.lid)}) turnLid(cornerTold.x * shut, r);
	if (r.y > 1.632 || cornerTold.y > ${N(fe+.01)}) return;
	float jaw = open * spoken(cornerTold.y, r.y, r.z);
	float side = abs(r.x);
	float corner = bellOf(side - 0.027, 0.012) * bellOf(r.y - 1.582, 0.012) * smoothstep(-0.05, -0.066, r.z);
	float glad = (0.35 + 0.65 * ownOf(seed, 17.0)) * (1.0 - 0.5 * open);
	r += corner * glad * vec3(sign(r.x) * 0.0012, 0.0019, 0.0008);
	r.yz += jaw * SPEAKS;
}
 
void ownFace(float seed, float mark, float shut, float open, inout vec3 r, inout vec3 way) {
	int code = int(fract(mark) * ${ye}.0 + 0.5);
	Own o = ownHead(seed);
	bool measured = ${pn(b.measured)};
	
	if (mark >= 13.0 && !measured) r.z += 0.0055 * smoothstep(0.0, 0.35, shut);
	if (mark < 1.0 && measured) movedFace(seed, code, shut, open, r);
	else if (mark < 1.0) {
		if (shut > 0.0 && r.y > 1.6 && r.z < -0.03 && ${pn(b.lid)}) shutLid(shut, r);
		if (open > 0.0 && ${pn(b.jaw)}) openJaw(open, r);
	}
	
	else if (mark < 2.0 && code < ${Se}) r += way * 0.003 * o.nose.x * smoothstep(1.55, 1.68, r.y);
	
	else if (mark < 2.0) r.yz += open * onJaw(r) * SPEAKS;
	vec3 at = pulled(o, r);
	
	vec3 a = normalize(abs(way.y) < 0.9 ? cross(vec3(0.0, 1.0, 0.0), way) : cross(vec3(1.0, 0.0, 0.0), way));
	vec3 b = cross(way, a);
	const float e = 0.002;
	vec3 turned = cross(pulled(o, r + a * e) - at, pulled(o, r + b * e) - at);
	way = normalize(turned);
	r = at;
}
`,hn={shoulders:0,belly:0,stoop:0},gn=32768,_n={belly:.0125,hips:.0085,clear:.007,shoulders:.024},vn=.045,yn=1.5;function bn(e,{shoulders:t,belly:n,stoop:r,hips:i=0,clear:a=0},o=C()){let s=Math.round(Math.min(Math.max(t,-3),4))+3,c=e=>Math.round(Math.min(Math.max(e,0),7)),l=s+c(n)*8+c(r)*64;return o?e+2*(l+c(i+3)*512+c(a)*4096+gn):e+2*l}var xn=bn(1,hn,!1),[,Sn]=_.head,Cn=_.upperR[0],wn=_.footR[0],Tn=`
struct Build { float girth, shoulders, belly, stoop, hips, clear, weight; bool measured; };
Build buildOf(float number) {
	int whole = int(number / 2.0);
	float girth = number - 2.0 * float(whole);
	bool real = whole >= ${gn};
	return Build(girth, float(whole % 8 - 3) * ${_n.shoulders}, float((whole / 8) % 8) * ${_n.belly},
		float((whole / 64) % 8) * 0.016, real ? float((whole / 512) % 8 - 3) * ${_n.hips} : 0.0,
		float((whole / 4096) % 8) * ${_n.clear}, (girth - 1.0) / ${vn}, real);
}
 
void fitMeasured(Build b, inout vec3 r, inout vec3 n) {
	vec2 off = r.xz - vec2(0.0, 0.008);
	float far = max(length(off), 1e-4);
	vec2 out_ = off / far;
	float side = out_.x * out_.x, ahead = max(-out_.y, 0.0), behind = max(out_.y, 0.0);
	float low = smoothstep(1.4, 1.1, r.y), free = smoothstep(0.0, 0.07, far) * smoothstep(1.55, 1.46, r.y);
	float grows = b.weight * (side * mix(0.002, 0.0135, low) + ahead * ahead * mix(0.007, 0.011, low)
		+ behind * behind * mix(0.0025, 0.0075, low));
	
	float high = (r.y - 1.045) / (r.y > 1.045 ? 0.12 : 0.17);
	float bell = b.belly * exp(-high * high) * ahead * sqrt(ahead);
	float hips = b.hips * side * smoothstep(1.2, 0.96, r.y);
	r.xz += out_ * (grows + bell + hips) * free;
	r.x *= 1.0 + b.shoulders * smoothstep(1.16, 1.4, r.y) * smoothstep(1.52, 1.44, r.y);
	n = normalize(vec3(n.x, n.y + length(n.xz) * 2.0 * high / (r.y > 1.045 ? 0.12 : 0.17) * bell * free, n.z));
}
 
void fitTrunk(Build b, inout vec3 r, inout vec3 n) {
	if (b.measured) {
		fitMeasured(b, r, n);
		return;
	}
	
	float g = mix(b.girth, mix(1.0, b.girth, 0.4), smoothstep(1.43, 1.5, r.y));
	
	g = mix(g, 1.0, smoothstep(1.51, 1.57, r.y));
	float wide = b.shoulders * smoothstep(1.16, 1.4, r.y) * (1.0 - smoothstep(1.44, 1.5, r.y));
	float high = (r.y - 1.07) / 0.14;
	float round_ = b.belly * exp(-high * high);
	r.x *= g * (1.0 + wide + round_ * 0.45);
	r.z *= g;
	float side = r.x / 0.13;
	float d = round_ * exp(-side * side) * smoothstep(0.02, -0.06, r.z);
	n = normalize(vec3(n.x - n.z * d * 2.0 * side / 0.13, n.y - n.z * d * 2.0 * high / 0.14, n.z));
	r.z -= d;
}
void fitArm(Build b, inout vec3 r) {
	float side = sign(r.x);
	float thick = mix(1.0, b.girth, 0.8), base = ${Cn} * b.girth * (1.0 + b.shoulders);
	if (b.measured) {
		
		float up = smoothstep(1.2, 1.41, r.y);
		thick += b.weight * (0.05 * smoothstep(1.13, 1.24, r.y) * smoothstep(1.42, 1.31, r.y) - 0.026 * up);
		base = mix(base, ${Cn} * (1.0 + b.shoulders) + 0.002 * b.weight, up);
	}
	r.x = side * (base + (abs(r.x) - ${Cn}) * thick);
	r.z *= thick;
}
 
void fitLeg(Build b, inout vec3 r) {
	if (!b.measured) {
		r.xz *= b.girth;
		return;
	}
	float side = sign(r.x);
	
	vec3 trunk = r, way = vec3(0.0, 1.0, 0.0);
	fitMeasured(b, trunk, way);
	vec2 off = vec2(abs(r.x) - ${wn}, r.z - 0.004);
	float far = max(length(off), 1e-4);
	float grows = b.weight * mix(0.0008, 0.0095, smoothstep(0.1, 0.8, r.y)) * smoothstep(0.0, 0.04, far);
	
	off += off / far * grows * (off.x < 0.0 ? 1.0 - 0.6 * smoothstep(0.5, 0.75, r.y) * -off.x / far : 1.0);
	vec3 leg = vec3(side * (${wn} + off.x + b.hips * smoothstep(0.5, 0.86, r.y)), r.y, 0.004 + off.y);
	r = mix(leg, trunk, smoothstep(0.68, 0.84, r.y));
}
 
void hangClear(Build b, float hangs, inout vec3 r) {
	r.x += sign(r.x) * b.clear * hangs * smoothstep(1.42, 1.0, r.y);
}
 
void lean(Build b, int holds, inout vec3 place, inout vec3 n) {
	float t = clamp((place.y - 0.98) / 0.75, 0.0, 1.2);
	place.z -= b.stoop * t * t;
	if (holds / 16 == ${M(`carry`)+1}) place.x += 0.028 * t;
	n = normalize(vec3(n.x, n.y + n.z * 2.0 * b.stoop * t / 0.75, n.z));
}
 
vec2 gaze(float seed, float beat, int holds, bool umbrella) {
	if (!umbrella && holds % 16 == ${M(`phone`)+1}) return vec2(-0.06, -0.42);
	float t = beat * 0.11 + seed * 41.0;
	float s = 0.5 * sin(t) + 0.5 * sin(t * 2.3 + 1.0);
	return vec2(sign(s) * 0.62 * smoothstep(0.3, 0.85, abs(s)), 0.07 * sin(t * 1.7) - 0.03);
}
vec3 turnHead(vec3 v, vec2 to) {
	float c = cos(to.y), s = sin(to.y);
	v = vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
	c = cos(to.x);
	s = sin(to.x);
	return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z);
}
const vec3 NECK = vec3(0.0, ${Sn}, 0.012);
${mn}`,En=1024,Dn=(e,t)=>`
const vec3 ${e}[${t.length}] = vec3[${t.length}](${t.map(e=>`vec3(${e.row}.0, ${e.poses}.0, ${e.round.toFixed(4)})`).join(`, `)});`,On=`
uniform highp sampler2D uPeople;
uniform highp sampler2D uWays;
uniform float uRain;
uniform float uCrowd[${ct.length}];
${Dn(`CLIPS`,Yt)}
${Dn(`HOLDS`,Zt)}
struct Person {
	vec3 at;
	float heading;
	 
	float phase;
	int clip;
	int holds;
	float scale;
	 
	float still;
	bool here;
	bool umbrella;
	vec4 looks;
};
vec4 row(int person, int n) {
	return texelFetch(uPeople, ivec2((person % 256) * 6 + n, person / 256), 0);
}
vec4 way(int i) { return texelFetch(uWays, ivec2(i % ${En}, i / ${En}), 0); }
Person personAt(int id, float time) {
	vec4 a = row(id, 0), b = row(id, 1), c = row(id, 2);
	Person p;
	p.looks = row(id, 5);
	p.clip = int(b.z);
	p.still = fract(b.z);
	p.holds = int(b.w);
	p.scale = c.x;
	p.here = c.y < uCrowd[int(c.z)];
	p.umbrella = uRain > c.w;
	vec3 clip = CLIPS[p.clip];
	if (b.x <= 0.0) {
		p.at = a.xyz;
		p.heading = a.w;
		p.phase = time / clip.z + p.looks.x;
		return p;
	}
	float gone = a.w + b.x * time;
	float s = mod(gone, a.y * a.z) / a.z;
	float whole = min(floor(s), a.y - 1.0);
	vec4 from = way(int(a.x + whole));
	vec4 to = way(int(a.x + mod(whole + 1.0, a.y)));
	float f = s - whole;
	float turn = mod(to.w - from.w + 9.42477796, 6.28318531) - 3.14159265;
	p.heading = from.w + turn * f;
	p.at = mix(from.xyz, to.xyz, f) + vec3(cos(p.heading), 0.0, sin(p.heading)) * b.y;
	p.phase = gone / (clip.z * c.x) + p.looks.x;
	return p;
}
`,kn=`
uniform highp sampler2D uPoses;
mat4 rowBone(int r, int bone) {
	int x = bone * 3;
	return transpose(mat4(texelFetch(uPoses, ivec2(x, r), 0), texelFetch(uPoses, ivec2(x + 1, r), 0),
		texelFetch(uPoses, ivec2(x + 2, r), 0), vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 moving(vec3 clip, float phase, int bone) {
	float at = fract(phase) * clip.y;
	float k = floor(at);
	mat4 a = rowBone(int(clip.x + k), bone);
	mat4 b = rowBone(int(clip.x + mod(k + 1.0, clip.y)), bone);
	return a + (b - a) * (at - k);
}
 
mat4 goes(Person p, int bone) {
	mat4 m = moving(CLIPS[p.clip], p.phase, bone);
	if (p.still <= 0.0) return m;
	vec3 rest = CLIPS[p.clip == ${j(`dogWalk`)} ? ${j(`dogStand`)} : ${j(`stand`)}];
	return m + (moving(rest, uTime / rest.z + p.looks.x, bone) - m) * p.still;
}
mat4 boneOf(Person p, int bone) {
	vec3 clip = CLIPS[p.clip];
	
	int own = 0;
	if (bone >= 3 && bone <= 5) own = p.holds / 16;
	else if (bone >= 6 && bone <= 8) own = p.umbrella ? 1 : p.holds % 16;
	else if (bone == 16) own = 1;
	if (own == 0) {
		mat4 m = goes(p, bone);
		if (p.clip > 2 || bone < 3 || bone > 8) return m;
		
		
		float calm = 1.05 * fract(p.looks.x * 57.0) - 0.25 + (bone < 6 ? 0.18 : -0.18) * (fract(p.looks.x * 23.0) - 0.5);
		return m + (goes(p, 1) * moving(HOLDS[${M(`calm`)}], p.phase, bone) - m) * calm;
	}
	vec3 arms = HOLDS[own - 1];
	
	float beat = own == ${M(`calm`)+1} ? p.phase : p.phase * clip.z / arms.z;
	return goes(p, 1) * moving(arms, beat, bone);
}
 
float lidsOf(Person p) { return blinkOf(p.looks.x, uTime); }
float mouthOf(Person p) {
	bool speaks = p.clip == ${j(`talk`)} || p.clip == ${j(`dine`)};
	speaks = speaks || (p.clip < 3 && fract(p.looks.x * 57.3) < 0.14);
	return speaks ? speechOf(p.looks.x, uTime) : 0.0;
}
 
void sitOn(Person p, float share, inout vec3 rest, inout mat4 m) {
	float sits = smoothstep(0.75, 0.25, m[1].y);
	rest.z *= 1.0 - 0.38 * sits * smoothstep(0.785, 0.66, rest.y);
	float falls = max(sits * smoothstep(0.55, 0.42, rest.y),
		0.85 * smoothstep(0.52, 0.34, rest.y) * smoothstep(-0.02, 0.07, rest.z));
	if (falls <= 0.0) return;
	mat4 shins = boneOf(p, ${p.shinL}) * (1.0 - share) + boneOf(p, ${p.shinR}) * share;
	m += (shins - m) * falls;
}
vec3 facing(vec3 v, float heading) {
	float c = cos(heading), s = sin(heading);
	return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z);
}
const vec3 PALM = vec3(${gt.join(`, `)});
 
vec3 underHead = vec3(0.0), headLooks = vec3(0.0);
 
float knowsHead(float paint, int bone, float y) {
	return y > 1.2 && (paint < 1.0 ? bone < 3 : (paint >= 2.0 && paint < 3.0) || (paint >= 12.0 && paint < 13.0)) ? 1.0 : 0.0;
}
 
void headOver(Person p, vec2 to, vec3 place) {
	mat4 bone = boneOf(p, ${p.head});
	mat3 head = mat3(bone) * mat3(turnHead(vec3(1.0, 0.0, 0.0), to), turnHead(vec3(0.0, 1.0, 0.0), to), turnHead(vec3(0.0, 0.0, 1.0), to));
	underHead = (place - (bone * vec4(NECK, 1.0)).xyz) * head / p.looks.z + NECK + vec3(0.0, 0.015, 0.02) * sunkOf(p.looks.x);
	headLooks = head * vec3(0.0, 0.0, -1.0);
}
 
float bodyBend = 0.0;
void bodyAt(Person p, vec4 a, vec4 b, out vec3 place, out vec3 normal) {
	int bones = int(b.y);
	int first = bones % 32, second = bones / 32;
	vec3 rest = a.xyz, way = unpackNormal(a.w);
	Build build = buildOf(p.looks.y);
	
	if (first < 3 && first != 2) fitTrunk(build, rest, way);
	else if (first > 2 && first < 9) {
		fitArm(build, rest);
		if (build.clear > 0.0)
			hangClear(build, smoothstep(0.75, 0.95, boneOf(p, first < ${p.upperR} ? ${p.foreL} : ${p.foreR})[1].y), rest);
	} else if (first < 15 && first != 2) fitLeg(build, rest);
	if (first == ${p.footL} || first == ${p.footR}) {
		
		float side = first == ${p.footL} ? 1.0 : -1.0, out_ = 0.24 * fract(p.looks.x * 31.0) - 0.07;
		vec3 ankle = vec3(-side * ${_.footR[0]}, 0.0, 0.0);
		fitLeg(build, ankle);
		rest = ankle + facing(rest - ankle, -side * out_);
		way = facing(way, -side * out_);
	}
	bool turns = first < 3 || second == 2 || knowsHead(b.x, first, a.y) > 0.5;
	vec2 most = turns ? gaze(p.looks.x, p.phase, p.holds, p.umbrella) : vec2(0.0);
	if (first == 2 || second == 2) {
		float throat = throatAt(rest);
		
		if (rest.y > 1.3) {
			ownFace(p.looks.x, b.x, lidsOf(p), mouthOf(p), rest, way);
			carriedHead(build.girth, p.looks.x, rest);
		}
		rest = mix(rest, NECK + (rest - NECK) * p.looks.z, smoothstep(1.46, 1.53, rest.y) * (1.0 - throat));
		vec2 to = most * (first == 2 ? 1.0 - b.z : b.z) * step(1.2, rest.y);
		rest = NECK + turnHead(rest - NECK, to);
		way = turnHead(way, to);
	}
	mat4 m = boneOf(p, first);
	bodyBend = 0.0;
	if (b.z > 0.004) {
		mat4 other = boneOf(p, second);
		bodyBend = (1.0 - dot(m[1].xyz, other[1].xyz)) * 4.0 * b.z * (1.0 - b.z);
		m = m * (1.0 - b.z) + other * b.z;
	}
	if (first == ${p.thighL} && second == ${p.thighR}) sitOn(p, b.z, rest, m);
	place = (m * vec4(rest, 1.0)).xyz;
	if (knowsHead(b.x, first, a.y) > 0.5) headOver(p, most, place);
	if (first == ${p.held} && p.umbrella) {
		
		vec3 hand = PALM;
		fitArm(build, hand);
		place += mat3(boneOf(p, ${p.handR})) * (hand - PALM);
	}
	normal = normalize(mat3(m) * way);
	if (first < 9 || first > 14) lean(build, p.holds, place, normal);
	place *= p.scale;
}
 
float limbBend(Person p, int bone) {
	int upper = bone > ${p.head} && bone < ${p.thighL} ? (bone < ${p.upperR} ? ${p.upperL} : ${p.upperR})
		: bone > ${p.handR} && bone < ${p.prop} ? (bone < ${p.thighR} ? ${p.thighL} : ${p.thighR}) : ${p.hips};
	return 1.0 - dot(boneOf(p, upper)[1].xyz, boneOf(p, upper + 1)[1].xyz);
}
`,An=`${tt}${Tn}${On}${kn}`,P=(e,t,n,r)=>[e,t,n,`head`,`hair-${r}`],jn={jacket:{doing:`walk1`,pieces:P(`jacket`,`trousers`,`long`,`short`)},coat:{doing:`walk1`,pieces:P(`coat`,`trousers`,`long`,`long`),woman:!0},puffer:{doing:`walk1`,pieces:P(`puffer`,`trousers`,`thick`,`short`)},shirt:{doing:`walk1`,pieces:P(`shirt`,`trousers`,`short`,`long`),woman:!0},shorts:{doing:`walk1`,pieces:P(`shirt`,`shorts`,`short`,`short`)},dress:{doing:`walk1`,pieces:P(`dress`,`bare`,`short`,`long`),woman:!0},rainy:{doing:`walk1`,pieces:[...P(`jacket`,`trousers`,`long`,`short`),`umbrella`],umbrella:!0},rainyStill:{doing:`stand`,pieces:[...P(`coat`,`trousers`,`long`,`long`),`umbrella`],umbrella:!0,woman:!0},talkWarm:{doing:`talk`,pieces:P(`jacket`,`trousers`,`long`,`short`)},talkLight:{doing:`talk`,pieces:P(`shirt`,`trousers`,`short`,`long`),woman:!0},sitWarm:{doing:`dine`,pieces:P(`jacket`,`trousers`,`long`,`short`)},sitLight:{doing:`dine`,pieces:P(`shirt`,`trousers`,`short`,`long`),woman:!0},pram:{doing:`walk1`,pieces:[...P(`jacket`,`trousers`,`long`,`long`),`pram`],right:`push`,left:`push`,woman:!0},wheelchair:{doing:`sit`,pieces:[...P(`jacket`,`trousers`,`long`,`short`),`wheelchair`],right:`wheels`,left:`wheels`},dog:{doing:`dogWalk`,pieces:[`dog`]},shirtMan:{doing:`walk1`,pieces:P(`shirt`,`trousers`,`short`,`short`)},jacketWoman:{doing:`walk1`,pieces:P(`jacket`,`trousers`,`long`,`long`),woman:!0},shortsWoman:{doing:`walk1`,pieces:P(`shirt`,`shorts`,`short`,`long`),woman:!0},child:{doing:`walk1`,pieces:P(`shirt`,`trousers`,`long`,`short`),child:!0},talkLightMan:{doing:`talk`,pieces:P(`shirt`,`trousers`,`short`,`short`)}},F=Object.keys(jn),Mn=e=>Math.max(F.indexOf(e),0),[I,L,Nn]=[8,4,2],R=I*L*Nn,Pn=32,Fn=40,In=F.flatMap((e,t)=>jn[e].doing.startsWith(`walk`)?[t]:[]),Ln=1.5,Rn=2.4,zn=1.1,Bn=.1,Vn=.85,Hn=`
const vec2 PICTURE = vec2(${Ln}, ${Rn});
const vec2 PICTURES = vec2(${Pn}.0, ${Fn}.0);
const float MIDDLE = ${zn};
const float LOOKDOWN = ${.475.toFixed(3)};
 
float aheadOf(int kind) { return kind == ${F.indexOf(`pram`)} ? 0.42 : 0.0; }
bool walks(int kind) { return ${In.map(e=>`kind == ${e}`).join(` || `)}; }
 
vec2 cellOf(int kind, float around, float phase, bool above, out bool mirrored) {
	float turn = around / 6.28318531 * ${I}.0;
	mirrored = walks(kind) && fract(phase) >= 0.5;
	int side = int(mod(floor((mirrored ? -turn : turn) + 0.5), ${I}.0));
	int moment = walks(kind) ? int(fract(phase * 2.0) * ${L}.0) : int(fract(phase) * ${L}.0);
	int n = kind * ${R} + (above ? ${I*L} : 0) + moment * ${I} + side;
	return vec2(float(n % ${Pn}), float(n / ${Pn}));
}`,Un=`
precision highp float;
precision highp int;
uniform float uTime;
${it}
${An}
out vec4 vCloth;
out float vAccent;
out vec3 vFacing;
out vec2 vWithin;
${Hn}
void main() {
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x);
	Person p = personAt(id, 0.0);
	p.umbrella = p.looks.w > 0.5;
	vec3 place, turned;
	bodyAt(p, a, b, place, turned);
	place.z += p.at.y;
	place = facing(place, p.heading);
	turned = facing(turned, p.heading);
	float c = cos(p.at.z), s = sin(p.at.z);
	vec3 up = vec3(0.0, c, -s), toward = vec3(0.0, s, c);
	vec3 from = place - vec3(0.0, ${zn.toFixed(3)}, 0.0);
	vec2 at = vec2(from.x / ${(Ln/2).toFixed(3)}, dot(from, up) / ${(Rn/2).toFixed(4)});
	vec2 cell = vec2(float(id % ${Pn}), float(id / ${Pn}));
	gl_Position = vec4((cell + at * 0.5 + 0.5) / PICTURES * 2.0 - 1.0, -dot(from, toward) * 0.2, 1.0);
	int paint = int(b.x) == 12 ? 2 : int(b.x);
	
	if (paint == 0 && a.y > 1.55 && (a.z > 0.03 || a.y > 1.735)) paint = 1;
	vCloth = vec4(paint == 2 ? 1.0 : 0.0, paint == 3 ? 1.0 : 0.0, paint == 0 ? 1.0 : 0.0, 1.0);
	vAccent = paint == 7 || paint == 6 ? 1.0 : 0.0;
	vFacing = vec3(turned.x, dot(turned, up), dot(turned, toward));
	vWithin = at;
}`,Wn=`
precision highp float;
in vec4 vCloth;
in float vAccent;
in vec3 vFacing;
in vec2 vWithin;
layout(location = 0) out vec4 cloth;
layout(location = 1) out vec4 facing;
void main() {
	if (max(abs(vWithin.x), abs(vWithin.y)) > 0.98) discard;
	cloth = vCloth;
	vec3 n = normalize(vFacing) * (gl_FrontFacing ? 1.0 : -1.0);
	facing = vec4(n * 0.5 + 0.5, vAccent);
}`,Gn=()=>C()?bn(1+vn*yn,{shoulders:-1,belly:1,stoop:1,clear:1}):xn;function Kn(){let e=F.length*R,t=1536,n=new Float32Array(t*Math.ceil(e/256)*4);for(let r=0;r<e;r++){let{doing:e,right:i,left:a,umbrella:o,child:s}=jn[F[Math.floor(r/R)]],c=r%I,l=Math.floor(r/I)%L,u=Math.floor(r/(I*L))%Nn,d=(l+.5)/L/(e.startsWith(`walk`)?2:1),f=F[Math.floor(r/R)]===`pram`?.42:0,p=(Math.floor(r/256)*t+r%256*6)*4;n.set([0,f,u?Vn:Bn,c/I*Math.PI*2],p);let m=(i?M(i)+1:0)+(a?M(a)+1:0)*16;n.set([0,0,j(e),m],p+4),n.set([1,0,0,9],p+8),n.set([d,Gn(),s?1.24:1,+!!o],p+20)}return n}var qn=(e,t)=>{let n=new s(e,t,{count:2,format:i,type:a,minFilter:l,magFilter:o,generateMipmaps:!0});for(let e of n.textures)e.anisotropy=4;return n};function Jn(e,i,a,o,s=at.person){let l=qn(Pn*s,Fn*s*(Rn/Ln)),u=et(Kn(),1536,Math.ceil(F.length*R/256)),d=new c({glslVersion:t,uniforms:{...o,uTime:{value:0},uPeople:{value:u}},vertexShader:Un,fragmentShader:Wn,blending:0,side:2}),f=new nt(d,4e4);f.begin(),F.forEach((e,t)=>{for(let n=0;n<R;n++)for(let r of jn[e].pieces){let o=jn[e].woman?a.womans(r):a.id(r);f.put(t*R+n,i.pieces[o+(C()?2:1)])}}),f.end();let p=new r;p.add(f);let m=e.getRenderTarget(),ee=ot(l);return e.setRenderTarget(l),e.setClearColor(0,0),e.clear(),e.render(p,new n),ee(),e.setRenderTarget(m),f.geometry.dispose(),d.dispose(),u.dispose(),l}var Yn=[[0xe6e4df,21],[0xd9d5ca,7],[1842464,9],[2829617,5],[2501429,8],[4015699,4],[5593180,6],[9277587,7],[0xb4b5b4,5],[0x9db1c5,9],[6847892,5],[0xb9a88c,4],[5593407,3],[9411466,2],[9842734,3],[0xcf867c,3.5],[0xc2514a,1.5],[3108016,3.5],[2906696,1.5],[7314842,1.5],[0xc39a45,.8],[7024196,1.4]],Xn=[...Yn,[0xe9e7e2,6],[0xd06a5c,2.2],[0xd98a3f,1.1],[0xc23b36,1.8],[4165475,1.3],[4886480,2.2],[0xd9b84a,1.2],[0xb5658a,1.3],[0x9fb6a0,1.5]],Zn=[[2567225,6],[1842464,5],[0xd8cfbf,3],[8491941,3],[0x9a8f7c,2],[6253394,2],[0x9c3f3a,1.4],[0xb98379,1.6],[4676709,1.5],[0xc2604f,1.4],[4030561,1],[0xc9a24f,.7],[0xddd9d0,1.6]],Qn=[[2105637,8],[2830400,9],[3948614,8],[6317162,6],[9080208,3],[0xa08d6e,6],[0xbcae95,4],[0xd0cbc0,2],[5659463,5],[7560264,4],[5267572,5],[7024442,2],[0x9c3430,1.6]],$n=[[1908258,9],[2698813,9],[4343372,6],[5659720,5],[9409174,3],[0xb7ac97,4],[0xd3d0c8,2],[7024435,2],[3104652,2.4],[3104614,1.8],[0x9e332f,1.6],[0xb47a34,1.2]],er=[[0xe6e4df,4],[0xa9bccf,3],[1908257,4],[5593180,4],[9277587,3],[2962239,4],[8008240,.8],[0xb9ab94,2]],tr=[[0xd8d2c5,4],[1974051,5],[4936024,4],[3357513,3],[9144968,3],[8018750,2],[5973552,1.5],[0xa03a30,.8]],nr=[[2764858,11],[3752529,10],[6254211,7],[8820650,3],[1710878,13],[3092789,6],[5592922,3],[0x9b8a6d,5],[0xb9ab90,5],[0xdcd8cf,4],[5067072,2]],rr=[[2764858,7],[4015959,9],[5793405,9],[8030883,6],[9938357,3],[2039843,9],[4474442,4],[0xa3926f,7],[0xbfb196,7],[0xdcd8cf,7],[6053706,3],[9256760,.7]],ir=[[1513242,12],[3487290,4],[2501173,3],[4991536,1]],ar=[[1710361,7],[0xd8d6d1,11],[0xb7b2a9,3],[2893346,3],[7031344,4],[5593180,3],[3291719,2],[0xa89a86,1.5]],or=[[1776414,9],[2830136,4],[3811872,3],[8017462,3],[5987938,3],[5002050,2],[0xb7a78a,2],[8006700,.8]],sr=[[0xe4e2dc,9],[0xa98a62,5],[1842464,3],[0xd9b23a,2],[0xb8322e,2],[0xc24f7c,1.4],[3832396,1.2],[4939130,1.4]],cr=[[1710878,8],[2304051,5],[0xd9d5cb,5],[7238520,3],[0xb39b76,3],[0x9c2f2a,1.4],[2906696,.8],[5200494,2]],lr=[0xd3ab94,0xc89c84,0xbb9079,0xab826a,9597019,7822155,5981755,4338733],ur=[[1840659,5],[2826265,8],[4140064,8],[5718064,7],[7296834,6],[9204565,4],[0xa8906c,3],[6568743,1.2]],dr=[[6051924,3],[8749436,4],[0xaaa69f,4],[0xcac7c0,2]],fr=e=>[e>>16,e>>8&255,e&255],pr=e=>e.reduce((e,t)=>e*256+Math.round(Math.min(Math.max(t,0),255)),0);function z(e,t,n){let r=fr($e(e,O(t,n))),i=k(.88,1.1,O(t,n+101)),a=k(0,.22,O(t,n+102)**2),o=r[0]*.3+r[1]*.59+r[2]*.11;return pr(r.map(e=>(e+(o-e)*a)*i))}function mr(e,t,n=0){let r=Math.min(O(e,t)**3*(lr.length-1.01)+n,lr.length-1.01),[i,a]=[fr(lr[Math.floor(r)]),fr(lr[Math.floor(r)+1])];return pr(i.map((e,t)=>k(e,a[t],r%1)))}function hr(e,t,n,r){return n?z(dr,e,t):r?1512207+Math.floor(O(e,t)*3)*328707:z(ur,e,t)}var gr=e=>je.flatMap((t,n)=>t.kind===e?[n]:[]),B=(e,t)=>(e(t)+e(t+100)+e(t+200)-1.5)*2;function _r(e,t,n,r){let i=r>.84&&!n,a=r>.45&&!n,o=n?k(1.02,1.5,e(4)):(t?1.665:1.795)+(e(4)+e(5)-1)*.125-(i?.03:0),s=e(6)**(a?1.1:2.2);return{height:o,build:n?{shoulders:-2,belly:1,stoop:0}:{shoulders:t?k(-3,-.8,e(21)):k(-1,2.4,e(21)),belly:s*(t?3.4:6.5)*(a?1:.6),stoop:i?k(1.5,5,e(22)):k(0,1.6,e(22))},girth:n?.98:t?k(.93,1.17,s):k(.94,1.16,s),head:n?k(1.32,1.12,(o-1.02)/.48):k(.98,1.04,e(23)),old:i,faces:ut(n?`child`:t?i?`oldWoman`:`woman`:i?`oldMan`:`man`)}}var vr=e=>4+(e-1.02)/.06;function yr(e,t,n){let r=(e?.182:.155)+.0135*t+.0085*n;return Math.max(r-.168-.0084*t,0)/.007}function br(e,t){let n=k(1.02,1.5,e(4)),r=vr(n),i=.2+.45*B(e,6),a=Math.max(k(2.6,.6,(r-4)/8)+.5*B(e,7),0);return{height:n,old:!1,girth:1+vn*i,faces:gr(`${t?`girl`:`boy`}-${r<8.5?6:11}`),build:{shoulders:-2.4,belly:a,stoop:0,hips:-1,clear:yr(!1,i,-1)},head:k(1.31,1.12,(n-1.02)/.48)}}function xr(e,t,n){let r=n>.84,i=Math.min(n/.84,1),a=B(e,6),o=Math.min(Math.max((t?.7:.9)+1.2*i+a*(.75+.35*i),-.8),3.9),s=Math.max((t?.45:.95)*(o-.8)*(.55+.9*i)+.8*B(e,7),0),c=(t?.3+.5*i:-.2)+B(e,8),l=(t?1.675:1.81)-.03*i-(r?.02:0),u=Math.min(Math.max(l+B(e,4)*(t?.06:.065),1.52),1.94),d={shoulders:(t?-2:-.3)+.9*B(e,21),belly:s,stoop:r?k(1.5,5.4,e(22)):k(0,1+1.6*i,e(22)),hips:c,clear:yr(t,o,c)},f=t?`woman`:`man`;return{height:u,build:d,old:r,girth:1+vn*o,faces:gr(r?`${f}-old`:n>.45?`${f}-middle`:f),head:(1.74/u)**.45*k(.975,1.025,e(23))*(t?.985:1.01)}}function Sr(e,t,n,r,i=C()){return i?n?br(e,t):xr(e,t,r):_r(e,t,n,r)}var Cr=[[9277587,9],[2501429,10],[2039843,8],[5593180,6],[0xcfc8b8,5],[0xb09c7c,3],[5659463,4],[7031354,1.6],[7024196,1.6],[5008006,2.4],[2906696,1.2],[0xb8862f,1]],wr=[[2501691,10],[1908258,6],[4606287,6],[7632763,3],[9206367,2],[0xb9ab92,1.4]],Tr=[[4935992,9],[2567226,8],[1974050,7],[0x9d8c6c,4],[7041111,2],[8138540,1]];function Er(e,t){let n=0;for(let[r,i]of e)if(t<(n+=i))return r;return``}function Dr(e,t,n,r){let{woman:i,child:a,old:o}=t,s=e.arms===`long`,c={worn:``,over:``,fit:r<(a?.3:o?.12:i?.56:.4)?`slim`:r>(i?.8:.92)?`wide`:``};if(e.cut===`shirt`){let t=a?.42:o?.03:.22,r=a?.1:e.arms===`none`?0:i?.16:.36,l=a||e.legs===`shorts`?0:i?.2:.1;c.worn=Er(s?[[`collar`,r],[`tucked`,l],[`hood`,t],[`knit`,.34]]:[[`collar`,r],[`tucked`,l]],n),(c.worn===`hood`||c.worn===`knit`)&&(c.dyes=Cr)}else e.cut===`jacket`?(c.over=Er([[`lapel`,a?0:o?.34:.24],[`hood`,a?.7:o?.1:.28]],n),c.over===`lapel`&&(c.dyes=wr)):e.cut===`coat`&&(c.over=Er([[`hood`,o?.22:.42]],n),c.over===`hood`&&(c.dyes=Tr),i&&!o&&n*7%1<.2&&(c.legs=`tights`));return c}var Or=new Map,kr=new Set;function Ar(e,t){kr.has(e)||Or.set(e,t)}function jr(e,t){let n=Or.get(e)??t();return Or.delete(e),kr.add(e),n}var Mr={sex:`man`,under:`light`},Nr={light:`shirt`,over:`coat`,padded:`puffer`},Pr=.006,Fr=.02,Ir=e=>Math.min(Math.max(Math.floor(e/Fr)+20,0),39),Lr=new Map;function Rr({sex:e,under:t}){let n=e+t;if(!Lr.has(n)){let r=Array.from({length:40},()=>[]),i=e=>{let t=e.map(e=>e[0]),n=Ir(Math.max(...t)+.001);for(let i=Ir(Math.min(...t)-.001);i<=n;i++)r[i].push(e)};for(let n of[`closest`,!0]){let{corners:r}=ht(Nr[t],n,e),a=e=>t===`over`&&r[e].paint===x.top;for(let e=0;e<r.length;e+=3)a(e)||i([r[e].p,r[e+1].p,r[e+2].p])}Lr.set(n,r)}return Lr.get(n)}function zr(e,t,n,r,i){let a=r===1?2:1,o=-1/0;for(let[s,c,l]of Rr(e)[Ir(t)]){let[e,u,d,f]=[c[0]-s[0],c[a]-s[a],l[0]-s[0],l[a]-s[a]],p=e*f-u*d;if(Math.abs(p)<1e-9)continue;let m=((t-s[0])*f-(n-s[a])*d)/p,ee=((n-s[a])*e-(t-s[0])*u)/p;m<-.001||ee<-.001||m+ee>1.002||(o=Math.max(o,i*(s[r]+m*(c[r]-s[r])+ee*(l[r]-s[r]))))}return o}function Br(e,t,n,r){let i=0;for(let[a,o,s]of Rr(e).slice(Ir(.08)).flat())for(let e of[t-r,t,t+r]){let[t,r,c,l]=[o[1]-a[1],o[2]-a[2],s[1]-a[1],s[2]-a[2]],u=t*l-r*c;if(Math.abs(u)<1e-9)continue;let d=((e-a[1])*l-(n-a[2])*c)/u,f=((n-a[2])*t-(e-a[1])*r)/u;d<0||f<0||d+f>1||(i=Math.max(i,a[0]+d*(o[0]-a[0])+f*(s[0]-a[0])))}return i}var Vr=(e,t,n,r,i,a)=>Math.max(...[-1,-.3,.3,1].map(o=>zr(e,t+o*r,n,i,a)));function Hr(e,t,n,r){let i=[];e.forEach(([a,o,s],c)=>{let[l,u,d]=e[c+1]??[a,o,s],f=s?-1:1;if((e[c-1]?.[2]??s)!==s||d!==s){let e=.012+f*.028,[r,o]=[-1,1].map(r=>zr(n,a+r*t,e,1,1)),c=Number.isFinite(r+o)?(r-o)/(2*t):0,l=Math.max((r+o)/2,zr(n,a,e,1,1)),u=[a,(c?l:Vr(n,a,e,t,1,1))+Pr,e];if(i.push({p:u,out:[c,1,f*.35]}),d!==s)return}let p=i.length&&i[i.length-1].out[1]?1:0;for(let s=p;s<(c+1<e.length?r:1);s++){let[e,c]=[a+(l-a)*s/r,o+(u-o)*s/r],d=Vr(n,e,c,t,2,f)+Pr;i.push({p:[e,c,f*d],out:[0,0,f]})}});for(let e=0;e<3;e++)for(let e=1;e+1<i.length;e++){let[t,{p:n,out:r},a]=[i[e-1],i[e],i[e+1]];if(r[1]||t.out[1]||a.out[1])continue;let o=r[2]*Math.max(r[2]*n[2],r[2]*(t.p[2]+a.p[2])/2);i[e].p=[n[0],n[1],o]}return i}function Ur(e,t,n,r,{ends:i,head:a=[],tail:o=[],holds:s,steps:c=4}={}){let l=[...a,...Hr(t,n,r,c),...o];i&&(l.unshift({p:i[0],out:[-.8,0,-.6]}),l.push({p:i[1],out:[-.8,0,.6]}));let u=l.map(({p:e,out:t},r)=>{let[i,a]=[l[Math.max(r-1,0)].p,l[Math.min(r+1,l.length-1)].p],o=Ne(ne(de(a,i),t)),s=t=>{let r=n*t;return[e[0]+o[0]*r,e[1]+o[1]*r,e[2]+o[2]*r]};return[s(1),s(-1)]});e.loft(u.map(([e,t])=>({points:[t,e],...s&&{holds:[s(t),s(e)]}})),!1)}var[Wr,Gr,Kr]=[-.085,.985,-.42];function qr(e){let t=new S().with(x.bag,[p.hips,p.chest,.3]),n=e===`closest`,r=(t,r,i,a=1)=>({points:h([0,t,i+.004],r,i,n?14:e?8:6,3.4),shade:a});if(t.loft([r(-.232,.1,.016,.4),r(-.226,.122,.032,.7),...e?[r(-.19,.134,.042)]:[],r(-.11,.136,.042),r(-.03,.13,.03),...e?[r(-.008,.126,.02,.85)]:[],r(0,.118,.01,.6)]),!e)return t;let i=(e,t,n)=>({points:[-1,-.4,.4,1].map(r=>[r*n,e-.012*r*r,t-.012*r*r])});return t.loft([i(-.15,.094,.112),i(-.11,.097,.13),i(-.04,.078,.134),i(.004,.03,.128),i(.003,.004,.122)],!1),n?t.with(x.steel).box([0,-.138,.097],[.024,.014,.004]):t}function Jr(e,t){let n=new S,r=[Wr,Gr,Math.max(...[-.14,-.04].map(e=>zr(t,e,.95,2,1)))+.006];if(n.join(qr(e),r,Kr),!e)return n;let[i,a]=[Math.cos(Kr),Math.sin(Kr)],o=(e,t)=>[r[0]+e*i+.03*a,t,r[2]-e*a+.03*i],s=(e,n)=>zr(t,e,.012,1,1)-n;n.with(x.bag);let c=e===`closest`?4:2,l=(e,n,r)=>({p:[-Br(t,e,n,.011)-.004,e,n],out:[-1,0,r]});return Ur(n,[[.03,1.08,!1],[.05,1.2,!1],[.082,1.33,!1],[.112,s(.112,.04),!1],[.118,s(.118,0),!1],[.118,s(.118,0),!0],[.1,s(.1,.05),!0],[.045,1.34,!0],[-.04,1.215,!0],[-.125,1.11,!0]],.012,t,{head:[{p:o(.115,Gr-.012),out:[0,0,1]}],tail:[l(1.06,-.045,-.5),l(1.025,.015,0),l(1,.07,.5),{p:o(-.12,Gr-.012),out:[-.7,0,.7]}],steps:c,holds:se}),n}function Yr(e){let t=new S().with(x.hair),n=e?9:5,r=[[.36,0,.5,0,0],[.34,.06,.48,.07,0],[.22,.09,.47,.1,0],[.02,.085,.47,.095,.5],[-.2,.1,.46,.13,1],[-.32,.085,.5,.11,1],[-.42,.055,.6,.075,1],[-.47,.05,.66,.06,1]],i=(e,t,r,i,a)=>({points:Array.from({length:n},(a,o)=>{let s=o/n*Math.PI*2;return[-Math.cos(s)*t,r+Math.sin(s)*i,e]}),hold:a});t.loft(r.map(([e,t,n,r,a])=>i(e,t,n,r,[p.hips,p.chest,a])));let a=[p.head,0,0];t.loft([i(-.4,.04,.68,.05,a),i(-.45,.062,.71,.066,a),i(-.53,.055,.705,.058,a),i(-.58,.033,.685,.034,a),i(-.66,.026,.675,.028,a),i(-.68,0,.675,0,a)]),t.with(x.hair,a);for(let e of[-.045,.045])t.tube([[e,.75,-.45],[e*1.5,.74,-.455],[e*1.65,.67,-.47]],[.018,.022,.006],4);return Xr(t,e),t.with(x.hair,[p.handL,0,0]),t.tube([[0,.53,.33],[0,.6,.45],[0,.7,.52]],[.024,.018,.006],4),t.with(x.accent,[p.chest,0,0]),e&&t.tube([[0,.65,-.4],[.25,.8,-.05],[.62,.9,.42]],.006,3,!1),t}function Xr(e,t){let n=t?6:4;for(let t of[-.06,.06]){let r=t>0,i=(r,i,a,o)=>{let s=(e,i,a,o)=>({points:h([t,e,r+i],a,a*1.25,n,2),hold:o});e.with(x.hair),e.loft([s(.005,-.02,.026,[a,0,0]),s(.05,-.005,.02,[a,0,0]),s(.24,0,.024,[a,i,.5]),s(.44,0,o,[i,0,0]),s(.5,0,.01,[i,0,0])])};i(.27,r?p.thighR:p.thighL,r?p.shinR:p.shinL,.06),i(-.25,r?p.upperR:p.upperL,r?p.foreR:p.foreL,.045)}}var Zr=e({backpack:()=>ii,camera:()=>ni,dog:()=>Yr,phone:()=>ti,pram:()=>ci,satchel:()=>ai,shopping:()=>oi,suitcase:()=>si,umbrella:()=>ei,wheelchair:()=>li}),Qr=[p.chest,0,0],$r=[p.prop,0,0];function ei(e){let t=new S().with(x.black,[p.held,0,0]),n=e?8:6;e&&t.tube([[0,-.1,0],[0,.9199999999999999,0]],.008,4),t.with(x.accent);let r=e?[1,.8,.5,.2,0]:[1,.55,0],i=(e,t)=>({points:Array.from({length:n*2},(r,i)=>{let a=i/(n*2)*Math.PI*2,o=.56*e*(i%2?.955:1);return[Math.sin(a)*o,.86-.23*e*e-(i%2?0:.02*e)-t,Math.cos(a)*o]}),shade:t?.5:1});return t.loft(r.map(e=>i(e,0))),t.loft([...r].reverse().map(e=>i(e,.004)))}function ti(){let[e,t,n]=C()?[.166,.757,-.041]:[.186,.745,-.052];return new S().with(x.black,[p.handR,0,0]).box([e,t,n],[.074,.15,.009]).with(x.glass,[p.handR,0,0]).box([e,t,n-.0065],[.066,.14,.006])}function ni(){let e=new S().with(x.black,[p.handR,0,0]);return e.box([.11,.74,-.02],[.13,.06,.09]),e.tube([[.12,.72,-.02],[.12,.64,-.02]],.035,8)}var ri=(e,t)=>[...[[1.1,-.06,-.8],[1.085,-.02,-.3],[1.07,.02,0],[1.055,.06,.3]].map(([n,r,i])=>({p:[t*(Br(e,n,r,.012)+.004),n,r],out:[t,0,i]})),{p:[t*.135,1.04,.13],out:[t*.7,0,.7]}];function ii(e,t=Mr){let n=new S().with(x.bag,Qr),r=e===`closest`,i=r?14:e?8:6,a=(e,t,n,r,a=1)=>({points:h([0,e,r],t,n,i,3.2),shade:a});if(n.loft([...r?[a(.985,.08,.04,.165,.4)]:[],a(.99,.13,.08,.178,.6),a(1.03,.148,.098,.19,.85),a(1.14,.15,.1,.19),a(1.28,.144,.086,.176),a(1.38,.128,.066,.158),...r?[a(1.435,.09,.044,.142)]:[],a(1.45,.03,.015,.135)]),n.loft([...r?[a(1.015,.08,.03,.262,.5)]:[],a(1.03,.112,.04,.268,.8),...r?[a(1.13,.114,.04,.268)]:[],a(1.2,.1,.03,.254),a(1.215,.05,.01,.25)]),!e)return n;n.with(x.black,Qr);let[o,s]=[t.sex===`woman`?.158:.172,{light:0,over:.02,padded:.035}],c=e=>{let[n,r]=[Math.sign(e),o+s[t.under]];return C()?ri(t,n):[{p:[n*r,1.085,-.02],out:[n,0,-.3]},{p:[n*(r-.005),1.055,.06],out:[n,0,.3]},{p:[n*.135,1.04,.13],out:[n*.7,0,.7]}]};for(let e of[.105,-.105])Ur(n,[[e,1.42,!1],[e*1.05,1.484,!1],[e*1.05,1.484,!0],[e*1.08,1.4,!0],[e*1.2,1.28,!0],[e*1.42,1.14,!0]],.0165,t,{steps:r?4:2,tail:c(e),...C()&&{holds:e=>e[2]>.09?Qr:se(e)}});return r?n.tube([[-.03,1.44,.13],[0,1.475,.128],[.03,1.44,.13]],.006,4):n}function ai(e,t=Mr){if(C())return Jr(e,t);let n=new S().with(x.bag,[p.hips,p.chest,.4]),r=e===`closest`,i=r?14:e?9:6,a=(e,t,n,r=1)=>({points:h([-.232-(1.06-e)*.06,e,.02],t,n,i,3),shade:r});return n.loft([a(.822,.02,.09,.4),a(.83,.042,.125,.7),a(.87,.05,.137),a(.95,.044,.13),a(1.02,.026,.118),a(1.04,.012,.11,.6)]),e&&(n.box([-.283,.93,.02],[.006,.085,.23]),n.with(x.steel).box([-.288,.898,.02],[.005,.016,.022]),n.with(x.bag,[p.chest,p.hips,.4]),Ur(n,[[-.165,1.02,!0],[-.11,1.13,!0],[-.04,1.25,!0],[.04,1.37,!0],[.116,1.466,!0],[.116,1.47,!1],[.04,1.39,!1],[-.05,1.24,!1],[-.12,1.12,!1],[-.165,1.02,!1]],.011,t,{ends:[[-.236,1,-.075],[-.236,1,.115]],steps:r?4:2,holds:e=>e[0]<-.2?[p.hips,p.chest,.4]:se(e)})),n}function oi(){let e=[p.foreL,p.handL,.5],t=new S().with(x.accent,e).marked(2/ye),[n,r]=[-.205,.665],i=(e,t,r,i)=>({points:[[-t,r],[t,r],[t,-r],[-t,-r]].map(([t,r])=>[n+t,e,r]),shade:i});((e,n)=>{for(let r=0;r<4;r++){let i=(r+1)%4;t.quad(e.points[r],e.points[i],n.points[i],n.points[r])}})(i(.31,.055,.145,1),i(r,.045,.15,1)),t.with(x.black,e);let a=i(r-.02,.044,.148,1).points;t.quad(a[0],a[1],a[2],a[3]);for(let i of[.03,-.03])t.with(x.bag,e).tube([[n+i,r,.05],[n+i*.4,.78,.022],[n+i*.4,.78,-.022],[n+i,r,-.05]],.0035,3);return t}function si(e){let t=new S().with(x.bag,$r),n=new S().with(x.bag,$r),[r,i,a]=[.38,.56,.24];if(n.box([0,i/2+.06,0],[r,i,a]),n.with(x.black).tube([[-.11,i,.06],[-.11,1.02,.06],[.11,1.02,.06],[.11,i,.06]],.009,4),e)for(let e of[-.15,.15])n.wheel([e,.045,.08],.03,.016,8);let[o,s]=[Math.cos(-.5),Math.sin(-.5)];for(let e of n.corners){let n=e=>[e[0],e[1]*o+e[2]*s,-e[1]*s+e[2]*o],r=n(e.p);t.corners.push({...e,p:[r[0]-.24,r[1]+.03,.82-r[2]],n:n(e.n)})}for(let e of t.corners)e.n=[e.n[0],e.n[1],-e.n[2]];for(let e=0;e<t.corners.length;e+=3)[t.corners[e+1],t.corners[e+2]]=[t.corners[e+2],t.corners[e+1]];return t}function ci(e){let t=new S().with(x.bag,$r),n=e?12:7,r=(e,t,r,i)=>({points:h([0,e,i],t,r,n,2.8)});t.loft([r(.52,.12,.28,-.82),r(.56,.17,.36,-.82),r(.8,.2,.42,-.82),r(.81,.17,.38,-.82),r(.7,.12,.3,-.82),r(.69,0,0,-.82)]);let i=e?6:3;t.with(x.accent),t.loft(Array.from({length:i+1},(e,t)=>{let n=t/i*Math.PI*.62;return{points:Array.from({length:9},(e,t)=>{let r=t/8*Math.PI;return[-Math.cos(r)*.21,.8+Math.sin(r)*Math.sin(n)*.33,-.72+Math.sin(r)*Math.cos(n)*.36]})}}),!1),t.with(x.black);for(let n of[-.2,.2]){t.tube([[n,.98,-.4],[n,.72,-.56],[n,.24,-1.12]],.012,4),t.tube([[n,.6,-.95],[n,.24,-.52]],.012,4);for(let r of[-1.12,-.52])t.wheel([n*1.2,.14,r],.125,.018,e?12:7)}return t.tube([[-.2,.98,-.4],[.2,.98,-.4]],.014,5)}function li(e){let t=new S().with(x.black,$r);t.box([0,.5,0],[.42,.05,.42]),t.box([0,.74,.21],[.42,.42,.03]),t.box([0,.12,-.46],[.34,.02,.16]);let n=e?18:9;t.with(x.steel);for(let r of[-.27,.27])if(t.wheel([r,.3,.1],.285,.014,n),t.wheel([r*.86,.075,-.3],.06,.016,8),t.tube([[r*.8,.7,-.2],[r*.8,.7,.2],[r*.8,.98,.24],[r*.8,.98,.34]],.012,4),t.tube([[r*.8,.7,-.2],[r*.8,.14,-.42]],.012,4),e)for(let e=0;e<6;e++){let n=e/6*Math.PI,[i,a]=[Math.cos(n)*.28,Math.sin(n)*.28];t.tube([[r,.3+a,.1+i],[r,.3-a,.1-i]],.003,3,!1)}return t}function ui(e,t){let n=new S,r=t===`closest`?12:t?8:6,[i,a]=e?[.0265,.0205]:[.0225,.0165];for(let o of[1,-1]){let s=Array.from({length:r},(t,n)=>{let s=n/r*Math.PI*2,[c,l]=[Math.cos(s),Math.sin(s)],u=o*.0325+Math.sign(c)*Math.abs(c)**.8*i,d=1.6535+(l>0?.8:1)*l*a-(e?.001:0);return[u,d,-.1005+Math.max(Math.abs(u)-.02,0)**1.4*1.6-(d-1.6535)*.08]});if(e){n.with(x.black,[p.head,0,0]);let e=[o*.0325,1.653,-.1025];for(let t=0;t<r;t++){let[i,a]=[s[t],s[(t+1)%r]];n.face(e,a,i)}for(let e of n.corners)e.n=Ne([e.p[0]*4,(e.p[1]-1.65)*3,-1])}n.with(x.black,[p.head,0,0]);let c=t===`closest`?.0011:.0019;t&&n.tube([...s,s[0]],e?.0016:c,t===`closest`?4:3,!1),n.tube([[o*.056,1.66,-.0925],[o*.0695,1.661,-.083],[o*.0755,1.657,.004]],.0014,3,!1)}return n.tube([[-.0105,1.658,-.1005],[0,1.6605,-.1035],[.0105,1.658,-.1005]],.0013,4,!1)}function V([e,t,n,r],i,a=0,o=6){let[s,c]=[(r-n)/2+n,(r-n)/2],[l,u]=o===6?[Math.PI/6,1.08]:[o===5?Math.PI:0,1],d=h([a,e,s],t,c*u,o,2.3,l);return{points:d,holds:d.map(i)}}var di={man:[[.885,.177,-.166,.158],[1.04,.162,-.156,.148],[1.2,.163,-.141,.139],[1.36,.172,-.113,.126],[1.44,.186,-.076,.11],[1.505,.078,-.03,.088]],woman:[[.885,.202,-.15,.142],[1.04,.186,-.147,.14],[1.2,.168,-.146,.141],[1.36,.168,-.122,.126],[1.437,.177,-.07,.102],[1.5,.074,-.02,.08]]},fi=(e,t,n)=>[e,t,[1.1,n,-.146,.14],[1.3,.16,-.136,.136],...di.woman.slice(4)],pi=(e,t,n)=>{let r=e.map(([e,n,r,i],a)=>{let o=a>3?t*.4:t;return[e,n+o,r-o,i+o]});return n?[n,...r.slice(1)]:r};function mi(e,t){return e===`dress`?fi([.56,.278,-.245,.232],[.95,.197,-.168,.16],.152):e===`midi`?fi([.32,.29,-.25,.24],[.95,.2,-.163,.156],.155):e===`jacket`?pi(di[t],.009,[.82,di[t][0][1]+.01,-.168,.16]):e===`puffer`?pi(di[t],.018):e===`coat`?pi(di[t],.014,[.54,.222,-.214,.206]):di[t]}function hi(e,t,n){let r=e===`dress`||e===`midi`||e===`coat`?re:se,i=mi(e,t);if(n!==void 0){let[e,t]=[i[0],i[1]],r=Math.min((n-e[0])/(t[0]-e[0]),.9),a=n=>e[n]+(t[n]-e[n])*r;i[0]=[Math.min(n,t[0]-.02),a(1),a(2),a(3)]}return new S().with(x.top).loft(i.map(e=>V(e,r)))}var gi=(e,t)=>t?e:-e,_i=(e,t,n,r=4)=>e.map(([e,i,a,o,s])=>V([e,a,o,s],n,gi(i,t),r)),vi=[[.07,.095,.036,-.05,.052],[.34,.096,.056,-.034,.082],[.52,.086,.056,-.066,.062]],yi={man:[[.78,.085,.086,-.12,.08],[1,.075,.075,-.13,.086]],woman:[[.78,.092,.093,-.12,.094],[1,.084,.084,-.12,.108]]},bi=[[.07,.092,.062,-.07,.085],[.5,.089,.073,-.107,.081]];function xi(e,t){if(e===`shorts`)return[[.47,.09,.082,-.115,.083],...yi[t]];if(e===`cropped`)return[[.16,.092,.058,-.05,.085],bi[1],...yi[t]];let n=e===`tights`?.012:0;return[...bi,...yi[t]].map(([e,t,r,i,a])=>[e,t,r-n,i+n,a-n])}function Si(e,t){let n=new S,r=e===`bare`||e===`skirt`;for(let i of[!1,!0]){let a=[.8,.088,.078,-.092,.08],o=r?[...vi,a]:e===`shorts`?vi:[];o.length&&n.with(x.skin).loft(_i(o,i,ae)),r||n.with(x.bottom).loft(_i(xi(e,t),i,ae)),e===`cropped`&&n.with(x.skin).loft(_i(vi.slice(0,2),i,ae));let s=gi(.095,i);n.with(x.shoe,[i?p.footR:p.footL,0,0]).loft([{points:h([s,.004,-.045],.046,.13,4,3)},{points:h([s,.075,.012],.036,.055,4,2.4)}])}return e===`skirt`&&n.with(x.bottom).loft([[.52,.235,-.2,.19],[.78,.206,-.165,.155],[.97,.182,-.138,.13]].map(e=>V(e,re))),n}var Ci=[[.757,.168,.014,-.036,.012],[.83,.17,.03,-.042,.03],[.895,.194,.022,-.027,.027]],wi=[.194,1.441,.012];function Ti(e){let t=new S,n=e===`thick`?.01:0,r=[.89,.194,.038+n,-.043-n,.041+n],i=[1.13,.189,.05+n,-.056-n,.059+n],a=[1.352,.186,.058+n,-.06-n,.078+n],o=[1.245,.187,.06,-.062,.076],s=[1.13,.19,.043,-.046,.041],[c,l]=e===`none`?[[...Ci.slice(0,2),s,[1.34,.187,.053,-.052,.07]],[]]:e===`short`?[[...Ci.slice(0,2),s,[1.26,.187,.039,-.04,.048]],[o,a]]:[Ci,[r,i,a]],u=(e,t)=>{let n=e.at(-1).points.map(([e,t,n])=>[e,t-.75*(Math.abs(e)-.186),n]),r=[gi(wi[0],t),wi[1],wi[2]],i={points:n.map(()=>r),holds:n.map(()=>Me(r)),normals:n.map(()=>[gi(.5,t),.85,0])};return[...e.slice(0,-1),{points:n,holds:n.map(Me)},i]};for(let n of[!1,!0]){let r=_i(c,n,Me,e===`none`?4:3);t.with(x.skin).loft(e===`none`?u(r,n):r),l.length&&t.with(x.top).loft(u(_i(l,n,Me),n))}return t}var Ei=[1.66,.083,-.1,.096];function Di(){let e=[[1.46,.062,-.05,.072],[1.56,.056,-.092,.058],Ei,[1.758,.036,-.046,.058]];return new S().with(x.skin).loft(e.map(e=>V(e,ce,0,5)))}var H=[p.head,0,0];function U(e,t,n,r,i,a=0){let{points:o}=V([0,e,t,n],()=>H),s=e=>e<-.03?i:e<.05?r+(i-r)*a:r;return{points:o.map(([e,,t])=>[e,s(t),t])}}var Oi=[U(.07,-.066,.086,1.764,1.768),{points:[,,,,,,].fill([0,1.79,.012])}],ki={beanie:1.63,cap:1.66,sunhat:1.69};function Ai(e,t,n,r,i){let a=t<1.57;return e.loft([U(r,-.09,n,t,i,a?.06:.5),U(.089,-.097,Math.min(n,.113),1.692,i+.02),...Oi])}function ji(e,t){let n=t===`receding`?.018:0;if(t===`shorn`||n)return e.loft([U(.08,-.082+n,.102,1.63,1.722+n,.5),U(.0715,-.0905+n,.103,1.712,1.728+n,.3),U(.03,-.034+n,.05,1.772,1.772)]);if(t!==`shaved`&&t!==`wreath`)return;t===`wreath`&&e.loft([U(.084,-.05,.107,1.625,1.69,.55),U(.08,-.02,.105,1.7,1.7)]);let r=[Ei,[1.742,.064,-.076,.087],[1.772,0,0,.02]];return e.with(x.skin).loft(r.map(e=>V(e,()=>H,0,5)))}function Mi(e,t,n,r){let i=new S().with(x.hair,H),a=ji(i,t);if(a)return a;let o=ki[e],s=Math.min(Math.max(r-.01,.106),.135);return o?(n<1.56?i.loft([U(.094,-.08,.112,n+.02,1.7,.06),U(.084,-.08,.108,1.7,1.705)]):i.loft([U(.08,-.07,.103,1.612,1.69,.7),U(.081,-.07,.105,1.69,1.7)]),i.with(x.accent,H),Ai(i,o,.112,.085,1.69)):e===`hood`?Ai(i.with(x.top,H),n,.124,.112,1.715):e===`long`||e===`fringe`?Ai(i,Math.max(n+.02,1.38),s,.1,e===`fringe`?1.675:1.715):Ai(i,1.592,.112,.085,1.715),e===`bun`&&i.tube([[0,1.7,.1],[0,1.735,.155]],[.034,.03],4),e===`cap`&&i.quad([-.062,1.692,-.085],[.062,1.692,-.085],[.045,1.672,-.172],[-.045,1.672,-.172]),e===`sunhat`&&i.loft([{points:h([0,1.682,.008],.18,.2,6,2)},{points:h([0,1.702,.008],.086,.1,6,2)}]),i}var Ni=[-.034,0,.034];function Pi(e){let t=(e,t,n,r)=>({points:[[-.08,e,.01],[-.066-r,t,-.058],[-.022,n,-.099-r],[.022,n,-.099-r],[.066+r,t,-.058],[.08,e,.01]]}),n=new S().with(x.hair,H);return e===`round`?n.loft([Ni.map(e=>[e,1.56,-.096+Math.abs(e)*.5]),Ni.map(e=>[e,1.602,-.104+Math.abs(e)*.5])].map(e=>({points:e})),!1):e!==`lip`&&n.loft([t(1.622,1.578,1.555,-.006),t(1.66,1.632,1.601,.004)],!1),n.quad([-.03,1.613,-.101],[.03,1.613,-.101],[.02,1.627,-.104],[-.02,1.627,-.104])}function Fi(e){let t=new S().with(x.black,H),[n,r]=e?[1.638,1.67]:[1.665,1.67];for(let e of[-1,1]){let[i,a]=e<0?[-.057,-.008]:[.008,.057];t.quad([a,n,-.103],[i,n,-.103],[i,r,-.103],[a,r,-.103]);let o=[[e*.058,1.662,-.102],[e*.086,1.662,-.005],[e*.086,1.667,-.005],[e*.058,1.667,-.102]];e<0&&o.reverse(),t.quad(o[0],o[1],o[2],o[3])}return t}function Ii(e,t){e.loft(t.map(([e,t,n,r,i])=>({points:h([e,t,n],r,r*1.1,3,2),hold:[i,0,0]})))}function Li(e){let t=new S,n=e?[[.54,.135,.105,0],[1.05,.085,.062,0],[1.36,.125,.058,1],[1.46,.055,.035,1]]:[[.86,.12,.066,0],[1.08,.095,.062,0],[1.36,.135,.062,1],[1.46,.058,.035,1]];t.loft(n.map(([e,t,n,r])=>({points:h([0,e,.004],t,n,5),hold:[r?p.chest:p.hips,0,0]})));let r=C();for(let e of[!1,!0]){let n=e?1:-1,i=(t,n)=>e?n:t;Ii(t,[[n*.09,.88,0,.052,i(p.thighL,p.thighR)],[n*.092,.48,0,.032,i(p.shinL,p.shinR)],...r?[[n*.095,.1,.012,.022,i(p.shinL,p.shinR)]]:[],[n*.095,.03,-.04,r?.024:.032,i(p.footL,p.footR)]]),Ii(t,[[n*.19,1.405,.01,.03,i(p.upperL,p.upperR)],[n*.19,1.13,.012,.023,i(p.foreL,p.foreR)],[n*(r?.176:.185),r?.83:.76,r?-.008:-.02,.017,i(p.handL,p.handR)]])}let i=[p.head,0,0];return t.loft([{points:h([0,1.46,.012],.042,.042,4),hold:i},...r?[{points:h([0,1.57,-.004],.04,.048,4),hold:i}]:[],{points:h([0,1.64,.004],.07,r?.08:.088,4),hold:i},{points:h([0,1.755,.006],.03,.04,4),hold:i}])}var Ri=[[.8,.175,.125,0],[1.1,.165,.115,.6],[1.4,.188,.098,1],[1.49,.07,.066,1]],zi=(e,t)=>[[e,t,.16,0],...Ri.slice(1)],Bi={jacket:Ri,shirt:Ri,coat:zi(.52,.2),dress:zi(.56,.24),midi:zi(.32,.26),puffer:Ri.map(([e,t,n,r])=>[e,t*1.1,n*1.22,r])};function Vi(e,t=`man`,n){return C()?hi(e,t,n):new S().with(x.top).loft(Bi[e].map(([e,t,n,r])=>({points:h([0,e,.004],t,n,5,2.3),hold:[p.hips,p.chest,r]})))}var Hi=(e,t,n,r,i)=>({points:h([e,t,n],r,r*1.1,3,2),hold:[i,0,0]});function Ui(e,t=`man`){if(C())return Si(e,t);let n=new S,[r,i]={trousers:[x.bottom,x.bottom],cropped:[x.bottom,x.bottom],shorts:[x.bottom,x.skin],skirt:[x.bottom,x.skin],tights:[x.bottom,x.bottom],bare:[x.skin,x.skin]}[e],a=e===`trousers`?1.25:1;for(let e of[!1,!0]){let t=e?.09:-.09,[o,s,c]=e?[p.thighR,p.shinR,p.footR]:[p.thighL,p.shinL,p.footL],l=Hi(t,.5,0,.066*a,s);n.with(r).loft([l,Hi(t,.92,0,.1,o)]),n.with(i).loft([Hi(t,.05,.005,.05*a,c),l]),n.with(x.shoe,[c,0,0]),n.loft([{points:h([t,.09,.03],.045,.06,3,2)},{points:h([t,.03,-.19],0,0,3,2)}])}return n}function Wi(e){if(C())return Ti(e);let t=new S,n=e===`thick`?1.3:1;for(let r of[!1,!0]){let i=r?.194:-.194,[a,o,s]=r?[p.upperR,p.foreR,p.handR]:[p.upperL,p.foreL,p.handL],c=Hi(i,1.13,.01,.05*n,o);t.with(e===`none`?x.skin:x.top).loft([c,Hi(i*.97,1.432,.008,.054*n,a)]),t.with(e===`short`||e===`none`?x.skin:x.top),t.loft([Hi(i,.87,0,.04*n,o),c]),t.with(x.skin,[s,0,0]),t.loft([{points:h([i*.96,.73,0],0,0,3,2)},{points:h([i,.88,0],.03,.045,3,2)}])}return t}var Gi=[p.head,0,0];function Ki(){return C()?Di():new S().with(x.skin,Gi).loft([{points:h([0,1.46,.012],.055,.058,5,2),hold:[p.chest,0,0]},{points:h([0,1.56,-.012],.058,.088,5,2)},{points:h([0,1.66,0],.078,.104,5,2)},{points:h([0,1.75,.006],.04,.05,5,2)}])}function qi(e,t=``,n=1.5,r=.11){if(C())return Mi(e,t,n,r);let i=e===`beanie`||e===`cap`||e===`sunhat`,a=new S().with(i?x.accent:e===`hood`?x.top:x.hair,Gi),o=e===`long`||e===`hood`?1.44:e===`bun`?1.56:1.58,s=(e,t,n)=>({points:h([0,0,.008],.083*e,.112*e,6,2).map(([e,,r])=>[e,t+(n-t)*(.12-r)/.224,r])});return a.loft([s(1.03,o,1.705),s(1.06,1.69,1.74),s(0,1.795,1.795)])}var Ji=(e,t)=>{let n=new Map;return(r=!0)=>(n.has(r)||n.set(r,jr(`${e} ${r}`,()=>rt(t(r)))),n.get(r))},Yi=[],W=(e,t,n,r=!0)=>Yi.push({name:e,make:Ji(e,t),...n&&{small:Ji(`small ${e}`,n)},closest:r}),Xi=e=>e===`short`||e===`long`||e===`bun`?d(e):[];function Zi(e){let{data:t}=Yi.find(t=>t.name===e).make(!1),[n,r]=[2,0];for(let e=0;e<t.length;e+=8)t[e+1]&&(n=Math.min(n,t[e+1]),r=Math.max(r,t[e+2]));return[n,r]}var Qi=(e,t,n,r=``)=>W(e,n,()=>qi(t,r,...Zi(e)));for(let[e,t]of[[``,`man`],[`-w`,`woman`]]){for(let n of[`jacket`,`shirt`,`coat`,`dress`,`puffer`])W(n+e,e=>ht(n,e,t),()=>Vi(n,t,Zi(n+e)[0]));for(let n of[`trousers`,`shorts`,`tights`,`bare`])W(n+e,e=>ft(n,e,t),()=>Ui(n,t));for(let n of[`long`,`thick`,`short`])W(n+e,e=>vt(n,e,t),()=>Wi(n))}W(`midi`,e=>ht(`midi`,e,`woman`),()=>Vi(`midi`,`woman`,Zi(`midi`)[0]));for(let e of[`skirt`,`cropped`])W(e,t=>ft(e,t,`woman`),()=>Ui(e,`woman`));W(`none`,e=>vt(`none`,e,`woman`),()=>Wi(`none`)),W(`head`,mt,Ki);for(let e=1;e<(le()===`measured`?bt:_t.length);e++)W(`head-${e}`,t=>mt(t,e),Ki);for(let e of[`short`,`long`,`bun`,`fringe`,`beanie`,`cap`,`hood`,`sunhat`]){Qi(`hair-${e}`,e,t=>St(e,t),Xi(e)[0]);let t=le()===`measured`?Ge[e]:0,n=e===`short`||e===`long`||e===`bun`?d(e).length:t??0;for(let t=1;t<n;t++)Qi(`hair-${e}-${t}`,e,n=>St(e,n,t),Xi(e)[t])}if(le()===`measured`)for(let[e,t]of Object.entries(Ve))t.forEach((t,n)=>{let r=e;Qi(`hair-${r}-${d(r).length+n}`,r,e=>Xe(t,e),t)});if(le()===`measured`)for(let{name:e,face:t,kind:n}of Fe)W(e,e=>qe(t,n,e),()=>Pi(n));for(let[e,t]of[[`glasses`,!1],[`sunglasses`,!0]])W(e,e=>ui(t,e),le()===`measured`?()=>Fi(t):void 0);for(let[e,t]of Object.entries(Zr))e===`backpack`?W(e,ii):e===`satchel`?W(e,ai):W(e,e=>t(e!==!1),void 0,!1);for(let[e,t]of[[`man`,``],[`woman`,`-w`]])for(let n of[`light`,`over`,`padded`]){let r=(n===`light`?``:`-${n}`)+t;r&&(W(`backpack${r}`,t=>ii(t,{sex:e,under:n})),W(`satchel${r}`,t=>ai(t,{sex:e,under:n})))}for(let e of[`shade`,`shade-skirt`])W(e,()=>Li(e!==`shade`),void 0,!1);for(let[e,t]of[[``,`man`],[`-w`,`woman`]]){for(let n of[`collar`,`tucked`])W(`shirt-${n}${e}`,e=>ht(`shirt`,e,t,n),()=>Vi(`shirt`,t,Zi(`shirt-${n}${e}`)[0]));for(let n of[`slim`,`wide`])W(`trousers-${n}${e}`,e=>ft(`trousers`,e,t,n),()=>Ui(`trousers`,t))}if(le()===`measured`)for(let[e,t]of[[``,`man`],[`-w`,`woman`]])for(let[n,r]of[[`shirt`,`knit`],[`shirt`,`hood`],[`jacket`,`lapel`],[`jacket`,`hood`],[`coat`,`hood`]])W(`${n}-${r}${e}`,e=>ht(n,e,t,r),()=>Vi(n,t,Zi(`${n}-${r}${e}`)[0]));var $i=Yi,ea=class{library;ids=new Map;near=new Map;constructor(e){this.library=e;for(let e of $i)this.add(e)}add({name:e,make:t,small:n,closest:r}){let{library:i}=this,a=i.add(t(!0));this.ids.set(e,a);let o=i.add(t(!1));n?i.add(n()):i.pieces.push(i.pieces[o]),r&&this.near.set(a,i.add(t(`closest`)))}id(e){let t=this.ids.get(e);if(t===void 0)throw Error(`nobody made a ${e}`);return t}worn(e,t){let n=na(e,t);return this.ids.get(n)??this.id(t)}womans(e){return this.ids.get(`${e}-w`)??this.id(e)}closest(){let e=new Uint16Array(this.library.pieces.length);for(let[t,n]of this.near)e[t]=n;return e}small(){let e=new Uint8Array(this.library.pieces.length),t=/^(dog|backpack.*|shopping|suitcase|pram|wheelchair|umbrella)$/;for(let[n,r]of this.ids)e[r]=+!t.test(n);return e}get size(){return this.library.pieces.length}},ta=({pieces:e,worn:t})=>e.includes(`puffer`)?`-padded`:/jacket|coat/.test(e.join())||t===`knit`||t===`hood`?`-over`:``;function na(e,t){if(t===`head`)return`head-${e.face??0}`;if(t.startsWith(`hair-`))return`${t}-${e.style??0}`;let n=t===`backpack`||t===`satchel`,r=t===`jacket`||t===`coat`?e.over:``,i=t===`shirt`?e.worn:t===`trousers`?e.fit:r;return t+(i?`-${i}`:``)+(n?ta(e):``)+(e.woman?`-w`:``)}var ra=new Set([`dress`,`midi`,`coat`]);function ia(e,t,n){let r=$e(t?[[`long`,5],[`fringe`,2],[`bun`,2],[`short`,1]]:[[`short`,9],[`cap`,.8],[`fringe`,.4]],n(10));if(e===`winter`)return{cut:$e([[`puffer`,4],[`coat`,4],[`jacket`,2]],n(11)),arms:`thick`,legs:`trousers`,hair:$e([[r,5],[`beanie`,4],[`hood`,1.4]],n(12))};if(e===`summer`){let e=n(12)<.08?t?`sunhat`:`cap`:r;if(n(11)>.93)return{cut:`jacket`,arms:`long`,legs:`trousers`,hair:e};let i=n(14)<.2?`long`:t&&n(14)>.62?`none`:`short`,a=!t||n(11)>.3?`shirt`:n(11)<.11?`midi`:`dress`;if(a!==`shirt`)return{cut:a,arms:i,legs:`bare`,hair:e};let o=n(13);return{cut:a,arms:i,legs:t?o<.17?`shorts`:o<.33?`skirt`:o<.62?`cropped`:`trousers`:o<.36?`shorts`:`trousers`,hair:e}}if(t&&n(11)<.12)return{cut:`dress`,arms:`long`,legs:`tights`,hair:r};let i=$e([[`jacket`,5],[`coat`,e===`autumn`?2.4:1.2],[`shirt`,2],[`puffer`,e===`autumn`?1.4:.6]],n(11));return{cut:i,arms:i===`puffer`?`thick`:`long`,legs:`trousers`,hair:r}}var aa={jacket:Qn,coat:Qn,puffer:$n,shirt:Yn,dress:Zn,midi:Zn},oa=new Set([`push`,`wheels`,`photo`,`pockets`,`folded`,`behind`]);function sa(e,t,n){let r=e=>n.pieces.push(e);if(e.arms===`handRight`)n.right=M(`hand`);else if(e.arms===`handLeft`)n.left=M(`hand`);else if(e.arms){let t=M(e.arms);oa.has(e.arms)?n.right=n.left=t:e.arms===`phone`?n.right=t:n.left=t}if(e.arms===`phone`&&r(`phone`),e.arms===`photo`&&r(t(30)<.5?`phone`:`camera`),e.seated||e.kind===`pram`||e.kind===`wheelchair`)return;let i=t(31);if(i<.17?r(`backpack`):i<.42&&r(`satchel`),e.doing===`stand`&&!e.loop&&!e.arms&&n.gloves!==void 0&&t(32)<.45&&(n.right=n.left=M(`pockets`)),e.arms||!e.loop)return;let a=t(32);a<(e.place===`shop`?.26:.07)?(r(`shopping`),n.colours[7]=z(sr,e.seed,59),n.left=M(`carry`)):a>.965?(r(`suitcase`),n.left=M(`pull`)):a>.87?(r(`phone`),n.right=M(`phone`)):i<.42&&t(33)<.36?(n.right=M(`strap`),i<.17&&t(33)<.2&&(n.left=n.right)):a>.87-(n.gloves===void 0?.2:.46)&&(n.right=n.left=M(`pockets`));let o=t(34);n.left<0&&o<.62&&(n.left=M(`calm`)),n.right<0&&(o<.42||o>.85)&&(n.right=M(`calm`))}function ca(e){let t=Qe([2760987,9071173,0xc7a473,1578522,0xd8d0c2,5980208],e(1));return{scale:k(.5,1.1,e(2)),girth:k(.85,1.15,e(3)),head:1,colours:[t,t,t,t,t,t,t,8004384],pieces:[`dog`],umbrella:9,right:-1,left:-1,shade:null,picture:`dog`}}function la(e,t){(e.cut===`midi`||e.cut===`dress`&&t<.5)&&(e.cut=`shirt`),(e.legs===`skirt`||e.legs===`bare`&&e.cut===`shirt`)&&(e.legs=`shorts`),e.legs===`cropped`&&(e.legs=`trousers`),e.arms===`none`&&(e.arms=`short`)}function ua(e,t,n,r){let[i,a]=[r(41),r(42)],o=e.arms===`none`,s=n?.1:o?0:t?.16:e.arms===`long`?.5:.34,c=n||e.legs===`shorts`?0:t?.24:.13,l=i<s?`collar`:i>1-c?`tucked`:``,u=a<(n?.25:t?.52:.42)?`slim`:a>(t?.8:.9)?`wide`:``;return{worn:e.cut===`shirt`?l:``,fit:u}}var da=({cut:e,arms:t})=>C()&&(e===`jacket`||e===`coat`)?`thick`:t,fa=(e,t)=>e===`tights`?ir:t===`summer`?rr:nr;function pa(e,t){let n=t=>O(e.seed,40+t);if(e.kind===`dog`)return ca(n);let r=n(1)<.52,i=e.kind===`child`,a=ia(t,r,n);i&&a.cut===`coat`&&(a.cut=`jacket`),i&&la(a,n(24)),e.seated&&e.doing!==`dine`&&((a.cut===`dress`||a.cut===`midi`)&&(a.cut=`shirt`),(a.legs===`bare`||a.legs===`skirt`)&&(a.legs=i?`shorts`:`cropped`));let{height:o,build:s,girth:c,head:l,old:u,faces:d}=Sr(n,r,i,n(2)),f=mr(e.seed,47,t===`summer`?.6*n(67):0),p=(mr(e.seed,47)>>8)%256<126,m=ue[i?`child`:r?`woman`:u?`oldMan`:`man`],h=C()?Dr(a,{woman:r,child:i,old:u},n(41),n(42)):ua(a,r,i,n);h.legs&&(a.legs=h.legs);let ne=t===`summer`&&a.cut===`shirt`?Xn:aa[a.cut],re=z(h.dyes??ne,e.seed,48),ie=hr(e.seed,43,u||!i&&n(2)>.72&&n(27)<.4,p),g=C()?ee(a.hair,{woman:r,child:i,age:n(2),dark:p,padded:a.cut===`puffer`},n(26),n(29)):{hair:a.hair,style:a.hair===`short`?Qe(m,n(26)):Math.floor(n(26)*4)},_={scale:o/1.77,girth:c,head:l,build:s,woman:r&&!i,face:Qe(d,n(25)),style:g.style,...`thin`in g&&g.thin?{thin:g.thin}:{},colours:[f,C()&&i&&!p?te(ie,.55*n(27)):ie,re,z(fa(a.legs,t),e.seed,49),z(ar,e.seed,56),z(t===`winter`?tr:er,e.seed,57),z(or,e.seed,58),z(cr,e.seed,59)],worn:h.worn,fit:h.fit,over:h.over,pieces:[a.cut,a.legs,da(a),`head`,`hair-${g.hair}`],umbrella:i||e.seated?9:.08+n(20)*(e.kind===`adult`?.75:1.4),right:-1,left:-1,shade:ra.has(a.cut)||a.legs===`skirt`?`shade-skirt`:`shade`,picture:``,...t===`winter`&&{gloves:n(36)<.7}},ae=C()&&!r&&!i&&He(_.face,O(e.seed,30));ae&&_.pieces.push(ae);let v=n(28);return!i&&v<(t===`summer`?.2:.06)?_.pieces.push(`sunglasses`):!i&&v>(u?.45:.83)&&_.pieces.push(`glasses`),(e.kind===`pram`||e.kind===`wheelchair`)&&_.pieces.push(e.kind),sa(e,n,_),_.picture=ma(e,a,g.hair,i),_}function ma(e,t,n,r){if(e.kind!==`adult`&&e.kind!==`child`)return e.kind;let i=t.cut===`dress`||t.cut===`midi`,a=t.cut===`shirt`||i,o=n===`long`||n===`fringe`;if(e.seated)return a?`sitLight`:`sitWarm`;if(!e.loop)return a?o?`talkLight`:`talkLightMan`:`talkWarm`;if(i)return`dress`;let s=t.legs===`shorts`||t.legs===`skirt`;return a&&s?o?`shortsWoman`:`shorts`:r?`child`:a?o?`shirt`:`shirtMan`:t.cut===`coat`?`coat`:t.cut===`puffer`?`puffer`:o?`jacketWoman`:`jacket`}var{nape:G}=Je,K=e=>e.toFixed(4),ha=Object.values(Ae),ga=e=>ha.map((t,n)=>(n<ha.length-1?`kind == ${n+1} ? `:``)+K(e(t))).join(` : `),_a=`
 
float earMark(vec2 lock, vec3 r) { return abs(r.x) > 0.058 && r.z > -0.05 ? lock.x : 0.0; }
 
float bareEar(vec2 lock, vec3 r) { return smoothstep(0.979, 0.997, earMark(lock, r)); }
float bell_(float v, float at, float wide) { v = (v - at) / wide; return exp(-v * v); }
 
float scalpHere(vec2 lock, vec3 r) {
	float ear = earMark(lock, r);
	
	float nape = bell_(abs(r.x), ${K(G.side)}, ${K(G.wide)}) * smoothstep(${K(G.back[0])}, ${K(G.back[1])}, r.z) * (1.0 - smoothstep(${K(G.up[0])}, ${K(G.up[1])}, r.y));
	float field = lock.y / max(1.0 - ear, 0.04);
	
	if (abs(r.x) > 0.055 && r.z > -0.05 && r.z < 0.034) return min(field + 0.15, 0.5 + (r.y - 1.664 - 1.7 * max(-0.012 - r.z, 0.0)) / ${K(T.field)});
	return min(field + ${K(G.much)} * nape, 1.0);
}
int thinKind() { return (vCode / ${u}) % 8; }
 
float leftOf(float scalp, vec3 r, int kind) {
	float inside = (scalp - 0.5) * ${K(T.field)}, front = ${ga(e=>e.front)}, crown = ${ga(e=>e.crown)};
	float rim = ${K(T.rim)} - 0.012 * smoothstep(0.03, 0.09, r.z) - 0.03 * (1.0 - smoothstep(-0.04, 0.02, r.z));
	float wavers = 0.007 * sin(r.x * 78.0 + 1.0) + 0.004 * sin(r.x * 171.0 + r.z * 60.0);
	if (front > 0.1) return min(inside, (rim + wavers - r.y) * 0.75);
	float ahead = 1.0 - smoothstep(-0.03, 0.03, r.z), aside = (abs(r.x) - 0.05) / 0.02;
	float temple = exp(-aside * aside) * ahead * smoothstep(1.665, 1.71, r.y);
	float line = inside - front * ahead - (${ga(e=>e.temples)}) * temple;
	float spot = length(vec3(r.x, (r.y - ${K(T.crown[1])}) * 0.7, r.z - ${K(T.crown[2])})) - crown;
	return crown > 0.0 ? min(line, spot) : line;
}
 
vec3 clipped(vec3 c, vec3 r, vec3 hair, float inside, float much, bool man, float px) {
	float near = 1.0 - smoothstep(0.0005, 0.0016, px);
	float uneven = 0.008 * (flesh3(r * 90.0 + vSeed * 30.0) - 0.5) + 0.004 * (flesh3(r * 420.0) - 0.5);
	float burn = min(min(r.z + 0.04, 1.2 * (r.y - 1.645)), min(4.0 * (-0.011 - r.z), 0.4 * (abs(r.x) - 0.052)));
	float grows = max(smoothstep(-0.007, 0.014, inside + uneven), man ? 0.7 * smoothstep(-0.004, 0.01, min(burn, r.y > ${K(T.rim-.03)} && inside < 0.0 && much < 0.5 ? 1.3 * (${K(T.rim)} - r.y) : burn) + uneven) : 0.0);
	if (grows <= 0.0) return c;
	float dots = mix(0.5, smoothstep(0.3, 0.7, flesh3(r * vec3(1700.0, 1100.0, 1700.0))), near);
	float full = clamp(much * grows * (0.7 + 0.6 * dots), 0.0, 0.95);
	gloss = mix(gloss, 0.7, full);
	fleshy *= 1.0 - 0.8 * full;
	return mix(c, hair * (0.8 + 0.4 * dots) + 0.003, full);
}
 
vec3 pepper(vec3 hair, vec3 r, float px) {
	float light = dot(hair, vec3(0.3333)), most = max(max(hair.r, hair.g), hair.b);
	float grey = smoothstep(0.42, 0.2, (most - min(min(hair.r, hair.g), hair.b)) / max(most, 1e-4)) * smoothstep(0.05, 0.09, light);
	if (grey <= 0.0) return hair;
	
	
	bool layer = (vCode / ${D.under}) % 2 == 1;
	float own = 0.55 + (layer ? 0.0 : 0.12 * (fract(float(vCode / ${Ce.tone}) * 0.61803 + vSeed * 9.1) - 0.5));
	float sides = smoothstep(0.045, 0.068, abs(r.x)) * smoothstep(0.05, 0.0, r.z);
	float white = smoothstep(0.15, 0.75, own + 0.45 * sides + 1.2 * (light - 0.3));
	return hair * mix(1.0, mix(0.45, 1.18, white), grey);
}
vec3 scalpPaint(vec3 c, vec3 r, vec3 hair, float scalp, bool man, float px) {
	int kind = thinKind();
	if (kind == 0) return rooted(c, r, hair, scalp, man ? 0.72 : 0.2, px);
	float inside = leftOf(scalp, r, kind);
	if (kind > 2) return clipped(c, r, hair, inside, ${ga(e=>e.roots)}, man, px);
	
	
	c = mix(c, min(c, c * clamp(hair * 3.0 + 0.12, 0.0, 1.0)), smoothstep(0.003, 0.016, inside));
	hair *= 1.0 + 0.4 * smoothstep(0.08, 0.35, hair.g);
	return mix(c, rooted(c, r, hair, (inside - (kind == 1 ? 0.004 : 0.01)) / ${K(T.field)} + 0.5, 0.0, px), kind == 1 ? 0.95 : mix(0.95, 0.75, smoothstep(1.71, 1.75, r.y)));
}
`,q=e=>Le[e].toFixed(4),va=`
 
vec2 beardField(vec2 side, float z) {
	float back = clamp(((side.x - 0.026) / 0.038 + (z + 0.082) / 0.056) * 0.5, 0.0, 1.0);
	float top = mix(1.587, 1.648, pow(back, 1.25));
	float low = 1.512 + 0.05 * smoothstep(-0.075, -0.012, z);
	vec2 bare = (side - vec2(0.021, 1.562)) / 0.006;
	float jaw = smoothstep(top + 0.01, top - 0.022, side.y) * smoothstep(low - 0.009, low + 0.016, side.y)
		* smoothstep(0.004, -0.012, z + 0.2 * (side.y - 1.6)) * (1.0 - 0.26 * exp(-dot(bare, bare)));
	float arch = 1.6065 - 0.32 * side.x;
	float lip = smoothstep(arch + 0.0015, arch - 0.004, side.y) * smoothstep(1.581, 1.586, side.y)
		* smoothstep(0.034, 0.025, side.x) * smoothstep(-0.05, -0.07, z) * mix(0.7, 1.0, smoothstep(0.0, 0.004, side.x));
	return vec2(jaw, lip);
}
 
vec3 beardHair(vec3 hair, vec3 r) {
	float own = fract(vSeed * 53.7);
	vec3 c = hair * mix(vec3(1.0), vec3(1.28, 0.98, 0.76), 0.8 * own) + 0.004;
	float chin = exp(-pow((r.y - 1.54) / 0.028, 2.0)) * smoothstep(0.05, 0.02, abs(r.x));
	float grey = smoothstep(0.62, 0.95, own) * chin * (0.55 + 0.6 * cityNoise(vec2(atan(r.x, -r.z) * 60.0, r.y * 45.0)));
	return mix(c, vec3(dot(c, vec3(0.33))) * 1.2 + 0.13, clamp(grey, 0.0, 0.8));
}
 
vec3 shaved(vec3 c, vec3 hair, float at, float much) {
	
	much *= 1.0 - 0.85 * smoothstep(0.1, 0.3, dot(hair, vec3(0.33)));
	return mix(c, mix(c * vec3(0.84, 0.86, 0.9), min(hair, c), 0.16), at * at * much);
}
vec3 beardPaint(vec3 c, vec3 r, vec3 hair, float lips, float px) {
	float kind = fract(vSeed * 7.31);
	vec2 side = vec2(abs(r.x), r.y);
	
	float strays = 0.007 * (cityNoise(vec2(r.z * 95.0 + vSeed * 40.0, side.y * 60.0)) - 0.5) + 0.005 * (cityNoise(vec2(r.z * 420.0, side.y * 260.0)) - 0.5);
	vec2 field = beardField(side + vec2(0.0, side.x > 0.026 ? strays : 0.0), r.z);
	float at = max(field.x, field.y);
	
	float corner = 0.52 * smoothstep(0.005, 0.021, side.x);
	
	corner += 0.42 * smoothstep(0.006, 0.002, side.x) * smoothstep(1.5795, 1.5835, side.y);
	if (lips > 0.0 && vLock.x > 0.0) lips *= smoothstep(0.3 + corner, 0.55 + corner, vLock.x);
	
	float rim = 1.562 + 0.011 * pow(side.x / 0.016, 2.0);
	if (vLock.x > 0.0) lips *= smoothstep(rim - 0.0008, rim + 0.0008, side.y + 0.0012 * (cityNoise(r.xy * 900.0) - 0.5));
	
	float bare_ = (1.0 - smoothstep(0.4, 0.85, lips)) * (1.0 - thinHere);
	if (at * bare_ <= 0.0) return c;
	
	if (kind >= ${q(5)}) {
		c = shaved(c, hair, at * bare_, 0.55);
		at = kind >= ${q(6)} ? field.y : at * smoothstep(0.036, 0.028, side.x + 0.5 * max(1.545 - side.y, 0.0));
	}
	at *= bare_;
	hair = beardHair(hair, r);
	
	vec2 way = vec2(atan(r.x, -r.z) * 0.085, r.y - 0.6 * r.z);
	way.x += 0.0012 * (cityNoise(way * vec2(500.0, 260.0)) - 0.5);
	float single = strands(vec2(way.x * 1700.0, way.y * 330.0), px * 1100.0);
	float loose = strands(vec2(way.x * 560.0 + 7.0, way.y * 170.0), px * 560.0);
	float tufts = strands(vec2(way.x * 230.0, way.y * 75.0 + 3.0), px * 230.0);
	float patch_ = flesh3(r * vec3(70.0, 55.0, 70.0) + vSeed * 31.0) - 0.5;
	vec3 under = c * vec3(0.8, 0.83, 0.88);
	if (kind < ${q(2)}) {
		float much = kind < ${q(1)} ? 0.2 + 0.8 * kind : 0.62;
		return shaved(c, hair, at, much * (0.85 + 0.5 * patch_ + 0.35 * single));
	}
	if (kind < ${q(3)}) {
		float days = smoothstep(${q(2)}, ${q(3)}, kind);
		
		float near = 1.0 - smoothstep(0.0005, 0.0016, px);
		float dots = mix(0.5, smoothstep(0.36, 0.7, flesh3(r * vec3(1900.0, 1300.0, 1900.0))), near);
		float edge = smoothstep(0.0, 0.75, at + 0.5 * patch_ * (1.0 - at));
		float full = clamp(edge * mix(0.3, 0.62, days) * (0.72 + 0.56 * dots) + 0.35 * days * single * edge, 0.0, 0.92);
		full *= 1.0 - 0.45 * smoothstep(0.12, 0.4, hair.g);
		standsOut += 0.0002 * full * dots;
		gloss = mix(gloss, 0.74, full);
		fleshy *= 1.0 - 0.6 * full;
		return mix(mix(c, min(under, c), 0.5 * edge), hair * 0.85 + 0.006, full);
	}
	
	
	float away = smoothstep(0.0008, 0.0024, px);
	float cheek = smoothstep(1.572, 1.634, side.y) * smoothstep(0.03, 0.052, side.x);
	float close = mix(0.997, 0.9, away) * (1.0 - (kind < ${q(4)} ? 0.62 : 0.4) * cheek);
	float full = smoothstep(0.08, mix(0.6, 1.05, max(away, cheek)), at + 0.3 * patch_ + (1.1 * single + 0.7 * loose + 0.6 * tufts) * (1.25 - at)) * smoothstep(0.0, mix(0.16, 0.5, away), at);
	standsOut += full * (0.0014 * tufts + 0.0007 * loose + 0.0004 * single);
	gloss = mix(gloss, 0.97, full);
	fleshy *= 1.0 - full;
	
	float thin = (1.0 - smoothstep(0.25, 0.85, at)) * smoothstep(0.034, 0.048, side.x);
	full *= mix(1.0, mix(smoothstep(0.45, 0.8, single + 0.4 * loose), 0.4, away) * smoothstep(0.0, 0.45, at), thin);
	return mix(c, hair * (0.82 + 0.16 * smoothstep(0.1, 0.4, hair.g) + 0.5 * single + 0.6 * loose + 0.7 * tufts) + 0.003, close * full);
}
`,ya=`
	if (isBeard()) {
		reflectedLight.directDiffuse *= 0.68;
		reflectedLight.directSpecular *= 0.3;
	}
`,J=e=>e.toFixed(5),ba=e=>`(vCode / ${e}) % 2 == 1`,xa={man:[1.529,.84],woman:[1.539,.87],child:[1.544,.73]},Y={middle:.017,wide:.076,long:.1,fuller:.08,high:.2},Sa=Y.middle-Y.long,Ca=.043,wa=.06,Ta=`
float tellCloth(float light, float child, float up) { return light + 0.25 * child + clamp(up, -0.11, 0.11); }
`,Ea=`
 
float chinSky(float x, float y, float z, float low, float steep) {
	
	float size = max(length(vec2(x, z - ${J(Ca)})), 0.001);
	float dx = x / size, dz = (z - ${J(Ca)}) / size;
	float px = x / ${J(Y.wide)}, pz = (z - ${J(Y.middle)}) / ${J(Y.long)};
	float qx = dx / ${J(Y.wide)}, qz = dz / ${J(Y.long)};
	float a = qx * qx + qz * qz, b = px * qx + pz * qz, c = px * px + pz * pz - 1.0;
	float far = max((sqrt(max(b * b - a * c, 0.0)) - b) / a, 0.0);
	float up = low + steep * max(z + dz * far - (${J(Sa)}), 0.0) - y;
	
	float high = atan(max(up, 0.0) + 0.0127, far + 0.0127);
	return 0.92 * (high + sin(high) * cos(high)) * 0.63662;
}
 
float chinDeep(float x, float y, float z, float sx, float sy, float sz, float low, float steep) {
	float up = low + steep * (z - (${J(Sa)})) - y;
	float rises = max(sy - steep * sz, 0.05), far = max(up, 0.0) / rises;
	float px = (x + sx * far) / ${J(Y.wide)}, pz = (z + sz * far - (${J(Y.middle)})) / ${J(Y.long)};
	float qx = sx / ${J(Y.wide)}, qz = sz / ${J(Y.long)};
	
	float on = clamp(-(px * qx + pz * qz) / max(qx * qx + qz * qz, 0.0001), 0.0, ${J(Y.high)} / rises);
	float wide = 1.0 + min(${J(Y.fuller/.03)} * on * rises, ${J(Y.fuller)});
	return (wide - length(vec2(px + qx * on, pz + qz * on))) * ${J(Y.wide)};
}
 
float neckHere(float x, float y, float z, float told, float low, float steep) {
	float edge = low + 0.55 * steep * max(z - (${J(Sa)}), 0.0);
	float side = smoothstep(-0.07, -0.045, z);
	float goes = smoothstep(mix(0.35, 0.12, side), mix(0.75, 0.35, side), told / ${J(fe)})
		* smoothstep(0.78, 0.86, length(vec2(x / ${J(wa)}, (z - ${J(Y.middle)}) / ${J(Y.long)})));
	return smoothstep(edge + mix(0.007, 0.0, side), edge - mix(0.003, 0.008, side), y) * (1.0 - goes);
}
 
float aroundNeck(float x, float y, float z) {
	return smoothstep(0.17, 0.125, length(vec2(x, z - 0.014))) * smoothstep(1.36, 1.39, y);
}
 
float childHere(float told) { return step(0.125, told - step(0.5, told)); }
float movedUp(float told) { return told - step(0.5, told) - 0.25 * childHere(told); }
 
vec3 chinSpot;
float chinNeck = 0.0;
vec2 chinJaw;
void underChin(bool shirt) {
	
	
	float up = length(vLock.zw);
	float told = smoothstep(0.25, 0.4, up) * smoothstep(1.75, 1.6, up);
	if (shirt && told <= 0.0) return;
	chinSpot = vRest;
	if (told > 0.5) chinSpot += shirt ? vec3(vLock.x, movedUp(vLimb.z), vLock.y) : vec3(vLimb.y, vLimb.x, vLimb.z);
	bool child = shirt ? childHere(vLimb.z) > 0.5 : ${ba(b.child)};
	bool man = shirt ? !(${ba(We.woman)}) : ${ba(b.man)};
	chinJaw = child ? vec2(${xa.child.map(J)}) : man ? vec2(${xa.man.map(J)}) : vec2(${xa.woman.map(J)});
	chinNeck = neckHere(vRest.x, vRest.y, vRest.z, shirt ? 0.0 : vLock.y, chinJaw.x, chinJaw.y)
		* aroundNeck(vRest.x, vRest.y, vRest.z);
	if (chinNeck <= 0.0) return;
	
	skyHere = min(skyHere, mix(1.0, 0.42 + 0.58 * chinSky(chinSpot.x, chinSpot.y, chinSpot.z, chinJaw.x, chinJaw.y), chinNeck));
	chinNeck *= told;
}
 
vec3 pastChin(vec3 toSun) {
	if (chinNeck <= 0.0) return vec3(1.0);
	
	float up = length(vLock.zw);
	vec2 ahead = vLock.zw / up;
	up -= 1.0;
	float level = sqrt(max(1.0 - up * up, 0.0)), along = dot(toSun.xz, ahead);
	vec3 sun = vec3(dot(toSun.xz, vec2(-ahead.y, ahead.x)), toSun.y * level - along * up, -(along * level + toSun.y * up));
	float deep = chinDeep(chinSpot.x, chinSpot.y, chinSpot.z, sun.x, sun.y, sun.z, chinJaw.x, chinJaw.y);
	return 1.0 - chinNeck * smoothstep(vec3(-0.0008, -0.0012, -0.0013), vec3(0.0056, 0.005, 0.0048), vec3(deep));
}
`,Da=`
	#if NUM_DIR_LIGHTS > 0
		if (chinNeck > 0.0 && fleshy < 0.5) {
			float past = pastChin((vec4(directLight.direction, 0.0) * viewMatrix).xyz).g;
			reflectedLight.directDiffuse = max(reflectedLight.directDiffuse
				- (1.0 - past) * max(dot(normal, directLight.direction), 0.0) * directLight.color * cityLit
				* mix(1.0, skyHere, 0.35) * BRDF_Lambert(diffuseColor.rgb), vec3(0.0));
			reflectedLight.directSpecular *= past;
		}
	#endif
`,X=e=>`${Be.indexOf(e)}.0`,Oa=([e,t])=>`vec2(${e}, ${(t-e).toFixed(4)})`,ka=`
uniform highp sampler2DArray uFolds;
 
bool sleeveHere() { return vLimb.x > 0.5 && vLimb.x < 1.5 && (vCode / 4) % 2 == 0 && (vPaint < 2.5 || vPaint > 3.9); }
bool trouserHere() { return vPaint > 2.5 && vPaint < 3.9 && vLimb.x > 1.0 && vCode < 4; }
 
vec2 offMiddle(vec3 r, bool arm, bool leg) {
	float side = r.x < 0.0 ? -1.0 : 1.0;
	if (arm) {
		float x = r.y > 1.15 ? 0.183 + (1.43 - r.y) * 0.028 : 0.191 + (1.15 - r.y) * 0.012;
		return vec2(r.x * side - x, r.z - 0.013 + 0.05 * max(1.12 - r.y, 0.0));
	}
	if (leg) return vec2(r.x * side - 0.09, r.z);
	
	return vec2(fract(vSeed * 17.3) < 0.5 ? r.x : -r.x, r.z - 0.006);
}
vec4 foldLayer(float layer, vec2 at, vec2 along, vec2 up) {
	return (textureGrad(uFolds, vec3(at, layer), along, up) * 255.0 - 128.0) / 127.0;
}
 
float foldsAt(vec3 r, out float hollow) {
	bool arm = sleeveHere(), leg = trouserHere();
	vec2 off = offMiddle(r, arm, leg);
	vec2 offX = dFdx(off), offY = dFdy(off);
	vec2 rise = vec2(dFdx(r.y), dFdy(r.y));
	float wide = max(dot(off, off), 1e-4);
	
	vec2 turns = vec2(off.x * offX.y - off.y * offX.x, off.x * offY.y - off.y * offY.x) / (wide * 6.28318531);
	vec2 reach = arm ? ${Oa(ke.arm)} : leg ? ${Oa(ke.leg)} : ${Oa(ke.trunk)};
	vec2 at = vec2(atan(off.x, -off.y) / 6.28318531, clamp((r.y - reach.x) / reach.y, 0.003, 0.997));
	vec2 along = vec2(turns.x, rise.x / reach.y), up = vec2(turns.y, rise.y / reach.y);
	float other = step(0.5, fract(vSeed * 37.7 + (r.x < 0.0 ? 0.5 : 0.0)));
	float straight, bent, bend = smoothstep(0.08, 0.75, vLimb.y);
	if (arm) {
		straight = mix(${X(`sleeveA`)}, ${X(`sleeveB`)}, other);
		bent = mix(${X(`sleeveBentA`)}, ${X(`sleeveBentB`)}, other);
	} else if (leg) {
		straight = mix(${X(`legA`)}, ${X(`legB`)}, other);
		bent = mix(${X(`legBentA`)}, ${X(`legBentB`)}, other);
	} else {
		bool heavy = vPaint > 11.5 || vLimb.z < 0.5;
		straight = heavy ? ${X(`jacketA`)} : vCode % 2 == 1 ? ${X(`shirtB`)} : ${X(`shirtA`)};
		bent = heavy ? ${X(`jacketBent`)} : ${X(`shirtBent`)};
		bend = smoothstep(0.004, 0.06, vLimb.y);
	}
	vec4 fold = mix(foldLayer(straight, at, along, up), foldLayer(bent, at, along, up), bend);
	
	float much = (vCode / 32) % 2 == 1 ? 0.35 : 1.0;
	much *= 0.75 + 0.5 * fract(vSeed * 3.3);
	
	if (!arm && !leg) much *= smoothstep(0.86, 0.96, r.y + ((vCode / 2) % 2 == 1 ? 0.0 : 0.2));
	if (leg) much *= smoothstep(0.95, 0.86, r.y);
	hollow = fold.a * much;
	
	vec2 change = fold.gb * vec2(${xe}, ${Ue}) * much * 1.35;
	foldLean = vec2(dot(change, along), dot(change, up));
	return fold.r * ${Ie} * much;
}
`,Aa=.03,ja=`
${ka}
float seam(float d, float wide) { return 1.0 - smoothstep(wide * 0.4, wide, abs(d)); }
 
float stitched(float d, float along, float near) {
	return near * max(seam(d, 0.0012), seam(d - 0.005, 0.0012)) * (0.45 + 0.55 * step(0.35, fract(along * 260.0)));
}
 
float printed(vec2 q, float which) {
	if (max(abs(q.x), abs(q.y)) > 1.0) return 0.0;
	if (which < 0.45) {
		
		float line = floor((q.y + 1.0) * 1.25);
		vec2 letter = vec2((q.x + 1.0) * (5.0 + 3.0 * line), fract((q.y + 1.0) * 1.25));
		float own = cityHash(vec2(floor(letter.x), line + floor(which * 90.0)));
		float stem = step(0.18, fract(letter.x)) * step(fract(letter.x), 0.42);
		float bar = step(abs(letter.y - 0.25 - 0.5 * own), 0.1) * step(0.18, fract(letter.x)) * step(fract(letter.x), 0.85);
		return max(stem, bar) * step(0.14, letter.y) * step(letter.y, 0.88) * step(0.12, own);
	}
	float d = length(q * vec2(1.0, 0.8));
	
	if (which < 0.75) return step(abs(q.x), 0.3 + 0.25 * floor((q.y + 1.0) * 1.5)) * step(0.3, fract((q.y + 1.0) * 1.5));
	return step(d, 0.8) * (1.0 - step(abs(q.x + 0.3 * q.y), 0.12)) * (1.0 - step(abs(d - 0.55), 0.05));
}
 
vec3 bagPrint(vec3 paper, vec3 r) {
	vec2 q = vec2(r.z, r.y - 0.5) / vec2(0.1, 0.085);
	float ink = printed(q, fract(vSeed * 71.3)) * step(0.03, abs(r.x + 0.205));
	bool pale = dot(paper, vec3(0.33)) > 0.2;
	vec3 dye = pale ? mix(vec3(0.03), vec3(0.42, 0.03, 0.05), step(0.5, fract(vSeed * 37.1))) : vec3(0.7);
	return mix(paper, dye, 0.9 * ink);
}
 
vec3 patterned(vec3 cloth, vec3 r, vec3 dyed) {
	float kind = fract(vSeed * 13.7);
	bool arm = sleeveHere();
	bool woman = vCode % 2 == 1, dress = (vCode / 2) % 2 == 1;
	
	if (vCode / 256 == 1 && kind > 0.07) return cloth;
	
	float large = dress ? mix(0.62, 1.15, fract(vSeed * 6.7)) : 1.25;
	if (dress) kind = kind < 0.42 ? 0.2 : kind < 0.54 ? 0.05 : 0.99;
	else if (!woman && kind > 0.19 && kind < 0.27) kind = 0.3;
	
	float white = step(0.25, dot(dyed, vec3(0.33)));
	vec3 other = mix(vec3(0.62, 0.61, 0.58), vec3(0.035, 0.045, 0.08), white);
	if (kind < 0.07) {
		
		float line = fract(r.y * 46.0), blur = clamp(fwidth(r.y) * 46.0, 0.02, 0.5);
		return mix(cloth, other, smoothstep(0.62 - blur, 0.62 + blur, line) * smoothstep(1.0, 1.0 - blur, line) * 0.9);
	}
	if (kind > 0.1 && kind < 0.17) {
		
		float flank = abs(r.x) + 0.8 * (0.1 - abs(r.z)) * smoothstep(0.09, 0.14, abs(r.x)) * smoothstep(1.4, 1.34, r.y);
		vec2 line = step(0.62, fract(vec2(arm ? r.z : flank, r.y) * 26.0));
		return cloth * (1.0 - 0.38 * line.x) * (1.0 - 0.38 * line.y);
	}
	if (kind > 0.19 && kind < 0.27) {
		
		
		bool panel = !arm && abs(r.x) > 1.3 * abs(r.z - 0.01) + 0.03;
		vec2 q = vec2(arm ? r.x + r.z : panel ? r.z + 0.7 * sign(r.x) : r.x, r.y) * 30.0 * large;
		q.y += 0.37 * floor(q.x);
		vec2 cell = floor(q);
		vec2 at = fract(q) - 0.36 - 0.28 * vec2(cityHash(cell), cityHash(cell + 7.0));
		float turn = atan(at.y, at.x) + 6.0 * cityHash(cell + 11.0);
		float petal = (0.21 + 0.055 * sin(turn * 5.0) + 0.1 * cityHash(cell + 5.0)) * step(0.22, cityHash(cell + 17.0));
		vec3 bloom = mix(mix(other, vec3(0.42, 0.15, 0.14), cityHash(cell + 3.0)), cloth, 0.25);
		float soft_ = 0.03 + 30.0 * large * fwidth(r.y);
		cloth = mix(cloth, bloom, smoothstep(petal + soft_, petal - soft_, length(at)));
		return mix(cloth, vec3(0.5, 0.38, 0.14), 0.8 * smoothstep(0.07 + soft_, 0.07 - soft_, length(at)));
	}
	if (kind > 0.33 && kind < 0.38 && !arm && r.z < 0.0 && (vCode / 8) % 2 == 0) {
		
		float ink = printed(vec2(r.x, r.y - 1.29) / vec2(0.105, 0.062), fract(vSeed * 71.3));
		return mix(cloth, mix(other, vec3(0.4, 0.06, 0.05), step(0.75, fract(vSeed * 37.1))), 0.85 * ink);
	}
	return cloth;
}
 
vec3 buttoned(vec3 cloth, vec3 r, float near) {
	bool woman = vCode % 2 == 1, tucked = (vCode / 16) % 2 == 1;
	
	bool polo = !tucked && fract(vSeed * 53.7) < 0.42;
	float x = r.x - (woman ? -0.002 : 0.002);
	float low = polo ? 1.29 : 0.0;
	float on = step(low, r.y) * step(r.z, 0.0) * step(r.y, 1.475);
	float strip = smoothstep(0.0175, 0.016, abs(x)) * on;
	float edge = seam(x - (woman ? -0.0165 : 0.0165), 0.0022) * on + seam(r.y - low, 0.002) * step(abs(x), 0.0165) * step(r.z, 0.0);
	standsOut += 0.0011 * strip;
	cloth *= 1.0 - 0.42 * edge - 0.13 * near * stitched(abs(x) - 0.011, r.y, near) * on;
	float every = polo ? 0.055 : 0.092;
	vec2 at = vec2(x, (fract((r.y - 1.452) / every + 0.5) - 0.5) * every);
	float d = length(at), button = smoothstep(0.0058, 0.0049, d) * on;
	vec3 horn = dot(cloth, vec3(0.33)) > 0.1 || fract(vSeed * 91.7) < 0.4 ? vec3(0.55, 0.53, 0.49) : cloth * 0.6 + 0.012;
	cloth = mix(cloth, horn * (0.72 + 0.28 * smoothstep(0.0012, 0.002, abs(d - 0.0036))), button);
	cloth *= 1.0 - 0.35 * smoothstep(0.0085, 0.0058, d) * (1.0 - button) * on;
	standsOut += 0.0016 * button;
	return cloth;
}
 
vec3 neckOf(vec3 cloth, vec3 r, float near) {
	bool woman = vCode % 2 == 1;
	vec2 dir = normalize(vec2(r.x, r.z - 0.015));
	float ahead = max(-dir.y, 0.0);
	float dip = pow(max(1.0 - (1.0 - ahead * ahead) / 0.8, 0.0), 0.8);
	float edge = r.y - (woman ? 1.508 - 0.07 * dip : 1.518 - 0.05 * dip);
	float cut = fract(vSeed * 41.7);
	if (r.z < 0.0 && cut < (woman ? 0.45 : 0.12)) {
		float gap = (r.y - (woman ? 1.345 : 1.395)) * 0.62 - abs(r.x);
		float hem_ = seam(gap + 0.013, 0.0022);
		standsOut += 0.0014 * smoothstep(-0.016, -0.013, gap);
		cloth *= 1.0 - 0.3 * hem_ - 0.35 * seam(gap + 0.001, 0.0035);
		return mix(cloth, vUnder * 0.93, smoothstep(0.0, 0.0025, gap));
	}
	float band = smoothstep(-0.02, -0.0185, edge);
	float rib = 0.5 + 0.5 * sin(atan(r.x, -r.z) * 210.0);
	standsOut += 0.0014 * band + 0.0004 * band * rib * near;
	return cloth * (1.0 - 0.38 * seam(edge + 0.0195, 0.0028) + band * near * (0.05 - 0.12 * rib));
}
 
vec3 knitted(vec3 cloth, vec3 r, float px, float near) {
	float round = sleeveHere() ? atan(abs(r.x) - 0.19, -r.z) * 0.05 : atan(r.x, -r.z) * 0.15;
	float low = sleeveHere() ? 0.0 : smoothstep(0.925, 0.922, r.y);
	float rib = 0.5 + 0.5 * sin(round * 900.0);
	standsOut += near * low * (0.0009 * rib - 0.0014 * smoothstep(0.918, 0.923, r.y));
	cloth *= 1.0 - near * low * 0.16 * (1.0 - rib);
	cloth *= 1.0 + 0.16 * strands(vec2(round * 260.0, r.y * 420.0), px * 420.0) * (1.0 - low);
	
	cloth *= 0.93 + 0.16 * cityNoise(vec2(round * 210.0, r.y * 90.0));
	if (sleeveHere() || r.z > 0.0 || fract(vSeed * 29.3) < 0.4) return cloth;
	vec2 q = vec2(abs(r.x), r.y - 0.94);
	float slant = 0.145 - 0.55 * max(q.y - 0.05, 0.0), in_ = step(q.x, slant) * step(q.y, 0.165) * step(0.0, q.y);
	standsOut += 0.0022 * in_;
	return cloth * (1.0 - 0.4 * near * max(seam(q.x - slant, 0.003) * step(q.y, 0.165) * step(0.0, q.y), seam(q.y - 0.165, 0.003) * step(q.x, slant)));
}
 
vec3 sewn(vec3 cloth, vec3 r, float near, bool arm) {
	float over = arm ? 0.0 : seam(r.z + 0.006, 0.0028) * step(1.41, r.y) * step(0.07, abs(r.x));
	float flank = seam(r.z - 0.012, 0.0028) * step(arm ? 2.0 : 0.13, abs(r.x)) * step(r.y, 1.36);
	float inside = arm ? seam(r.z - 0.012, 0.0028) * step(abs(r.x), 0.19) * step(r.y, 1.3) : 0.0;
	float all = max(over, max(flank, inside));
	standsOut -= near * 0.0008 * all;
	return cloth * (1.0 - near * 0.26 * all);
}
 
vec3 hemmed(vec3 cloth, float up, float along, float near) {
	standsOut += 0.0011 * smoothstep(0.024, 0.0225, up);
	return cloth * (1.0 - 0.32 * stitched(up - 0.0175, along, near) - 0.2 * near * seam(up - 0.0235, 0.002));
}
 
vec3 cuffed(vec3 cloth, vec3 r, float near) {
	float up = r.y - 0.948, band = smoothstep(0.001, -0.001, up);
	float round = atan(abs(r.x) - 0.194, -r.z);
	if (fract(vSeed * 47.3) < 0.45) {
		float rib = 0.5 + 0.5 * sin(round * 34.0);
		standsOut += band * near * 0.0006 * rib;
		return cloth * (1.0 - near * band * 0.16 * (1.0 - rib) - 0.25 * near * seam(up, 0.0025));
	}
	vec2 at = vec2((round - 1.9) * 0.034, r.y - 0.92);
	float slit = seam(at.x + 0.011, 0.0018) * step(r.y, 1.02);
	float button = smoothstep(0.0055, 0.0046, length(at));
	standsOut += 0.0012 * band + 0.0014 * button;
	cloth *= 1.0 - 0.35 * near * max(seam(up, 0.0024), slit) - 0.16 * stitched(-up - 0.004, r.z * 1.3 + r.x, near);
	return mix(cloth, cloth * 0.55 + 0.1, button);
}
 
vec3 frontPaint(vec3 cloth, vec3 r, float near) {
	int front = vCode / 64;
	bool shut = front % 4 == 0 ? fract(vSeed * 29.3) < 0.55 : front % 2 == 0;
	float low = shut ? 1.405 : 1.19, within = step(low, r.y);
	float gap = (r.y - low) * (shut ? 0.42 : 0.235) - abs(r.x);
	float line = seam(gap + 0.001, 0.006) * within;
	float edge = seam(r.x - (shut ? 0.0 : 0.014), 0.0035) * step(r.y, low);
	vec2 q = vec2(abs(r.x) - 0.115, r.y - (shut ? 1.03 : 0.99));
	if (shut) {
		
		float slant = seam(q.x + 0.32 * q.y, 0.0038) * step(abs(q.y), 0.075);
		float teeth = seam(r.x, 0.0042) * step(r.y, low) * (0.4 + 0.6 * step(0.5, fract(r.y * 210.0)));
		float strips = smoothstep(0.021, 0.0195, abs(r.x)) * step(r.y, low);
		standsOut += 0.0016 * strips + 0.0022 * smoothstep(-0.012, -0.0105, q.x + 0.32 * q.y) * step(abs(q.y), 0.075) * step(q.x + 0.32 * q.y, 0.0);
		cloth *= 1.0 - 0.55 * slant - 0.4 * near * seam(abs(r.x) - 0.0205, 0.003) * step(r.y, low);
		cloth = mix(cloth, vec3(fract(vSeed * 77.1) < 0.4 ? 0.3 : 0.035), near * teeth);
	} else {
		float wide = 0.026 + 0.05 * smoothstep(low, 1.38, r.y);
		float lapel = smoothstep(0.003, 0.0, -gap - wide) * step(gap, 0.0) * within * step(r.y, 1.445 + 0.25 * (abs(r.x) - 0.06));
		
		cloth *= 1.0 - 0.5 * seam(-gap - wide, 0.0045) * within * step(r.y, 1.445) - 0.45 * line;
		standsOut += 0.0045 * lapel;
		float flap = step(abs(q.x), 0.065) * step(abs(q.y), 0.024);
		cloth *= 1.0 - 0.5 * step(abs(q.x), 0.065) * seam(q.y - 0.024, 0.0034) - 0.32 * step(abs(q.x), 0.065) * seam(q.y + 0.024, 0.0045);
		standsOut += 0.0024 * flap;
		vec2 b = vec2(r.x + 0.004, (fract((r.y - 1.17) / 0.105 + 0.5) - 0.5) * 0.105);
		float button = smoothstep(0.0095, 0.0082, length(b)) * step(r.y, 1.19) * step(0.93, r.y);
		cloth *= 1.0 - 0.5 * edge;
		cloth = mix(cloth, cloth * 0.45 + 0.01, button);
		standsOut += 0.0022 * button - 0.0028 * edge;
	}
	return mix(cloth, vUnder * 0.95, within * smoothstep(0.0, 0.003, gap));
}
 
vec3 quilted(vec3 cloth, vec3 r, float near) {
	float t = (r.y - 0.84) / 0.075 * 3.14159265, tube = abs(sin(t));
	float round = atan(r.x, -r.z);
	float drawn = cityNoise(vec2(round * (sleeveHere() ? 7.0 : 17.0), floor(t / 3.14159265) * 5.0 + r.y * 9.0)) - 0.5;
	standsOut += 0.0052 * pow(tube, 0.75) + near * 0.0035 * drawn * (1.0 - tube);
	skyHere *= 0.8 + 0.2 * smoothstep(0.0, 0.5, tube);
	return cloth * (1.0 - 0.15 * smoothstep(0.14, 0.0, tube));
}
 
vec3 downFront(vec3 cloth, vec3 r, float near) {
	float ahead = step(r.z, 0.0), strip = smoothstep(0.017, 0.015, abs(r.x)) * ahead;
	float teeth = seam(r.x, 0.0042) * ahead * (0.4 + 0.6 * step(0.5, fract(r.y * 210.0)));
	vec2 q = vec2(abs(r.x) - 0.115, r.y - 1.0);
	float slant = seam(q.x + 0.32 * q.y, 0.004) * step(abs(q.y), 0.07) * ahead;
	standsOut += 0.002 * strip;
	cloth *= 1.0 - near * (0.4 * seam(abs(r.x) - 0.0165, 0.003) * ahead + 0.5 * slant);
	return mix(cloth, vec3(fract(vSeed * 77.1) < 0.3 ? 0.3 : 0.035), near * teeth);
}
vec3 topPaint(vec3 cloth, vec3 r, float px, bool open) {
	bool arm = sleeveHere(), quilt = (vCode / 32) % 2 == 1;
	bool gown = (vCode / 2) % 2 == 1, woman = vCode % 2 == 1;
	float near = 1.0 - smoothstep(0.004, 0.012, px);
	vec3 dyed = cloth;
	cloth = quilt ? quilted(cloth, r, near) : sewn(cloth, r, near, arm);
	if (vLimb.z > 0.5) {
		cloth = patterned(cloth, r, dyed);
		if (arm) {
			bool short_ = (vCode / 8) % 2 == 1;
			cloth = short_ ? hemmed(cloth, r.y - (woman ? 1.29 : 1.235), r.z + r.x, near) : cuffed(cloth, r, near);
			if (vCode / 256 == 1) cloth = knitted(cloth, r, px, near);
		} else {
			bool collar_ = (vCode / 8) % 2 == 1;
			if (collar_) cloth = buttoned(cloth, r, near);
			else if (r.y > 1.3) cloth = neckOf(cloth, r, near);
			if (vCode / 256 == 1) cloth = knitted(cloth, r, px, near);
			else if (!gown && (vCode / 16) % 2 == 0)
				cloth = hemmed(cloth, r.y - (collar_ ? (woman ? 0.86 : 0.85) : woman ? 0.87 : 0.86), r.x + r.z, near);
			
			if (collar_ && !woman && fract(vSeed * 61.3) < 0.4 && r.z < 0.0) {
				vec2 q = abs(vec2(r.x + 0.07, r.y - 1.29)) - vec2(0.045, 0.05);
				float d = max(q.x, q.y);
				standsOut += 0.0009 * step(d, 0.0);
				cloth *= 1.0 - 0.3 * near * max(seam(d, 0.0022), 0.6 * stitched(-d - 0.002, r.x + r.y, near));
			}
		}
	}
	if (open && r.z < 0.0) cloth = frontPaint(cloth, r, near);
	if (quilt && !arm) cloth = downFront(cloth, r, near);
	
	if (vLimb.z < 0.5 && arm && !quilt) {
		float cuff = seam(r.y - 0.945, 0.003);
		cloth *= 1.0 - 0.35 * near * cuff;
	}
	return cloth;
}
vec3 legPaint(vec3 cloth, vec3 r, float px) {
	float near = 1.0 - smoothstep(0.004, 0.012, px);
	float x = abs(r.x);
	bool denim = cloth.b > cloth.r * 1.35, thigh = r.y > 0.5;
	vec2 off = vec2(x - 0.09, r.z - 0.004);
	float side = seam(off.y, 0.003) * step(0.02, off.x), inner = seam(off.y, 0.003) * step(off.x, -0.02);
	float front = step(r.z, -0.01);
	float fly = max(seam(x, 0.0025), seam(r.x - 0.03 + 0.12 * max(0.9 - r.y, 0.0), 0.002) * step(0.865, r.y)) * step(0.82, r.y) * front;
	float hip = seam(r.y - 1.0 + 0.62 * (x - 0.085), 0.0034) * front * step(0.075, x) * step(0.93, r.y);
	vec2 q = abs(vec2(x - 0.078, r.y - 0.905)) - vec2(0.056, 0.06 - 0.018 * step(0.0, 0.905 - r.y) * (1.0 - abs(x - 0.078) / 0.056));
	float back = seam(max(q.x, q.y), 0.0026) * step(0.03, r.z);
	float yoke = seam(r.y - 0.985 + 0.16 * (0.1 - x), 0.0026) * step(0.03, r.z) * step(0.8, r.y);
	float band = step(0.985, r.y);
	cloth *= 1.0 - near * (0.4 * side + 0.32 * inner + 0.4 * fly + 0.45 * hip + 0.34 * back + (denim ? 0.3 * yoke : 0.0));
	standsOut += near * 0.0012 * (step(max(q.x, q.y), 0.0) * step(0.03, r.z) + band - side - inner - hip);
	if (denim) {
		float twill = strands(vec2((r.x + r.y) * 700.0, (r.y - r.x + r.z) * 120.0), px * 700.0);
		float slub = strands(vec2(atan(off.x, -off.y) * 90.0, r.y * 9.0), px * 900.0);
		
		float worn = smoothstep(0.075, 0.0, abs(off.x)) * front * smoothstep(0.38, 0.52, r.y) * smoothstep(0.9, 0.72, r.y);
		float rays = smoothstep(0.55, 0.9, cityNoise(vec2((r.y + 0.55 * x) * 62.0, 3.0 + vSeed * 9.0))) * front * smoothstep(0.78, 0.84, r.y) * smoothstep(0.93, 0.88, r.y);
		float fade = fract(vSeed * 23.1);
		cloth *= 1.0 + 0.3 * twill + 0.16 * slub;
		cloth = mix(cloth, cloth * 1.4 + 0.02, (0.25 + 0.65 * fade) * worn + 0.35 * fade * rays);
		
		float thread = max(max(stitched(off.y - 0.004, r.y, near) * step(0.02, off.x), stitched(-max(q.x, q.y) - 0.002, r.x + r.y, near) * step(0.03, r.z)),
			max(stitched(r.x - 0.026 + 0.12 * max(0.9 - r.y, 0.0), r.y, near) * step(0.865, r.y) * front, stitched(r.y - 0.991, x, near)));
		cloth = mix(cloth, vec3(0.34, 0.2, 0.075), 0.6 * thread);
	} else if (thigh || fract(vSeed * 9.1) > 0.55) {
		
		float crease = smoothstep(0.016, 0.0, abs(off.x)) * step(0.03, abs(off.y)) * smoothstep(0.84, 0.76, r.y) * step(0.7, fract(vSeed * 9.1));
		standsOut += 0.0012 * crease;
	}
	
	if (r.y > 0.985 && fract(vSeed * 19.9) < 0.75) {
		float loop = step(0.42, abs(fract(atan(r.x, -r.z) * 1.12) - 0.5));
		float buckle = step(abs(r.x), 0.021) * step(r.z, 0.0) * step(0.012, max(abs(r.x), abs(r.y - 1.0) * 1.3));
		vec3 hide = fract(vSeed * 5.3) < 0.55 ? vec3(0.022) : vec3(0.075, 0.035, 0.018);
		cloth = mix(mix(hide, cloth, loop), vec3(0.42), buckle);
		clothy = 0.0;
		gloss = mix(0.55, 0.3, buckle);
	}
	return cloth;
}
 
vec3 shoePaint(vec3 shoe, vec3 r) {
	float light = dot(shoe, vec3(0.33)), kind = fract(vSeed * 17.3);
	bool sport = light > 0.12 || kind > 0.4;
	float x = abs(r.x) - 0.092 + r.z * 0.08, wide = abs(x);
	vec3 c = shoe * (0.9 + 0.2 * cityNoise(r.xz * 90.0));
	float tongue = smoothstep(0.017, 0.015, wide) * step(-0.1, r.z) * step(r.z, -0.015) * step(0.05, r.y);
	float laces = tongue * step(0.42, fract(r.z * 95.0 + 1.2 * wide * 60.0));
	float toe = smoothstep(0.004, 0.0, abs(length(vec2(x, r.z + 0.09)) - 0.042)) * step(r.z, -0.09);
	float panel = seam(r.y - 0.062 - 0.3 * (r.z + 0.02), 0.003) * step(0.022, wide) * step(-0.09, r.z);
	c *= 1.0 - 0.4 * tongue * (1.0 - laces) - 0.35 * toe - 0.3 * panel;
	standsOut += 0.0016 * laces;
	c = mix(c, sport ? mix(vec3(0.6), c, step(0.7, fract(vSeed * 3.7))) : c * 0.7, 0.85 * laces);
	if (sport && kind > 0.72) {
		
		float mark = seam(r.y - 0.055 + 0.7 * (r.z + 0.02), 0.011) * step(0.03, wide) * step(abs(r.z + 0.03), 0.032);
		c = mix(c, light > 0.12 ? vec3(0.03, 0.035, 0.05) : vec3(0.6), mark);
	}
	float high = sport ? 0.031 : 0.02;
	float sole = smoothstep(high, high - 0.002, r.y);
	c = mix(c, sport && kind < 0.93 ? vec3(0.52, 0.51, 0.48) : vec3(0.02), sole);
	c = mix(c, c * 0.35, seam(r.y - high, 0.0025));
	gloss = sport ? 0.85 : kind < 0.2 ? 0.38 : 0.7;
	
	c = mix(c, vec3(0.16, 0.15, 0.135), 0.35 * smoothstep(0.02, 0.0, r.y));
	skyHere *= mix(1.0, 0.45, smoothstep(0.03, 0.0, r.y));
	return c;
}
 
vec3 skirtPaint(vec3 cloth, vec3 r, float px) {
	float near = 1.0 - smoothstep(0.004, 0.012, px);
	float side = seam(r.z - 0.006, 0.003) * step(0.05, abs(r.x));
	standsOut += near * 0.001 * (step(0.985, r.y) - side);
	return hemmed(cloth * (1.0 - 0.3 * near * side), r.y - 0.56, r.x + r.z, near);
}
vec3 clothPaint(vec3 cloth, vec3 r, float px) {
	bool trousers = vPaint > 2.5 && vPaint < 3.9, heavy = vPaint > 11.5 || vLimb.z < 0.5;
	clothy = 1.0;
	gloss = 0.96;
	if (trousers && vCode == ${_e.tights}) {
		
		float thin = 0.5 + 0.5 * cityNoise(r.yx * 30.0 + r.z * 20.0);
		return (cloth * 0.95 + ${Aa}) * (0.94 + 0.12 * thin + 0.1 * strands(r.xy * vec2(900.0, 300.0), px * 900.0));
	}
	float hollow, fold = foldsAt(r, hollow);
	
	bool knit = !trousers && vCode / 256 == 1, wool = !trousers && (vCode / 64) % 8 == 1;
	float round_ = atan(r.x, -r.z) * 0.14 + r.x * 0.3;
	float weave = strands(r.xy * 480.0 + r.z * 390.0, px * 480.0);
	float worn = cityNoise(r.xy * 8.0 + r.z * 6.0 + vSeed * 7.0) - 0.5;
	
	float dents = cityNoise(vec2(r.x + r.z, r.y * 1.3 - r.z) * 62.0 + vSeed * 11.0)
		+ 0.6 * cityNoise(vec2(r.y - r.x, r.z + r.y) * 97.0 + 5.0);
	float fine = 1.0 - smoothstep(0.003, 0.009, px);
	standsOut = fine * dents * mix(0.00008, 0.00028, fract(vSeed * 3.3)) + weave * 0.00018;
	
	cloth = cloth * 0.95 + (vPaint > 11.5 ? 0.034 : ${Aa});
	cloth = !trousers ? topPaint(cloth, r, px, vPaint > 11.5)
		: vCode > 3 ? skirtPaint(cloth, r, px) : legPaint(cloth, r, px);
	if (wool || knit) {
		
		float nap = cityNoise(vec2(round_ * 700.0, r.y * 260.0)) + cityNoise(vec2(round_ * 240.0 + r.y * 300.0, r.y * 620.0)) - 1.0;
		float near_ = 1.0 - smoothstep(0.0007, 0.0022, px);
		cloth *= 1.0 + near_ * nap * (wool ? 0.34 : 0.22);
		standsOut += near_ * nap * 0.00022;
	}
	float light_ = 1.0 + 0.12 * weave + 0.05 * worn;
	
	skyHere *= 1.0 - 0.26 * smoothstep(0.0, -1.0, hollow) + 0.08 * smoothstep(0.0, 0.8, hollow);
	return cloth * light_ * (1.0 + 0.09 * clamp(hollow, -1.0, 1.0) * (heavy ? 0.7 : 1.0));
}
`,Ma=e=>e.toFixed(5),Na=`
 
vec3 rimPaint(vec3 skin, vec3 r) {
	bool upper = (vCode / ${b.lid}) % 2 == 1;
	float in_ = 1.0 - vShade, x = abs(r.x) - ${Ma(y[0])};
	float corner = smoothstep(-0.0062, -0.0088, x);
	vec3 pink = mix(skin * vec3(0.95, 0.66, 0.6), vec3(0.36, 0.17, 0.14), 0.45);
	vec3 c = mix(skin * vec3(0.92, 0.74, 0.7), pink, smoothstep(0.1, 0.55, in_));
	c = mix(c, vec3(0.34, 0.12, 0.1), corner * smoothstep(0.2, 0.7, in_));
	
	c = mix(c, vec3(0.3, 0.2, 0.17), smoothstep(0.0075, 0.0105, x) * smoothstep(0.15, 0.6, in_));
	
	c *= upper ? mix(0.62, 0.3, in_) : mix(0.86, 0.5, smoothstep(0.2, 1.0, in_));
	gloss = mix(0.6, 0.34, smoothstep(0.35, 0.8, in_));
	skyHere = upper ? 0.5 : 0.7;
	fleshy = 1.0;
	return c;
}
 
vec3 lashPaint(vec3 r, vec3 hair, bool man, float px) {
	bool upper = (vCode / ${b.lid}) % 2 == 1;
	float along = 1.0 - vShade, x = abs(r.x) - ${Ma(y[0])};
	float many = upper ? 1150.0 : 760.0;
	
	float at = x * many + along * (2.2 * (cityHash(vec2(floor(x * many / 2.5), 3.0)) - 0.5)) + 40.0;
	float own = cityHash(vec2(floor(at), 7.0)), single = abs(fract(at) - 0.5) * 2.0;
	float long_ = (upper ? 0.45 : 0.4) + 0.55 * own;
	
	float left = max(1.0 - along / long_, 0.0), thick = (upper ? 0.3 : 0.2) * left, blur = clamp(px * many * 0.9, 0.12, 0.9);
	float hairs = smoothstep(thick + blur, thick - blur, single) * step(along, long_);
	float soft_ = (upper ? 0.42 : 0.16) * smoothstep(0.85, 0.0, along);
	float root = upper ? smoothstep(0.2, 0.05, along) * smoothstep(-0.013, -0.002, x) : 0.0;
	covered = max(mix(soft_, hairs, 1.0 - smoothstep(0.0002, 0.0006, px)), root) * (man ? 0.7 : 0.9);
	if (covered < 0.06) discard;
	fleshy = 0.0;
	gloss = 0.7;
	return mix(vec3(0.02, 0.014, 0.012), hair * 0.5, man ? 0.6 : 0.35);
}
 
vec3 mouthPaint(vec3 r) {
	fleshy = 0.0;
	if (vLock.x > 0.5) {
		float x = abs(r.x), gap = 1.0;
		gap = min(gap, min(min(abs(x), abs(x - 0.0078)), min(abs(x - 0.0136), abs(x - 0.0198))) / 0.0006);
		gloss = 0.22;
		skyHere = vShade;
		return vec3(0.5, 0.43, 0.34) * (0.55 + 0.45 * smoothstep(0.0, 1.0, gap));
	}
	gloss = 0.45;
	skyHere = vShade * vShade;
	return mix(vec3(0.02, 0.006, 0.005), vec3(0.3, 0.1, 0.085), vShade);
}
 
vec3 ballPaint(vec3 r) {
	
	float beat = floor(uTime / 1.7 + vSeed * 40.0);
	vec2 look = vec2(0.002, 0.0008) * (vec2(cityHash(vec2(beat, vSeed)), cityHash(vec2(vSeed, beat))) - 0.5);
	float side = r.x > 0.0 ? 1.0 : -1.0;
	vec2 at = vec2(r.x - ${Ma(y[0])} * side, r.y - ${Ma(y[1])} + 0.0013) - look;
	
	at.x += 0.0003 * side;
	float d = length(at), kind = fract(vSeed * 3.77), turn = atan(at.y, at.x);
	
	vec3 iris = kind < 0.42 || vUnder.g < 0.24 ? vec3(0.075, 0.036, 0.016) : kind < 0.76 ? vec3(0.12, 0.18, 0.225)
		: kind < 0.9 ? vec3(0.115, 0.115, 0.055) : vec3(0.16, 0.17, 0.165);
	float rays = 0.7 + 0.6 * cityNoise(vec2(turn * 13.0 + 50.0, d * 300.0 + vSeed * 9.0));
	iris *= rays * mix(1.25, 0.9, smoothstep(0.002, 0.0045, d));
	
	iris = mix(iris, vec3(0.13, 0.075, 0.03), 0.4 * smoothstep(0.0032, 0.0021, d) * step(0.42, kind));
	float rim = smoothstep(0.0058, 0.0125, abs(at.x));
	vec3 c = mix(vec3(0.47, 0.425, 0.395), vec3(0.4, 0.25, 0.21), rim) * (1.0 - 0.2 * rim);
	c = mix(c, iris, smoothstep(0.0056, 0.0050, d));
	c *= 1.0 - 0.6 * smoothstep(0.0041, 0.0052, d) * smoothstep(0.0061, 0.0053, d);
	c = mix(c, vec3(0.004), smoothstep(0.0021, 0.0017, d));
	
	vec2 lit_ = (at - vec2(-0.0014, 0.0017)) / vec2(0.0010, 0.0008);
	c += 0.55 * exp(-dot(lit_, lit_) * 1.6);
	gloss = 0.07;
	float under = vLock.x * ${Ma(Ze)}, over_ = vLock.y * ${Ma(Ze)};
	return c * mix(0.26, 1.0, smoothstep(-0.0005, 0.0042, under)) * mix(0.7, 1.0, smoothstep(0.0, 0.0014, over_));
}
 
float ownBrow(vec3 r, float dot_, bool man, bool old, bool child) {
	vec4 own = fract(vSeed * vec4(23.7, 61.3, 37.1, 87.9)) - 0.5;
	float x = abs(r.x), from = 0.0118 + 0.0045 * own.x, to = 0.0525 + 0.005 * own.w;
	if (x > to + 0.004 || x < from - 0.004 || abs(r.y - 1.671) > 0.018) return 0.0;
	
	float peak = 0.64 + 0.16 * own.z, bow = (man ? 0.0032 : 0.0042) + 0.004 * own.y, falls = 0.0046 + 0.004 * own.x;
	float level = 1.6685 + (man ? 0.0 : 0.0014) + 0.0022 * own.w + 0.0006 * sign(r.x) * own.z;
	float broad = (man ? 0.0040 : 0.0033) * (1.0 + 0.7 * own.z + (old && man ? 0.25 : 0.0)) * (child ? 0.8 : 1.0);
	float full = (0.92 + 0.3 * own.y) * (child ? 0.65 : 1.0) * (man ? 1.0 : 0.86);
	#define BROW_AT(t) (level + ((t) < peak ? bow * sin(1.5708 * (t) / peak) : bow - falls * pow(((t) - peak) / (1.0 - peak), 1.5)))
	#define BROW_WIDE(t) (broad * (0.6 + 0.4 * smoothstep(0.0, 0.2, t)) * (1.0 - 0.72 * smoothstep(0.45, 1.0, t)))
	float t = clamp((x - from) / (to - from), 0.0, 1.0), wide = BROW_WIDE(t);
	float off = (r.y - BROW_AT(t)) / max(wide, 0.3 * dot_);
	float ends = smoothstep(-0.02, 0.16, (x - from) / (to - from)) * smoothstep(1.03, 0.84, (x - from) / (to - from));
	
	float loose = strands(vec2(x * 330.0 - (r.y - level) * 260.0, r.y * 170.0 + own.y * 40.0), dot_ * 330.0) + 0.5 * strands(vec2(x * 900.0 - (r.y - level) * 500.0, r.y * 260.0), dot_ * 900.0);
	float shape = clamp(1.0 - smoothstep(0.25, 1.35, abs(off + 0.25 * own.x) + 0.5 * loose) + 0.22 * loose, 0.0, 1.0)
		* ends * full * min(1.0, wide / (0.3 * dot_ + 1e-5)) * mix(0.72, 1.0, smoothstep(0.0, 0.3, t));
	float fine = 1.0 - smoothstep(0.00028, 0.0006, dot_);
	if (fine <= 0.0) return 0.85 * shape;
	const float STEP = 0.00036;
	float hairs = 0.0, cell = floor((x - from) / STEP);
	for (int k = -20; k < 4; k++) {
		float i = cell + float(k), a = cityHash(vec2(i, vSeed * 91.0 + sign(r.x))), b = cityHash(vec2(i + 0.5, vSeed * 57.0 - sign(r.x)));
		vec2 root = vec2(from + (i + a) * STEP, 0.0);
		float s = (root.x - from) / (to - from);
		if (s < -0.04 || s > 0.97) continue;
		root.y = BROW_AT(max(s, 0.0)) + BROW_WIDE(max(s, 0.0)) * (1.55 * b - 0.95);
		
		float lean = mix(1.32, 0.42, smoothstep(0.0, 0.35, s)) - 0.62 * smoothstep(0.45, 1.0, s) - (b > 0.62 ? 0.75 * smoothstep(0.1, 0.35, s) : 0.0) + 0.3 * (a - 0.5);
		float long_ = 0.0064 * (0.7 + 0.5 * a) * (child ? 0.8 : 1.0);
		vec2 way = vec2(cos(lean), sin(lean)), d = vec2(x, r.y) - root;
		float u = dot(d, way) / long_;
		if (u < 0.0 || u > 1.0) continue;
		float side = abs(dot(d, vec2(-way.y, way.x)) + 0.16 * long_ * u * u);
		float thick = 0.00011 * (1.0 - 0.75 * u);
		hairs += min(thick / (0.5 * dot_ + 1e-6), 1.0) * smoothstep(thick + 0.6 * dot_, max(thick - 0.4 * dot_, 0.0), side);
	}
	return mix(0.85 * shape, clamp(0.5 * shape + 0.42 * full * hairs, 0.0, 1.0), fine);
}
`,Z=e=>`(vCode / ${e}) % 2 == 1`,Q=e=>e.toFixed(5),Pa=`
 
vec4 moodOf() { return vec4(0.0); }
 
float stroke(float off, float thick, float dot_) {
	float wide = max(thick, 0.55 * dot_);
	float edge = 0.4 * dot_ + 0.0003;
	return (1.0 - smoothstep(wide - edge, wide + edge, abs(off))) * pow(thick / wide, 0.6);
}
 
float lidLine(float t, bool up) {
	float s = clamp(t, 0.001, 0.999);
	return ${Q(y[1]-.0017)} + 0.0024 * t + (up ? 0.0051 * pow(sin(3.14159 * pow(s, 0.86)), 0.72)
		: -0.0044 * pow(sin(3.14159 * pow(s, 1.22)), 0.82));
}
 
float beardAt(vec2 side, float z) {
	float jaw = smoothstep(0.007, -0.017, side.y - 1.589 - 0.62 * max(side.x - 0.018, 0.0))
		* smoothstep(-0.008, 0.03, side.y - 1.522 - 0.55 * max(side.x - 0.02, 0.0))
		* smoothstep(0.006, -0.012, z + 0.25 * (side.y - 1.6));
	float arch = 1.6125 - 0.3 * side.x;
	float lip = 0.9 * smoothstep(arch + 0.0015, arch - 0.004, side.y) * smoothstep(1.59, 1.597, side.y)
		* smoothstep(0.04, 0.026, side.x) * mix(0.72, 1.0, smoothstep(0.0, 0.004, side.x));
	return max(jaw, lip);
}
 
vec3 paintedEye(vec3 c, vec2 side, float t, float dot_, bool man) {
	float low = lidLine(t, false), up = mix(lidLine(t, true), low, 0.85 * moodOf().y);
	float across = smoothstep(-0.02, 0.05, t) * smoothstep(1.02, 0.95, t);
	float soft_ = 0.0004 + 0.3 * dot_;
	float open = across * smoothstep(-soft_, soft_, min(up - side.y, side.y - low));
	float disc = 1.0 - smoothstep(0.0058 - soft_, 0.0058 + soft_, length(side - vec2(${Q(y[0])}, 1.6523)));
	vec3 ball = mix(vec3(0.3, 0.26, 0.24), vec3(0.028, 0.022, 0.02), disc);
	ball *= 1.0 - 0.55 * smoothstep(0.004, 0.0, up - side.y);
	c = mix(c, ball, 0.92 * open);
	float line = stroke(side.y - up - 0.0004, man ? 0.0009 : 0.0014, dot_) * smoothstep(-0.05, 0.08, t) * smoothstep(1.08, 0.98, t);
	c = mix(c, vec3(0.035, 0.024, 0.02), (man ? 0.62 : 0.8) * line);
	return c * (1.0 - 0.16 * stroke(side.y - low + 0.0008, 0.0009, dot_) * across);
}
 
vec3 lidEdge(vec3 skin, vec3 r) {
	vec3 c = vec3(abs(r.x) - ${Q(y[0])}, r.y - ${Q(y[1])}, r.z - ${Q(y[2])});
	bool upper = ${Z(b.lid)};
	float in_ = clamp(upper ? (0.45 - vShade) / 0.2 : (0.95 - vShade) / 0.25, 0.0, 0.98);
	vec3 rim = mix(skin, vec3(0.5, 0.24, 0.2), 0.45) * 0.8;
	vec3 white = mix(vec3(0.34, 0.255, 0.225), vec3(0.32, 0.15, 0.125), smoothstep(-0.0095, -0.0125, c.x));
	
	float deep = smoothstep(0.0075, 0.0105, abs(c.x)) * smoothstep(0.08, 0.3, in_);
	gloss = 0.6;
	
	float t = (abs(r.x) - 0.0168) / 0.0294;
	float under = lidLine(t, true) - r.y, over_ = r.y - lidLine(t, false);
	white *= 0.62 + 0.38 * smoothstep(0.0, 0.55, under / max(under + over_, 0.0006));
	skyHere = max(skyHere, 0.82);
	rim = mix(rim, vec3(0.2, 0.095, 0.08), smoothstep(0.4, 0.5, abs(t - 0.5)));
	return mix(rim, white, deep);
}
 
float browAt(vec3 r, float dot_, bool man) {
	float own = fract(vSeed * 23.7) - 0.5, high = fract(vSeed * 61.3) - 0.5;
	float x = abs(r.x), t = clamp((x - 0.0115) / 0.0405, 0.0, 1.0);
	float middle = 1.6728 + 0.0012 * own + 0.0008 * sign(r.x) * high + (man ? 0.0 : 0.0016)
		+ (0.0052 + 0.0034 * own) * sin(3.14159 * (0.12 + 0.62 * t)) - 0.0042 * t * t;
	float wide = (man ? 0.0043 : 0.0029) * (1.0 + 0.55 * high) * (1.0 - 0.72 * t * t) * (0.55 + 0.45 * smoothstep(0.0, 0.2, t));
	float ends = smoothstep(0.009, 0.0165, x) * smoothstep(0.055, 0.046, x);
	float lean = mix(1.9, -0.25, smoothstep(0.0, 0.7, t));
	vec2 at = vec2(x - (r.y - middle) / max(abs(lean) + 0.35, 0.5) * sign(lean + 0.01) * 0.6, r.y);
	float hairs = 0.55 * cityNoise(vec2(at.x * 1500.0, at.y * 210.0 + x * 180.0 * lean)) + 0.45 * cityNoise(vec2(at.x * 3100.0, at.y * 330.0));
	hairs = mix(hairs, 0.5, smoothstep(0.0007, 0.002, dot_));
	float off = abs(r.y - middle) / max(wide, 0.3 * dot_);
	return clamp((1.0 - off * off * 0.8) * ends * (0.62 + 0.75 * hairs), 0.0, 1.0) * min(1.0, wide / (0.3 * dot_ + 1e-5));
}
 
float lipsAt(vec3 r, float dot_, bool man, out float line, out float high) {
	float x = abs(r.x), t = min(x / 0.0262, 1.3);
	float near = 0.14 + 0.86 * max(1.0 - pow(t, 2.6), 0.0);
	float smile = (0.0019 * fract(vSeed * 17.3) - 0.0002 + 0.0022 * moodOf().w) * smoothstep(0.5, 1.0, t) - 0.0006 * smoothstep(0.1, 0.5, t) * (1.0 - smoothstep(0.5, 1.0, t));
	high = (r.y - ${Q(v)} - smile) / near;
	float bow = (man ? 0.0076 : 0.0086) - 0.0014 * smoothstep(0.0045, 0.0, x);
	float under = man ? 0.0082 : 0.0092;
	float edge = 0.0007 + 0.35 * dot_;
	line = stroke(high * near, 0.0007 + 0.0005 * smoothstep(0.75, 1.0, t), dot_) * smoothstep(1.12 + 8.0 * dot_, 0.98, t);
	return smoothstep(-edge, edge, min(bow - high, high + under)) * smoothstep(1.02, 0.93, t);
}
 
vec3 openMouth(vec3 c, vec3 r, float drawn) {
	float gap = smoothstep(1.9, 3.2, drawn) * smoothstep(0.027, 0.023, abs(r.x)) * smoothstep(0.004, 0.002, abs(r.y - ${Q(v-.001)}));
	if (gap <= 0.0) return c;
	float deep = (${Q(v)} - r.y) / 0.002;
	float teeth = smoothstep(0.42, 0.3, deep) * smoothstep(0.019, 0.014, abs(r.x));
	fleshy *= 1.0 - gap;
	gloss = mix(gloss, 0.35, gap);
	return mix(c, mix(vec3(0.028, 0.008, 0.007), vec3(0.42, 0.37, 0.31), teeth), gap);
}
 
vec3 zoned(vec3 c, vec2 side, float front, bool man, bool old) {
	float brow = smoothstep(1.668, 1.69, side.y), chin = inOval(side, vec2(0.0, 1.553), vec2(0.03, 0.016));
	c *= mix(vec3(1.0), vec3(1.01, 1.0, 0.92), 0.8 * brow * front);
	c *= mix(vec3(1.0), vec3(0.94, 0.985, 1.0), front * max(chin, 0.6 * inOval(side, vec2(0.03, 1.594), vec2(0.014, 0.018))));
	c *= mix(vec3(1.0), vec3(0.96, 0.99, 1.03), inOval(side, vec2(0.062, 1.665), vec2(0.018, 0.024)));
	
	if (man) c *= mix(vec3(1.0), vec3(0.9, 0.95, 0.98), 0.7 * beardAt(side, vRest.z) * smoothstep(0.3, 0.08, vUnder.g));
	return old ? mix(c, vec3(dot(c, vec3(0.33))) * vec3(1.08, 0.99, 0.9), 0.12) : c;
}
vec3 aged(vec3 c, vec3 r, vec2 side, float front, float near) {
	
	vec2 foot = side - vec2(0.05, 1.6525);
	float fan = abs(fract(atan(foot.y, foot.x) * 2.6 + 0.5) - 0.5) * smoothstep(0.004, 0.008, foot.x) * step(length(foot), 0.018);
	float line = 0.24 * smoothstep(0.1, 0.0, fan) * smoothstep(0.018, 0.008, length(foot)) * smoothstep(0.003, 0.008, foot.x) * smoothstep(-0.01, -0.03, r.z);
	standsOut -= 0.0004 * line * near;
	
	float high = r.y - 0.0035 * (cityNoise(vec2(side.x * 60.0 + vSeed * 30.0, 1.0)) - 0.5) - 0.0012 * cos(side.x * 90.0);
	float row = abs(fract((high - 1.6865) / 0.0092) - 0.5) * 0.0092;
	float brow = smoothstep(0.0013, 0.0002, row) * smoothstep(1.683, 1.688, high) * smoothstep(1.7165, 1.711, high) * smoothstep(0.036, 0.02, side.x);
	vec2 from = side - vec2(0.0185, 1.6165), along = vec2(0.0125, -0.031);
	float t = clamp(dot(from, along) / dot(along, along), 0.0, 1.0);
	float fold = smoothstep(0.0026, 0.0004, length(from - along * t - vec2(0.003, 0.0) * sin(t * 3.14159))) * smoothstep(1.0, 0.6, t);
	
	if (${Z(b.measured)}) {
		brow *= 0.75 * smoothstep(0.25, 0.75, flesh3(vec3(r.x * 85.0, row, floor((high - 1.6865) / 0.0092) * 7.0 + vSeed * 40.0)));
		fold *= 0.4;
		standsOut -= 0.0003 * brow * near;
	}
	line = max(line, front * max(0.13 * brow, 0.2 * fold));
	float spots = smoothstep(0.76, 0.9, flesh3(r * 190.0 + vSeed * 50.0));
	
	standsOut += near * 0.0002 * (flesh3(r * vec3(260.0, 420.0, 260.0)) - 0.5);
	return c * (1.0 - line * near) * mix(vec3(1.0), vec3(0.88, 0.8, 0.72), 0.45 * spots);
}
vec3 bearded(vec3 c, vec3 r, vec2 side, vec3 hair, float lips, float px) {
	float kind = fract(vSeed * 7.31), at = beardAt(side, r.z) * (1.0 - lips) * (1.0 - thinHere);
	float fine_ = 1.0 - smoothstep(0.0006, 0.002, px);
	float bristle = mix(0.5, cityNoise(vec2(atan(r.x, -r.z) * 95.0, r.y * 240.0)) * 0.6 + 0.4 * flesh3(r * 1300.0), fine_);
	
	if (kind < 0.78) {
		float much = kind < 0.5 ? 0.1 + 0.1 * kind : 0.34;
		vec3 dark = mix(c * vec3(0.72, 0.74, 0.8), hair, 0.3);
		return mix(c, dark, at * much * (0.7 + 0.6 * bristle));
	}
	
	if (kind > 0.92) at *= mix(smoothstep(0.04, 0.026, side.x + 0.5 * max(1.56 - side.y, 0.0)), 0.12, 0.12);
	float tuft = flesh3(r * vec3(150.0, 90.0, 150.0)) - 0.5;
	float full = smoothstep(-0.12, 0.3, at - 0.42 + (0.75 * (bristle - 0.5) + 0.5 * tuft) * mix(1.0, 0.35, at));
	
	float chin = inOval(side, vec2(0.0, 1.553), vec2(0.024, 0.02));
	hair = mix(hair, vec3(dot(hair, vec3(0.33))) * 1.5 + 0.03, 0.4 * chin * step(0.86, kind));
	standsOut += full * (0.0016 * bristle + 0.0022 * tuft + 0.001 * chin);
	gloss = mix(gloss, 0.75, full);
	fleshy = mix(fleshy, 0.0, step(0.6, full));
	
	return mix(c, (hair * 0.9 + 0.008) * (0.6 + 0.8 * bristle + 0.5 * tuft), mix(0.7, 0.93, fine_) * full);
}
 
vec3 templed(vec3 c, vec3 r, vec3 hair, bool man, float px) {
	float ends = man ? mix(1.63, 1.66, fract(vSeed * 41.3)) : 1.664;
	float fine_ = 1.0 - smoothstep(0.0006, 0.002, px);
	float single = mix(0.5, cityNoise(vec2(r.z * 1100.0 + r.y * 260.0, r.y * 130.0)), fine_) - 0.5;
	float ahead = r.z + 0.021 + 0.62 * max(r.y - 1.668, 0.0) + 0.006 * (cityNoise(vec2(r.y * 210.0, vSeed * 70.0)) - 0.5);
	float grows = smoothstep(-0.011, 0.006, ahead) * smoothstep(0.02, 0.012, r.z)
		* smoothstep(ends - 0.004, ends + 0.02, r.y) * smoothstep(0.045, 0.055, abs(r.x));
	float full = smoothstep(0.1, 0.8, grows + 0.9 * single * (1.0 - 0.5 * grows) * smoothstep(0.02, 0.2, grows));
	gloss = mix(gloss, 0.75, full);
	return mix(c, (hair * 0.72 + 0.004) * (1.0 + 0.9 * single), (man ? 0.82 : 0.45) * full);
}
 
void lashCut(vec3 r, float px) {
	float along = 1.0 - vShade, x = abs(r.x) - ${Q(y[0])};
	float single = abs(fract(x * 620.0 + along * 1.4 * x * 90.0) - 0.5) * 2.0;
	single = mix(single, 0.5, smoothstep(0.0005, 0.0012, px));
	bool upper = ${Z(b.lid)};
	float long_ = 0.75 + 0.5 * cityHash(vec2(floor(x * 620.0 + along * 1.4 * x * 90.0), 7.0));
	if (single > (upper ? 1.06 : 0.55) - along * (upper ? 0.95 : 0.6) / long_) discard;
}
${Na}
vec3 facePaint(vec3 skin, vec3 r, float px) {
	
	
	bool told = ${Z(b.measured)};
	if (told && r.y < ${Q(y[1])}) r.y = ${Q(y[1])} + (r.y - ${Q(y[1])}) * 0.82;
	vec2 side = vec2(abs(r.x), r.y);
	bool man = ${Z(b.man)}, old = ${Z(b.old)}, child = ${Z(b.child)};
	bool cut = ${Z(b.eyes)};
	float drawn = length(dFdy(vViewPosition)) / max(length(dFdy(vRest)), 1e-6);
	fleshy = 1.0;
	vec3 hair = vUnder;
	if (${Z(b.inside)}) return mouthPaint(vRest);
	if (told && ${Z(b.lash)}) return lashPaint(vRest, hair, man, px);
	if (told && ${Z(b.edge)}) return rimPaint(skin, vRest);
	if (${Z(b.lash)}) {
		lashCut(r, px);
		fleshy = 0.0;
		gloss = 0.7;
		return mix(vec3(0.012, 0.009, 0.008), hair * 0.35, man ? 0.6 : 0.25);
	}
	if (${Z(b.edge)}) {
		return lidEdge(skin, r);
	}
	float front = smoothstep(-0.05, -0.066, r.z);
	
	float dot_ = px * 0.7, far = smoothstep(0.0022, 0.006, dot_), near = 1.0 - far;
	float ear = ${Z(b.ear)} ? 1.0 : 0.0;
	
	if (told) ear = side.x > 0.058 && r.z > -0.05 ? smoothstep(0.55, 1.0, vLock.x) : 0.0;
	thinHere = max(ear, 0.5 * front * inOval(side, vec2(0.013, 1.6205), vec2(0.007, 0.007)));
	vec3 c = bareSkin(skin, told ? vRest : r, px), throat = c;
	
	c *= mix(vec3(1.0), vec3(1.0, 1.0, 0.95), smoothstep(1.67, 1.7, r.y));
	float flush = 0.55 + 0.5 * fract(vSeed * 3.19) + 1.1 * moodOf().z;
	vec2 apple = (side - vec2(0.042, 1.623)) / vec2(0.021, 0.017), nose = (side - vec2(0.0, 1.6215)) / vec2(0.0165, 0.011);
	float warm = 0.5 * exp(-dot(apple, apple)) * (0.6 + 0.8 * flesh3(r * 70.0 + vSeed * 9.0)) + 0.6 * exp(-dot(nose, nose));
	c = blooded(c, flush * front * (warm + 0.2 * inOval(side, vec2(0.0, 1.56), vec2(0.018, 0.013))));
	c = blooded(c, 0.5 * ear);
	if (told) c = zoned(c, side, front, man && !child, old);
	
	vec2 socket = (side - vec2(0.029, 1.6555)) / vec2(0.0235, 0.0145);
	c *= 1.0 - vec3(0.13, 0.17, 0.13) * (1.0 + 1.1 * far) * front * exp(-1.3 * dot(socket, socket));
	c *= 1.0 - vec3(0.12, 0.13, 0.08) * front * inOval(side, vec2(0.0265, 1.6435), vec2(0.012, 0.0045)) * (old ? 1.6 : 0.8);
	
	c *= 1.0 - vec3(0.34, 0.38, 0.38) * far * front * inOval(side, vec2(0.0, 1.6125), vec2(0.0135, 0.003) + dot_ * vec2(0.2, 0.5));
	c *= 1.0 - vec3(0.2, 0.22, 0.22) * far * front * inOval(side, vec2(0.0, 1.5755), vec2(0.014, 0.002) + dot_ * vec2(0.2, 0.5));
	float t = (side.x - 0.0168) / 0.0294;
	if (front > 0.3 && t > -0.3 && t < 1.4 && abs(r.y - ${Q(y[1])}) < 0.02) {
		float fold = r.y - lidLine(t, true) - 0.0036;
		float over_ = smoothstep(-0.05, 0.2, t) * smoothstep(1.2, 0.85, t);
		if (!told) c *= 1.0 - vec3(0.3, 0.34, 0.32) * near * over_ * exp(-fold * fold / 1.4e-6);
		if (!cut) c = paintedEye(c, side, t, dot_, man);
		else if (!told) c = mix(c, vec3(0.05, 0.03, 0.025), (man ? 0.35 : 0.6) * over_ * smoothstep(0.0011, 0.0002, abs(r.y - lidLine(t, true) - 0.0003)));
	}
	float brow = front * (told ? ownBrow(vRest, dot_, man, old, child) : browAt(r, dot_, man) * (child ? 0.6 : 1.0));
	if (told) c = mix(c, min(hair * 0.8, skin * 0.4) + 0.006, brow * (man ? 0.86 : 0.74));
	else c = mix(c, min(hair * 0.75, skin * 0.42) + 0.008, brow * (man ? 0.7 : 0.55));
	standsOut += 0.0003 * brow * near;
	float line, high;
	float lips = lipsAt(r, dot_, man, line, high) * front;
	
	if (told && cut) {
		
		lips = vLock.x + 0.1 * (flesh3(vec3(vRest.x * 700.0, vRest.y * 260.0, 4.0)) - 0.5) * near;
		lips = smoothstep(0.22, 0.85, lips) * front * step(r.y, 1.63);
		
		lips *= mix(1.0, 0.4, smoothstep(0.018, 0.0255, side.x)) * smoothstep(1.5965, 1.5935, vRest.y - 0.12 * side.x);
		
		line = lips * smoothstep(0.86, 0.94, vLock.x) * smoothstep(0.0003, 0.0009, px);
		high = 0.01;
		float hole = smoothstep(0.1, 0.34, vLock.y) * smoothstep(1.5925, 1.5965, vRest.y) * front * step(r.y, 1.63);
		c = mix(c, skin * vec3(0.16, 0.06, 0.05), 0.85 * hole);
		skyHere *= 1.0 - 0.6 * hole;
	}
	else if (told) lips *= 0.6;
	float lipstick = man || child ? 0.0 : 0.75 * smoothstep(0.76, 0.8, fract(vSeed * 5.3));
	float grain = flesh3(vec3(r.x * 900.0, r.y * 160.0, 1.0)) - 0.5;
	vec3 bare = told ? c * mix(vec3(0.84, 0.6, 0.6), vec3(0.8, 0.52, 0.54), fract(vSeed * 29.3)) : skin * vec3(0.8, 0.5, 0.48);
	vec3 lip = mix(bare, skin * vec3(0.7, 0.24, 0.26), lipstick) * (1.0 + 0.16 * grain * near);
	c = mix(c, lip, lips * (man ? 0.62 : 0.78) * (old ? 0.75 : 1.0));
	standsOut += lips * near * grain * 0.0003;
	c = mix(c, skin * vec3(0.2, 0.08, 0.07), 0.86 * front * line);
	c = mix(c, skin * vec3(0.12, 0.05, 0.045), 0.62 * near * inOval(side, vec2(0.0068, 1.6138), vec2(0.0036, 0.0014)) * step(r.z, -0.088) * (told ? 0.0 : 1.0));
	if (old) c = aged(c, r, side, front, near);
	gloss = mix(0.64, 0.5, front * max(inOval(side, vec2(0.0, 1.69), vec2(0.035, 0.022)), inOval(side, vec2(0.0, 1.638), vec2(0.011, 0.03))));
	
	float inner = lips * max(smoothstep(0.0036, 0.0012, abs(high)), told ? 0.0 : smoothstep(0.014, 0.021, side.x));
	c *= 1.0 - 0.22 * inner * near;
	gloss = mix(mix(gloss, 0.42 - 0.1 * lipstick, lips), 0.85, inner);
	if (man && !told) c = bearded(c, r, side, hair, lips, px);
	if (told) c = r.z > -0.09 ? mix(scalpPaint(c, vRest, hair, scalpHere(vLock.xy, vRest) + (child ? 0.055 : 0.0), man && !child, px), c, bareEar(vLock.xy, vRest)) : c;
	else if (ear < 0.5 && r.y > 1.62) c = templed(c, r, hair, man && !child, px);
	if (!told) return openMouth(c, r, drawn);
	
	float face = smoothstep(1.503, 1.55, vRest.y);
	gloss = mix(0.66, gloss, face);
	c = mix(throat, c, face);
	
	return man && !child ? beardPaint(c, vRest, hair, lips, px) : c;
}
 
vec3 eyePaint(vec3 r) {
	if (${Z(b.measured)}) return ballPaint(r);
	
	float beat = floor(uTime / 1.7 + vSeed * 40.0);
	vec2 look = vec2(0.0022, 0.0009) * (vec2(cityHash(vec2(beat, vSeed)), cityHash(vec2(vSeed, beat))) - 0.5);
	float side = r.x > 0.0 ? 1.0 : -1.0;
	vec2 at = vec2(r.x - ${Q(y[0])} * side, r.y - ${Q(y[1])}) - look;
	float d = length(at), kind = fract(vSeed * 3.77);
	
	vec3 iris = kind < 0.42 || vUnder.g < 0.24 ? vec3(0.07, 0.034, 0.015) : kind < 0.76 ? vec3(0.1, 0.16, 0.21) : kind < 0.9 ? vec3(0.1, 0.11, 0.05) : vec3(0.15, 0.16, 0.16);
	float rays = 0.62 + 0.76 * cityNoise(vec2(atan(at.y, at.x) * 11.0, d * 260.0));
	
	float rim = smoothstep(0.0055, 0.0125, abs(at.x));
	vec3 c = mix(vec3(0.5, 0.455, 0.425), vec3(0.4, 0.24, 0.2), rim) * (1.0 - 0.3 * rim);
	c = mix(c, iris * rays, smoothstep(0.0062, 0.0055, d));
	c *= 1.0 - 0.65 * smoothstep(0.0044, 0.0057, d) * smoothstep(0.0066, 0.0059, d);
	c = mix(c, vec3(0.005), smoothstep(0.0024, 0.0019, d));
	gloss = 0.08;
	
	float t = (abs(r.x) - 0.0168) / 0.0294;
	float under = lidLine(t, true) - r.y, over_ = r.y - lidLine(t, false);
	if (min(under, over_) < -0.0014) discard;
	return c * (0.32 + 0.68 * smoothstep(-0.0002, 0.0036, under)) * (0.7 + 0.3 * smoothstep(0.0, 0.0012, over_));
}
`,Fa=`
 
float thinHere = 0.0;
 
float flesh3(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	vec2 a = i.xy + i.z * vec2(37.0, 17.0), b = a + vec2(37.0, 17.0);
	return mix(
		mix(mix(cityHash(a), cityHash(a + vec2(1, 0)), f.x), mix(cityHash(a + vec2(0, 1)), cityHash(a + vec2(1, 1)), f.x), f.y),
		mix(mix(cityHash(b), cityHash(b + vec2(1, 0)), f.x), mix(cityHash(b + vec2(0, 1)), cityHash(b + vec2(1, 1)), f.x), f.y), f.z);
}
float inOval(vec2 p, vec2 at, vec2 size) {
	vec2 d = (p - at) / size;
	return 1.0 - smoothstep(0.6, 1.3, dot(d, d));
}
 
vec3 blooded(vec3 c, float much) {
	vec3 red = mix(vec3(0.98, 0.86, 0.84), vec3(1.03, 0.77, 0.73), smoothstep(0.08, 0.4, c.g));
	return c * mix(vec3(1.0), red, much);
}
 
float freckles(vec3 r, float own, float patchy) {
	float most = 0.0;
	for (int k = 0; k < 2; k++) {
		vec3 q = r.yzx * (k == 0 ? 210.0 : 330.0) + r.zxy * 47.0 + own + float(k) * 7.3, cell = floor(q);
		float a = cityHash(cell.xy + cell.z * 3.7), b = cityHash(cell.yz + cell.x * 1.9 + 5.1), d = cityHash(cell.zx + cell.y * 2.3 + 9.3);
		float size = 0.12 + 0.24 * d * d;
		most = max(most, step(fract(a * 7.0 + b), 0.95 * patchy) * smoothstep(size, size * 0.35, length(fract(q) - 0.3 - 0.4 * vec3(a, b, d))));
	}
	return most;
}
 
vec3 bareSkin(vec3 skin, vec3 r, float px) {
	float own = vSeed * 31.0;
	float blood = flesh3(r * 34.0 + own), patchy = flesh3(r * 95.0 + own * 1.7);
	vec3 c = blooded(skin, 0.42 * (blood - 0.35) + 0.3 * (patchy - 0.5));
	c *= 1.0 + 0.09 * (flesh3(r * 60.0 - own) - 0.5);
	float near = 1.0 - smoothstep(0.0007, 0.0022, px);
	if (near > 0.0) {
		
		float pores = flesh3(r * 1500.0) - 0.5, deep = smoothstep(0.35, 0.75, flesh3(r * 45.0 + own * 0.3));
		standsOut += near * (pores * mix(0.000018, 0.00005, deep) + (flesh3(r * 640.0) - 0.5) * 0.00005);
		c *= 1.0 + near * 0.03 * pores;
	}
	
	vec3 cell = floor(r * 52.0 + own), middle = vec3(0.35) + 0.3 * vec3(cityHash(cell.xy + cell.z * 3.7), cityHash(cell.yz + 5.1), cityHash(cell.zx + 9.3));
	float round_ = length((fract(r * 52.0 + own) - middle) / 52.0);
	float mole = step(0.72, cityHash(cell.xz * 1.7 + cell.y * 0.31)) * smoothstep(0.0017, 0.001, round_) * (1.0 - smoothstep(0.002, 0.004, px));
	float freckled = step(0.92, fract(vSeed * 13.31)) * smoothstep(0.2, 0.34, skin.g);
	if (freckled > 0.0) freckled *= px < 0.003 ? freckles(r, own, blood) * (1.0 - smoothstep(0.0015, 0.003, px)) : 0.0;
	mole = max(0.55 * mole, 0.42 * freckled);
	
	c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.1, 0.99, 0.9), 0.2);
	return c * mix(vec3(1.0), vec3(0.66, 0.5, 0.42), mole);
}
 
vec3 fingerTip(vec3 c, vec3 skin, float px) {
	float along = vLock.y * 1.2, soft_ = 0.012 + px * 45.0;
	c = blooded(c, 0.5 * smoothstep(0.1, 0.7, along));
	if (vLock.x < 0.02) return c;
	float across = abs(vLock.x - 0.5) / 0.33, t = (along - 0.4) / 0.6;
	
	float bow = 0.12 * across * across;
	float edge = min(min((1.0 - across) * 0.6, t - bow), 1.0 - t - 1.6 * bow);
	float nail = smoothstep(-soft_, soft_, edge);
	c *= 1.0 - 0.3 * smoothstep(0.09 + soft_, 0.0, abs(edge)) * (1.0 - nail);
	vec3 plate = mix(blooded(skin, 0.6), vec3(0.62, 0.46, 0.41), 0.35);
	plate = mix(plate, plate * 1.12 + 0.03, 0.6 * smoothstep(0.05, 0.0, t - 0.22 + 0.4 * across * across));
	plate = mix(plate, vec3(0.6, 0.56, 0.5), 0.75 * smoothstep(0.86, 0.9, t + bow));
	gloss = mix(gloss, 0.34, nail);
	standsOut += 0.00025 * nail;
	return mix(c, plate, nail);
}
 
vec3 limbPaint(vec3 skin, vec3 r, float px) {
	bool arm = vLimb.x > 0.5 && vLimb.x < 1.5;
	if (vCode >= ${ze} && arm && r.y < 0.93) {
		float knit = strands(r.xy * 420.0 + r.z * 300.0, px * 420.0);
		standsOut = knit * 0.0006;
		gloss = 0.85;
		return mix(vec3(0.03, 0.031, 0.035), vec3(0.075, 0.05, 0.035), step(0.7, fract(vSeed * 31.7))) * (1.0 + 0.4 * knit);
	}
	fleshy = 1.0;
	
	if (arm) skyHere = max(skyHere, mix(0.8, 0.94, smoothstep(0.905, 0.86, r.y)));
	vec3 c = bareSkin(skin, r, px);
	if (vLimb.x > 0.5) c *= vec3(0.9, 0.87, 0.86);
	float joint = max(smoothstep(0.045, 0.0, abs(r.y - 1.142)) * step(0.0, r.z), smoothstep(0.05, 0.0, abs(r.y - 0.49)) * step(r.z, 0.0));
	if (arm && r.y < 0.93) {
		
		float knuckle = max(smoothstep(0.012, 0.003, abs(r.y - 0.802)), smoothstep(0.013, 0.004, abs(r.y - 0.765)));
		c = blooded(c, 0.2 * smoothstep(0.93, 0.84, r.y) + 0.3 * knuckle + 0.2 * smoothstep(0.76, 0.735, r.y));
		thinHere = 0.5 * smoothstep(0.8, 0.76, r.y);
		float vein = 1.0 - smoothstep(0.0, 0.14, abs(cityNoise(vec2(r.z * 85.0 + vSeed * 9.0, r.y * 26.0)) - 0.5));
		float back = smoothstep(0.002, 0.012, abs(r.x) - 0.188) * smoothstep(0.8, 0.82, r.y) * smoothstep(0.93, 0.9, r.y);
		standsOut += 0.00022 * vein * back;
		c *= 1.0 - vec3(0.05, 0.025, 0.01) * vein * back;
	}
	c = blooded(c, 0.55 * joint);
	gloss = 0.66;
	if (arm && (vCode / ${oe.nail}) % 2 == 1) {
		c = mix(c * vec3(1.12, 0.94, 0.9), vec3(0.66, 0.5, 0.45), 0.4);
		gloss = 0.32;
	}
	return arm && vLock.y > 0.02 ? fingerTip(c, skin, px) : c;
}
`,Ia=`
	if (fleshy > 0.5) {
		
		reflectedLight.indirectDiffuse *= vec3(1.25, 1.18, 1.13);
		#if NUM_DIR_LIGHTS > 0
			float leans = dot(normal, directLight.direction);
			vec3 wander = vec3(0.23, 0.13, 0.085) * (1.0 + 0.9 * thinHere);
			vec3 spread = max((vec3(leans) + wander) / ((1.0 + wander) * (1.0 + wander)), 0.0);
			
			vec3 past = pastChin((vec4(directLight.direction, 0.0) * viewMatrix).xyz);
			reflectedLight.directDiffuse += (spread * past - max(leans, 0.0)) * directLight.color * cityLit
				* mix(1.0, skyHere, 0.35) * BRDF_Lambert(diffuseColor.rgb);
			reflectedLight.directDiffuse = max(reflectedLight.directDiffuse, vec3(0.0));
			reflectedLight.directSpecular *= past;
		#endif
		
		float edgeOn = smoothstep(0.6, 0.15, abs(dot(normal, normalize(vViewPosition))));
		reflectedLight.directSpecular *= mix(0.72, 0.2, edgeOn);
		reflectedLight.indirectSpecular *= mix(0.6, 0.15, edgeOn);
	}
`,$=e=>e.toFixed(5),La=2*Math.PI*De,Ra=Ee.findIndex(e=>e.parted),za=e=>Ee.map(t=>`vec4(${e(t).map($).join(`, `)})`).join(`, `),Ba=Re.map(e=>`vec3(0.0, ${$(e.y)}, ${$(e.z)})`),Va=`
 
const vec4 COMB_AT[${Ee.length}] = vec4[${Ee.length}](${za(e=>[e.x,e.y,e.z,e.up])});
const vec3 COMB_ON[${Ee.length}] = vec3[${Ee.length}](${za(e=>[e.back,e.swirl,e.to]).replaceAll(`vec4`,`vec3`)});
 
const vec2 SHEET_AT[${Pe.length}] = vec2[${Pe.length}](${Pe.map(e=>`vec2(${$(-e.reach)}, ${$(2*e.reach/e.columns)})`).join(`, `)});
 
vec2 strandAt(vec3 at, int comb) {
	vec3 heart = vec3(${m.map($).join(`, `)}), r = heart + normalize(at - heart) * ${$(Ke)};
	vec4 c = COMB_AT[comb];
	vec3 d = COMB_ON[comb];
	float x = r.x - c.x, y = r.y - c.y, z = r.z - c.z;
	if (comb >= ${Ra}) {
		float side = x < 0.0 ? -1.0 : 1.0, drop = max(-y, 0.0);
		float ahead = 1.0 - smoothstep(-0.08, -0.02, r.z);
		float far = z > 0.0 ? length(vec2(x, z)) : abs(x);
		float lean = z > 0.0 ? x / max(far, 0.00001) : side;
		float base = z > 0.0 ? atan(x, z) * ${$(De)} : side * (${$(Math.PI/2*De)} - z + 0.6 * drop * ahead);
		return vec2((base + lean * (c.w * min(far, 0.07) + d.x * drop)) / ${$(La)}, far + drop);
	}
	float high = y * d.x - z * c.w, on = y * c.w + z * d.x;
	float round_ = length(vec2(x, high));
	float turn = atan(x, high) / 6.2831853 + d.y * exp(-(round_ / 0.03) * (round_ / 0.03));
	return vec2(turn, 0.1 * atan(round_, -d.z * on));
}
 
vec3 coilAt(vec3 r, int which) {
	vec3 c = r - (which == 0 ? ${Ba.join(` : `)});
	float round_ = atan(c.x, c.y), coil = atan(length(c.xy), c.z) / ${$(Te)} - round_ / 6.2831853;
	float off = coil - floor(coil + 0.5);
	return vec3(coil * 0.05 + 0.3, 0.02 * round_ + 0.03 * floor(coil), exp(-(off / 0.13) * (off / 0.13)));
}
 
vec2 combs(vec2 at, float many, float lean) {
	float x = at.x * many, fade = 1.0 - smoothstep(0.3, 0.9, lean * many);
	if (fade <= 0.0) return vec2(0.0);
	vec2 i = vec2(floor(x), floor(at.y)), f = vec2(fract(x), fract(at.y));
	vec2 u = f * f * (3.0 - 2.0 * f);
	float a = mod(i.x, many), b = mod(i.x + 1.0, many);
	float low = mix(cityHash(vec2(a, i.y)), cityHash(vec2(a, i.y + 1.0)), u.y);
	float high = mix(cityHash(vec2(b, i.y)), cityHash(vec2(b, i.y + 1.0)), u.y);
	return vec2(mix(low, high, u.x) - 0.5, (high - low) * 6.0 * f.x * (1.0 - f.x) * many) * fade;
}
 
vec3 asSeen(vec3 way, vec3 flat_) {
	vec3 a = dFdx(-vViewPosition), p = dFdx(vRest), q = dFdy(vRest), e1 = p / max(length(p), 1e-20), e3 = cross(p, q);
	e3 /= max(length(e3), 1e-20);
	vec3 E1 = a / max(length(a), 1e-20);
	return dot(way, e1) * E1 + dot(way, cross(e3, e1)) * cross(flat_, E1) + dot(way, e3) * flat_;
}
 
vec3 strandOver(vec3 n, bool onHead) {
	vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), flat_ = cross(a, b);
	flat_ /= max(length(flat_), 1e-20);
	vec3 run = cross(flat_, acrossLean.x * cross(b, flat_) + acrossLean.y * cross(flat_, a));
	run /= max(length(run), 1e-20);
	if (!onHead) return run - n * dot(n, run);
	
	
	return cross(n, cross(run, asSeen(normalize(vRest - vec3(${m.map($).join(`, `)})), flat_)));
}
 
vec3 strandDown(vec3 n, vec3 told_, float side) {
	float up = smoothstep(0.35, 0.7, dot(n, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
	if (up <= 0.0) return told_;
	vec3 flat_ = cross(dFdx(-vViewPosition), dFdy(-vViewPosition)), back = vec3(vRest.x, 0.0, vRest.z - ${$(Oe)});
	vec3 run = asSeen(back.z > 0.0 ? back / max(length(back), 1e-4) : vec3(side, 0.0, 0.0), flat_ / max(length(flat_), 1e-20));
	run -= n * dot(n, run);
	return mix(told_, run / max(length(run), 1e-4), up);
}
`,Ha={full:2.3,least:1,tall:1.5,sharp:1.6,first:14},[Ua,Wa]=[19,16],Ga=pe.indexOf(`ground`),Ka=`
uniform highp sampler2DArray uStrands;
 
float sleek = 0.5;
 
float glints = 1.0;
 
vec4 painted(vec2 at, int lock, vec2 dx, vec2 dy) {
	
	return textureGrad(uStrands, vec3(at, float(lock)), dx * 0.8, dy * 0.8);
}
 
vec3 strandTone(vec3 hair, vec4 s, float v, float deep) {
	
	float fair = smoothstep(0.03, 0.35, dot(hair, vec3(0.3333)));
	
	float white = smoothstep(0.35, 0.75, dot(hair, vec3(0.3333)));
	hair *= mix(1.0, 0.74, white);
	float hollow = mix(mix(0.5, mix(0.78, 0.6, white), fair), 1.06, smoothstep(0.1, 0.8, s.b));
	float root = mix(1.0 - deep * (1.0 - 0.5 * fair), 1.0, smoothstep(0.0, 0.55, v));
	bends = 1.1 * (s.a - 0.5);
	hairy = 1.0;
	glints = mix(0.55, 1.3, smoothstep(0.25, 0.75, s.b)) * (0.4 + 1.2 * s.g);
	return greyed(hair, s.a - 0.5 + 0.8 * (s.g - 0.5)) * (2.0 * s.g) * hollow * root;
}

${Va}
 
bool isSkin() { return isTuft() && (vCode / ${D.under}) % 2 == 1 && !isBeard(); }
 
float faced = 1.0;
 
float sideOf = 1.0;
 
float waved(vec2 at, int lies, float own, float px) {
	if (lies == ${w.curls}) return 0.0074 * (1.0 - smoothstep(0.0012, 0.0034, px)) * sin(at.y * 420.0 + 9.0 * cityNoise(vec2(at.y * 30.0 + own, combs(at, 60.0, px).x * 3.0)));
	float wave = combs(vec2(at.x, at.y * 11.0 + own), 30.0, px * 1.8).x * 0.008;
	if (lies != ${w.waves} && lies != ${w.perm}) return wave;
	
	float each = lies == ${w.waves} ? 0.08 : 0.044, far = lies == ${w.waves} ? 0.0065 : 0.0056;
	float turn = 6.2831853 * (at.y / each + 1.1 * combs(vec2(at.x, at.y * 5.0 + own), 16.0, px * 1.8).x);
	return wave + far * (1.0 - smoothstep(0.12, 0.34, px / each)) * sin(turn);
}
 
vec3 skinAt(vec3 r, int what, int id) {
	if (what == ${E.knot}) return coilAt(r, id);
	if (what == ${E.volume}) return vec3(strandAt(r, id % 16), 0.0);
	vec2 from = SHEET_AT[(id % ${be.wavy}) / ${be.kind}];
	return vec3(from.x + (float(id % ${be.kind}) + vLock.x) * from.y, 1.765 - r.y + length(vec2(r.x, max(r.z - 0.045, 0.0))), 0.0);
}
 
vec4 strandsAlong(vec2 at, float shorter, float own, float px) {
	vec2 one = vec2(${Ua.toFixed(1)}, shorter * ${(1/Ye.tall).toFixed(3)}), two = vec2(${(-Wa).toFixed(1)}, 0.9 * one.y);
	
	vec2 most = 9.0 * px * vec2(1.77, 1.0);
	vec2 dx = clamp(vec2(acrossLean.x, dFdx(at.y)), -most, most), dy = clamp(vec2(acrossLean.y, dFdy(at.y)), -most, most);
	float turns = smoothstep(-0.12, 0.12, combs(vec2(at.x, at.y * 22.0 + own), 31.0, 0.0).x);
	return mix(painted(at * one + vSeed * vec2(3.0, 7.0), ${Ga}, dx * one, dy * one),
		painted(at * two + vSeed * vec2(5.0, 11.0) + 0.37, ${Ga}, dx * two, dy * two), turns);
}
 
vec3 underPaint(vec3 hair, vec3 r, float px) {
	int what = (vCode / ${D.width}) % 4, id = vCode / ${D.id};
	int lies = what == ${E.volume} ? id / 16 : what == ${E.sheet} && id >= ${be.wavy} ? ${w.waves} : ${w.long};
	bool isShort = lies == ${w.short} || lies == ${w.perm};
	float own = floor(vSeed * 97.0) * 3.0;
	vec3 on = skinAt(r, what, id);
	vec2 at = vec2(on.x + (what == ${E.knot} ? 0.0 : waved(on.xy, lies, own, px)), on.y);
	acrossLean = vec2(dFdx(at.x), dFdy(at.x));
	
	acrossLean -= floor(acrossLean + 0.5);
	vec4 s = strandsAlong(at, isShort ? 1.8 : 1.0, own, px);
	
	float lean = max(length(acrossLean), 0.5 * px);
	vec4 calm = textureLod(uStrands, vec3(0.5, 0.5, ${Ga}.0), 12.0);
	
	float fine_ = lies == ${w.curls} ? 2.6 : 1.0;
	s = mix(s, vec4(s.r, calm.gba), 0.85 * smoothstep(0.003, 0.009, fine_ * max(px, 0.35 * lean)));
	
	float runs_ = isShort ? 3.4 : 1.0;
	vec2 a = combs(vec2(at.x, at.y * 6.0 * runs_ + own), 40.0, lean), b = combs(vec2(at.x, at.y * 9.0 * runs_ + own + 5.0), 117.0, lean);
	if (lies == ${w.curls}) a = b = vec2(0.0);
	float pale = smoothstep(0.06, 0.4, hair.g), low = smoothstep(-0.42, 0.1, 0.45 * a.x + 0.5 * b.x);
	float deep = mix(mix(0.68, 0.84, pale), 1.0, low) * (1.0 - mix(0.55, 0.34, pale) * on.z);
	
	foldLean = (0.0011 * a.y + 0.0005 * b.y) * mix(1.0, 0.65, pale) * (1.0 - 0.75 * smoothstep(0.0022, 0.0055, px)) * acrossLean;
	float metres = vLock.y * 0.03, hangs_ = what == ${E.sheet} ? 1.0 : 0.0;
	
	metres += (0.006 * a.x + 0.005 * b.x) * (isShort ? 1.3 : 0.8) * step(0.0001, metres);
	float full = smoothstep(${we.from.toFixed(4)}, ${we.to.toFixed(4)}, metres);
	covered = clamp((full * ${Ha.full.toFixed(1)} - ${Ha.least.toFixed(1)} + ${Ha.tall.toFixed(1)} * s.b) * ${Ha.sharp.toFixed(1)}, 0.0, 1.0)
		* min(full * ${Ha.first.toFixed(1)}, 1.0);
	sideOf = sign(on.x);
	
	float ragged = (cityNoise(vec2(at.y * 85.0, own)) + cityNoise(vec2(at.y * 260.0, own + 9.0)) - 1.0) * smoothstep(1.66, 1.7, r.y);
	
	covered = mix(covered, smoothstep(0.22, 0.4, vLock.y + 0.55 * a.x + 0.5 * b.x + 0.5 * (s.b - 0.6) + 0.5 * ragged), hangs_);
	
	float open_ = 1.0 - smoothstep(0.02, 0.22, faced);
	covered *= smoothstep(0.0, 1.0, 1.0 - open_ * (0.62 - 0.5 * a.x - 1.1 * b.x - 1.2 * (s.b - 0.6)));
	if (covered < 0.12) discard;
	runs = vLock.zw;
	lets = 0.7 * vShade;
	skyHere = mix(0.35, 1.0, vShade) * mix(0.75, 1.0, deep);
	
	if (!gl_FrontFacing) skyHere *= 0.7;
	sleek = lies == ${w.curls} ? 0.0 : isShort ? 0.45 : 1.0;
	vec3 c = strandTone(hair, s, 1.0, 0.0) * (1.0 + dot(mix(vec2(0.1, 0.22), vec2(0.04, 0.1), pale), vec2(a.x, b.x)));
	return c * deep * mix(0.5, 1.0, vShade) + 0.004;
}
 
vec3 strandFrom(vec3 n) {
	int what = (vCode / ${D.width}) % 4;
	if (isSkin() && what != ${E.sheet}) return strandOver(n, what == ${E.volume});
	vec3 level = cross((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, n);
	level /= max(length(level), 1e-4);
	level = runs.x * level + runs.y * cross(n, level);
	return isSkin() ? strandDown(n, level, sideOf) : level;
}

 
vec3 cardPaint(vec3 hair, vec3 r, float px) {
	runs = vLock.zw;
	int lock = (vCode / ${Ce.lock}) % ${pe.length};
	float id = float(vCode / ${Ce.tone}), own = fract(id * 0.61803 + vSeed * 3.7);
	vec4 s = painted(vLock.xy, lock, dFdx(vLock.xy), dFdy(vLock.xy));
	
	vec3 level_ = cross(dFdx(vViewPosition), dFdy(vViewPosition));
	float edge = smoothstep(0.02, 0.3, abs(dot(level_, normalize(vViewPosition))) / max(length(level_), 1e-12));
	covered = clamp((s.r * edge - 0.5) * 1.4 + 0.5, 0.0, 1.0);
	
	
	covered *= mix(1.0, smoothstep(0.0, 0.3, vLock.y * (lock < 4 ? 2.4 : 1.0) + 0.55 * (s.b - 0.5)), smoothstep(0.25, 0.6, faced));
	if (covered < 0.12) discard;
	sleek = lock < 4 || lock == 8 || lock == 9 ? 1.0 : lock < 8 ? 0.45 : 0.0;
	skyHere = mix(0.35, 1.0, vShade);
	lets = (1.0 - 0.5 * s.b) * vShade;
	vec3 c = strandTone(hair, s, vLock.y, lock > 3 && lock < 8 ? 0.1 : 0.22) * (1.0 + 0.06 * (own - 0.5));
	return c * mix(0.5, 1.0, vShade) + 0.004;
}
`,qa=`
		vec3 seen = normalize(vViewPosition), smooth_ = normalize(strandFrom(normal) + 1e-5);
		vec3 strand = normalize(smooth_ + normal * bends), own = diffuseColor.rgb;
		float light_ = dot(own, vec3(0.3333)), dark_ = 1.0 - smoothstep(0.012, 0.07, light_), white_ = smoothstep(0.35, 0.7, light_);
		float pale_ = glints * mix(mix(0.6, 1.0, sleek), 1.5, dark_ * sleek) * (1.0 - 0.6 * white_), band_ = 0.1 * sleek * (1.0 - 0.7 * white_);
		
		pale_ *= 1.0 - 0.6 * dark_ * smoothstep(0.45, 0.85, dot(normal, upHere));
		#if NUM_DIR_LIGHTS > 0
			vec3 to_ = directLight.direction, half_ = normalize(seen + to_);
			float a_ = dot(normalize(strand - 0.1 * normal), half_), b_ = dot(normalize(strand + 0.16 * normal), half_), c_ = dot(normalize(smooth_ + 0.15 * normal), half_);
			float falls = dot(normal, to_), faces = smoothstep(-0.2, 0.7, falls);
			float narrow = pow(max(1.0 - a_ * a_, 0.0), mix(60.0, 26.0, dark_ * sleek)), broad = pow(max(1.0 - b_ * b_, 0.0), 9.0), band = pow(max(1.0 - c_ * c_, 0.0), 11.0);
			
			reflectedLight.directDiffuse += directLight.color * own * 0.3183 * skyHere * max((falls + 0.5) / 1.5 - max(falls, 0.0), 0.0);
			
			float behind = pow(max(dot(-seen, to_), 0.0), 4.0), rim = pow(1.0 - min(abs(dot(normal, seen)), 1.0), 2.0);
			vec3 through = own / max(max(own.r, own.g), 0.02);
			reflectedLight.directSpecular = directLight.color * skyHere * (faces * (0.022 * pale_ * narrow + (0.15 * broad * (1.0 - 0.5 * white_) + band_ * band) * (own + 0.012))
				+ behind * lets * mix(0.04, 0.4, rim) * through * (own + 0.02));
		#endif
		float up_ = dot(normalize(strand + 0.08 * normal), normalize(seen + upHere)), over_ = dot(normalize(smooth_ + 0.08 * normal), normalize(seen + upHere));
		float glance = max(1.0 - up_ * up_, 0.0), sheet_ = max(1.0 - over_ * over_, 0.0);
		reflectedLight.indirectSpecular = reflectedLight.indirectDiffuse / max(own, vec3(0.02))
			* ((own + 0.01) * (0.4 * pow(glance, 6.0) + 2.0 * band_ * pow(sheet_, 7.0)) * (1.0 - 0.5 * white_) + 0.02 * pale_ * pow(glance, mix(22.0, 12.0, dark_ * sleek)));`,Ja={man:[1.636,1.655],others:1.664},Ya=`
 
float covered = 1.0;
 
float bends = 0.0;
 
float lets = 0.0;
 
vec2 runs = vec2(1.0, 0.0);
 
bool isTuft() { return vPaint > 0.9 && vPaint < 1.9985 && vCode % 2 == 1; }
 
bool isBeard() { return isTuft() && vCode >= ${Se}; }
${Ka}
 
vec3 lockPaint(vec3 hair, vec3 r, float px) {
	if ((vCode / ${D.under}) % 2 == 1) return underPaint(hair, r, px);
	if (!isBeard()) return cardPaint(hair, r, px);
	runs = vLock.zw;
	float id = float(vCode / ${D.id}), own = fract(id * 0.61803 + vSeed * 3.7);
	vec2 at = vec2(own > 0.5 ? vLock.x : 1.0 - vLock.x, vLock.y);
	vec4 s = painted(at, ${pe.indexOf(`wisps`)}, dFdx(at), dFdy(at));
	
	vec3 level_ = cross(dFdx(vViewPosition), dFdy(vViewPosition));
	float edge = smoothstep(0.02, 0.3, abs(dot(level_, normalize(vViewPosition))) / max(length(level_), 1e-12));
	covered = clamp((s.r * edge - 0.42) * 1.5 + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.25, at.y + 0.5 * (s.b - 0.5));
	if (covered < 0.12) discard;
	skyHere = mix(0.35, 1.0, vShade);
	lets = 0.6 * vShade;
	
	float skin = 1.0 - smoothstep(0.01, 0.09, dot(hair, vec3(0.3333)));
	return strandTone(hair, s, at.y, 0.1) * (1.0 + 0.16 * (own - 0.5)) * mix(0.5 + 0.3 * skin, 1.0, vShade) + 0.004 + skin * vec3(0.034, 0.021, 0.015);
}
 
vec3 rooted(vec3 c, vec3 r, vec3 hair, float scalp, float burns, float px) {
	float round_ = atan(r.x, -r.z) * 0.09, near = 1.0 - smoothstep(0.0006, 0.002, px);
	float uneven = 0.011 * (cityNoise(vec2(round_ * 60.0 + vSeed * 30.0, 3.0)) - 0.5) + 0.005 * (cityNoise(vec2(round_ * 260.0, vSeed * 70.0)) - 0.5);
	float in_ = (scalp - 0.5) * 0.12 + uneven;
	
	in_ *= 1.0 - 0.5 * smoothstep(0.02, 0.045, r.z) * (1.0 - smoothstep(1.6, 1.64, r.y));
	
	float ends = burns > 0.5 ? mix(${Ja.man[0].toFixed(3)}, ${Ja.man[1].toFixed(3)}, fract(vSeed * 41.3)) : ${Ja.others.toFixed(3)};
	float burn = min(min(r.z + 0.04 - 0.35 * max(1.69 - r.y, 0.0), 1.2 * (r.y - ends)), 4.0 * (-0.011 - r.z)) + uneven;
	burn = min(burn, 0.02 * smoothstep(0.045, 0.058, abs(r.x)) - 0.004);
	float grows = max(smoothstep(-0.004, ${(we.skin-.004).toFixed(4)}, in_), burns * smoothstep(-0.003, 0.012, burn));
	if (grows <= 0.0) return c;
	vec2 at = vec2(round_ + 0.004 * (cityNoise(vec2(round_ * 150.0, r.y * 90.0)) - 0.5), length(vec2(r.y, r.z)));
	float single = 0.6 * strands(vec2(at.x * 1500.0, r.y * 95.0 - r.z * 60.0), px * 800.0) + strands(vec2(at.x * 560.0, r.y * 60.0 - r.z * 50.0), px * 330.0);
	float full = clamp(grows * 1.9 - 0.55 + 1.5 * single * (1.0 - 0.5 * grows), 0.0, 1.0) * smoothstep(0.0, 0.12, grows);
	gloss = mix(gloss, 0.95, full);
	fleshy *= 1.0 - full;
	
	vec2 round2 = 1.0 / vec2(${Ye.wide.toFixed(4)}, ${Ye.tall.toFixed(4)});
	vec4 s = painted(vec2(at.x, r.y - 0.7 * r.z) * round2, ${pe.indexOf(`ground`)}, vec2(px, 0.0) * round2, vec2(0.0, px) * round2);
	vec3 own = hair * (2.0 * s.g) * mix(0.72, 1.06, smoothstep(0.1, 0.8, s.b)) * (1.0 + 0.3 * smoothstep(0.15, 0.5, hair.g));
	return mix(c, own + 0.003, 0.96 * full);
}
`,Xa=`
	if (hairy > 0.5 && isTuft() && !isBeard()) {
${qa}
	} else if (hairy > 0.5 && isTuft()) {
		vec3 level = cross(upHere, normal);
		level /= max(length(level), 1e-4);
		vec3 strand = normalize(runs.x * level + runs.y * cross(normal, level) + 1e-5);
		vec3 seen = normalize(vViewPosition);
		float tuft = fract(float(vCode / ${D.id}) * 0.61803 + vSeed * 3.7) - 0.5;
		strand = normalize(strand + normal * (0.2 * tuft + bends));
		vec3 through = diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), 0.02);
		#if NUM_DIR_LIGHTS > 0
			vec3 to_ = directLight.direction, half_ = normalize(seen + to_);
			float a_ = dot(normalize(strand - 0.07 * normal), half_), b_ = dot(normalize(strand + 0.14 * normal), half_);
			float faces = smoothstep(-0.15, 0.6, dot(normal, to_));
			float narrow = pow(max(1.0 - a_ * a_, 0.0), 70.0), broad = pow(max(1.0 - b_ * b_, 0.0), 11.0);
			
			float falls = dot(normal, to_);
			reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * 0.3183 * skyHere * max((falls + 0.45) / 1.45 - max(falls, 0.0), 0.0);
			
			float behind = pow(max(dot(-seen, to_), 0.0), 5.0), rim = pow(1.0 - min(abs(dot(normal, seen)), 1.0), 2.5);
			reflectedLight.directSpecular = directLight.color * skyHere * (faces * (0.02 * narrow + 0.16 * broad * (diffuseColor.rgb + 0.01))
				+ behind * lets * mix(0.05, 0.42, rim) * through * (diffuseColor.rgb + 0.02));
		#endif
		float up_ = dot(normalize(strand + 0.08 * normal), normalize(seen + upHere));
		reflectedLight.indirectSpecular = reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.02))
			* ((diffuseColor.rgb + 0.01) * 0.45 * pow(max(1.0 - up_ * up_, 0.0), 7.0) + 0.022 * pow(max(1.0 - up_ * up_, 0.0), 24.0));
	} else`,Za=(e,t)=>`(vCode / ${e}) % ${t}`,Qa=`
 
float hairy = 0.0;
vec2 acrossLean = vec2(0.0);
 
float strands(vec2 at, float px) {
	return (cityNoise(at) - 0.5) * (1.0 - smoothstep(0.28, 0.85, px));
}
vec3 greyed(vec3 hair, float strand) {
	
	float grey = 1.0 - smoothstep(0.02, 0.09, max(hair.r - hair.b, 0.0) / max(hair.r, 0.01) * 0.3);
	float pale = step(0.08, hair.r) * grey;
	return hair * mix(1.0, 0.8 + 0.5 * smoothstep(-0.3, 0.3, strand), pale * 0.8);
}
 
vec2 combedAt(vec3 r, int kind, float side) {
	if (kind == 2) {
		
		float x = r.x - 0.03 * side, back = r.z - 0.045;
		float far = back > 0.0 ? length(vec2(x, back)) : abs(x);
		
		float low_ = 0.6 * max(1.75 - r.y, 0.0) * smoothstep(-0.02, -0.08, r.z);
		float at = back > 0.0 ? atan(x, back) * 0.085 : sign(x) * (0.1335 - back + low_);
		
		at += sign(x) * 0.9 * (abs(r.x) - 0.08) * smoothstep(1.7, 1.64, r.y);
		return vec2(at, far + 1.76 - r.y);
	}
	if (kind == 3) {
		
		float x = max(abs(r.x) - 0.04, 0.0), z = r.z + 0.075;
		return vec2(sign(r.x) * (min(abs(r.x), 0.04) + 0.085 * atan(x, max(z, 0.001))), length(vec2(x, z)) + 1.76 - r.y);
	}
	if (kind == 4) return vec2(atan(r.x, r.y - 1.665) * 0.085, r.z);
	if (kind == 5) return vec2(atan(r.x, r.z - 0.13) * 0.026, 1.7 - r.y);
	if (kind == 6) return vec2(length(r.xy - vec2(0.0, r.y > 1.68 ? 1.735 : 1.625)) + 0.35 * r.z, atan(r.x, r.y - 1.7) * 0.03);
	
	return vec2(atan(r.x, 0.03 - r.z) * 0.085, length(vec2(r.x, r.z - 0.03)) + 1.76 - r.y);
}
 
vec3 capPaint(vec3 hair, vec3 r, float px) {
	int kind = ${Za(g.kind,8)};
	float layer = float(${Za(g.shell,4)}) / 3.0, curl = float(${Za(g.curl,4)}) / 3.0;
	vec2 at = combedAt(r, kind, float(${Za(g.part,4)}) - 1.0);
	float own = vSeed * 40.0;
	
	at.x += (cityNoise(vec2(at.x * 30.0 + own, at.y * 12.0)) - 0.5) * (0.007 + 0.005 * curl);
	at.x += curl * 0.003 * sin(at.y * 95.0 + 3.0 * cityNoise(vec2(at.x * 30.0, own)));
	acrossLean = vec2(dFdx(at.x), dFdy(at.x));
	float pa = max(length(acrossLean), 0.3 * px);
	
	float cut_ = kind == 1 ? 3.2 : 1.0;
	float locks = strands(vec2(at.x * 130.0 + own, at.y * 9.0 * cut_), pa * 130.0);
	float mid = strands(vec2(at.x * 420.0, at.y * 13.0 * cut_ + own), pa * 420.0);
	float fine = strands(vec2(at.x * 1300.0, at.y * 17.0), pa * 1300.0);
	if (curl > 0.8) locks += 0.7 * strands(vec2(at.x * 90.0, at.y * 70.0), pa * 90.0);
	
	float tuft = (cityNoise(vec2(at.x * 46.0 + own, own)) - 0.5) * (kind == 1 ? mix(0.15, 0.75, smoothstep(-0.02, -0.07, r.z)) : 0.2);
	float hem = clamp((1.0 - vShade) / ${(1-dt).toFixed(2)}, 0.0, 1.0);
	
	float steep = clamp(fwidth(hem) / max(px, 1e-5) / 50.0, 0.22, 1.0);
	
	float high = 0.7 + (kind == 2 || kind == 5 ? 0.55 : 0.8) * locks + 0.55 * mid + 0.4 * fine;
	if (layer > 0.01 && layer * 0.92 > high - 0.75 * hem) discard;
	
	float dim = smoothstep(0.0015, 0.005, px);
	if (hem > mix(0.55, 0.99, dim) + steep * (tuft * (1.0 - 0.6 * dim) + (kind > 2 ? 0.45 : 1.0) * (0.4 * locks + 0.7 * mid)) + mix(0.6, 1.3, steep) * fine) discard;
	standsOut = locks * 0.0026 + mid * 0.0007 + fine * 0.0003;
	hairy = 1.0;
	
	
	float deep = mix(mix(0.6, 0.8, smoothstep(0.06, 0.3, hair.r)), 1.0, smoothstep(0.0, 0.7, layer + 0.35 * mid + 0.2 * locks + 0.22));
	vec3 c = (greyed(hair, mid + fine) * 0.97 + 0.006) * deep * (1.0 + 0.16 * locks + 0.27 * mid + 0.55 * fine);
	c *= mix(vec3(0.9), vec3(1.12, 1.08, 1.02), smoothstep(0.02, 0.3, at.y));
	if (!gl_FrontFacing) {
		
		
		float thin = smoothstep(1.56, 1.65, r.y);
		c *= mix(vec3(1.1, 1.0, 0.86), vec3(1.3, 1.22, 1.1), thin);
		skyHere = min(skyHere, mix(0.55, 0.9, thin));
		hairy = 0.0;
	}
	
	
	float into = smoothstep(mix(0.2, 0.0, dim), mix(0.8, 0.9, dim), hem);
	return mix(c, vUnder * mix(0.8, 0.62 + 0.26 * into, dim), (kind == 1 ? mix(0.4, 0.9, dim) : 1.0) * smoothstep(1.52, 1.6, r.y) * mix(0.5, 0.95, dim) * into);
}
${Ya}`,$a=`
${Xa}
	if (hairy > 0.5) {
		vec3 stepX = dFdx(-vViewPosition), stepY = dFdy(-vViewPosition);
		vec3 leanX = cross(stepY, normal), leanY = cross(normal, stepX);
		vec3 strand = cross(normal, acrossLean.x * leanX + acrossLean.y * leanY);
		strand /= max(length(strand), 1e-12);
		vec3 seen = normalize(vViewPosition);
		#if NUM_DIR_LIGHTS > 0
			float along_ = dot(strand, normalize(seen + directLight.direction));
			float lean_ = along_ + 0.13;
			float band = 0.013 * pow(max(1.0 - along_ * along_, 0.0), 45.0);
			float broad = 0.2 * pow(max(1.0 - lean_ * lean_, 0.0), 14.0);
			float faces = smoothstep(-0.1, 0.5, dot(normal, directLight.direction));
			reflectedLight.directSpecular = directLight.color * faces * (band + broad * (diffuseColor.rgb + 0.008));
		#endif
		float up_ = dot(strand, normalize(seen + upHere));
		reflectedLight.indirectSpecular += reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.02))
			* (diffuseColor.rgb + 0.008) * 0.12 * pow(max(1.0 - up_ * up_, 0.0), 10.0);
	}
`,eo=`
varying vec3 vTint;
varying vec3 vRest;
varying float vShade;
varying float vPaint;
varying float vSeed;
varying vec3 vUnder;
 
varying vec4 vLock;
 
varying vec3 vLimb;
flat varying int vCode;
 
float standsOut = 0.0;
 
vec2 foldLean = vec2(0.0);
float gloss = 0.9;
 
float fleshy = 0.0, skyHere = 1.0;
 
float known = 0.0;
 
float clothy = 0.0;
${Qa}
${Fa}
${va}
${_a}
${Pa}
${ja}

 
float seamAt(float off, float wide, float px) {
	float most = max(wide, px);
	return smoothstep(most, 0.3 * most, abs(off)) * wide / most;
}
vec3 knitPaint(vec3 c, vec3 r, float px) {
	float round_ = atan(r.x, 0.006 - r.z), near = 1.0 - smoothstep(0.0008, 0.0022, px);
	
	float loops = 1.0 - smoothstep(0.0005, 0.0013, px);
	
	float line = 1.7 + 0.044 * cos(round_) + 0.012 * step(0.5, fract(vSeed * 13.7));
	float ribbed = smoothstep(0.003, -0.003, r.y - line);
	float rib = 0.5 + 0.5 * cos(round_ * 118.0);
	vec2 loop_ = vec2(round_ * 34.0, r.y * 330.0);
	loop_.y += abs(fract(loop_.x) - 0.5) * 1.5;
	float stitch = (0.5 + 0.5 * cos(6.28318 * loop_.y)) * (0.35 + 0.65 * smoothstep(0.02, 0.2, 0.5 - abs(fract(loop_.x) - 0.5)));
	float wool = (cityNoise(vec2(round_ * 220.0, r.y * 1900.0)) - 0.5) * loops;
	float up = mix(mix(0.45, stitch, loops), rib, ribbed);
	standsOut = near * (mix(0.00045, 0.0011, ribbed) * up + 0.0003 * wool);
	
	float kind = fract(vSeed * 29.3);
	if (kind > 0.72) {
		float band_ = smoothstep(0.0015, 0.0, abs(r.y - line - 0.021) - 0.006);
		c = mix(c, kind > 0.86 ? vec3(0.55, 0.53, 0.49) : c * 0.35 + 0.02, band_);
	}
	c *= mix(1.0, 0.8 + 0.3 * up, near) * (1.0 + 0.2 * wool * near);
	c *= 1.0 - 0.35 * smoothstep(0.004, 0.0, abs(r.y - line)) ;
	clothy = 1.0;
	gloss = 0.95;
	return c;
}
vec3 capCloth(vec3 c, vec3 r, float px, bool peak) {
	float near = 1.0 - smoothstep(0.0004, 0.0014, px), fine = 1.0 - smoothstep(0.00015, 0.0005, px);
	float twill = abs(fract((r.x + r.y * 1.1 - r.z) * 900.0) - 0.5) - 0.25;
	standsOut = 0.00012 * twill * fine;
	c *= (1.0 + 0.25 * twill * fine) * (0.94 + 0.12 * cityNoise(r.xz * 55.0 + r.y * 40.0));
	
	float worn = 0.35 * fract(vSeed * 19.1);
	if (peak) {
		float out_ = length(vec2(r.x * 0.62, r.z + 0.012));
		float rows = abs(fract(out_ * 150.0) - 0.5) / 150.0;
		c *= 1.0 - 0.3 * seamAt(rows, 0.0006, px);
		return mix(c, c * 1.3 + 0.03, worn * smoothstep(0.15, 0.17, out_));
	}
	float round_ = atan(r.x, 0.006 - r.z), wide = length(vec2(r.x, r.z - 0.006));
	float sector = round_ / 1.0471976;
	float off = abs(sector - floor(sector + 0.5)) * 1.0471976 * wide;
	float stitched = seamAt(off - 0.0042, 0.0005, px) * step(0.35, fract(r.y * 330.0) + smoothstep(0.0004, 0.0012, px));
	c *= 1.0 - 0.45 * seamAt(off, 0.0009, px);
	c = mix(c, c * 1.35 + 0.02, 0.6 * stitched);
	standsOut -= 0.0009 * smoothstep(0.0028, 0.0, off) * near;
	
	vec2 hole = vec2((abs(fract(sector) - 0.5)) * 1.0471976 * wide, r.y - 1.752);
	c = mix(c, c * 0.12, (1.0 - smoothstep(0.0013, 0.0019, length(hole))) * near);
	c = mix(c, c * 1.3 + 0.015, smoothstep(0.0008, 0.0002, abs(length(hole) - 0.0028)) * near);
	standsOut += 0.0024 * smoothstep(0.0085, 0.006, wide) * step(1.76, r.y);
	c *= 1.0 - 0.45 * seamAt(wide - 0.0085, 0.001, px) * step(1.76, r.y);
	return c;
}
vec3 tweedPaint(vec3 c, vec3 r, float px) {
	float near = 1.0 - smoothstep(0.0004, 0.0012, px);
	
	float kind = fract(vSeed * 41.7);
	vec3 wool = kind < 0.4 ? vec3(0.11, 0.092, 0.07) : kind < 0.75 ? vec3(0.09, 0.092, 0.095) : vec3(0.05, 0.062, 0.048);
	vec2 at = vec2(atan(r.x, 0.006 - r.z) * 0.085, length(r.xz) + r.y);
	float turn = abs(fract(at.x * 60.0) - 0.5) * 2.0;
	float bone = 0.5 + 0.5 * sin(6.28318 * (at.y * 250.0 + turn * 2.6));
	float fleck = mix(0.5, cityNoise(at * 900.0), near), cloud = cityNoise(at * 70.0) - 0.5;
	c = mix(wool, c, 0.15) * mix(1.0, 0.7 + 0.55 * bone + 0.3 * (fleck - 0.5), near) * (1.0 + 0.25 * cloud);
	standsOut = near * 0.0002 * (bone + fleck);
	clothy = 1.0;
	gloss = 0.95;
	return c;
}
vec3 strawPaint(vec3 c, vec3 r, float px) {
	float near = 1.0 - smoothstep(0.0007, 0.0024, px);
	float round_ = atan(r.x, 0.006 - r.z), wide = length(vec2(r.x, r.z - 0.006));
	bool isBrim = wide > 0.104 || r.y < 1.705;
	
	if (!isBrim && r.y < 1.738 + 0.004 * cos(round_)) {
		float ribs = abs(fract(r.y * 700.0) - 0.5);
		standsOut = 0.00012 * ribs * near;
		gloss = 0.5;
		return c * (0.9 + 0.2 * ribs * near);
	}
	float row_ = (isBrim ? wide : r.y * 0.8 - wide * 0.6) * 210.0;
	float lean = fract(row_) - 0.5, plait = round_ * 95.0;
	float weave = sin(plait * 1.0 + lean * 5.0 * sign(fract(floor(row_) * 0.5) - 0.25));
	float light = cityHash(vec2(floor(row_), floor(plait * 0.32))) - 0.5;
	standsOut = near * (0.0007 * (1.0 - 4.0 * lean * lean) + 0.0004 * weave);
	vec3 straw = mix(vec3(0.6, 0.43, 0.22), vec3(0.68, 0.56, 0.37), fract(vSeed * 7.7));
	straw *= (1.0 + near * (0.16 * weave + 0.22 * light)) * (1.0 - 0.4 * near * smoothstep(0.32, 0.5, abs(lean)));
	gloss = 0.6;
	return straw;
}
 
vec3 hatPaint(vec3 c, vec3 r, float px) {
	skyHere = mix(0.25, 1.0, vShade);
	gloss = 0.86;
	if (vCode == ${ve.knit}) return knitPaint(c, r, px);
	if (vCode == ${ve.tweed}) return tweedPaint(c, r, px);
	if (vCode == ${ve.straw}) return strawPaint(c, r, px);
	return capCloth(c, r, px, vCode == ${ve.peak});
}

${Ea}
 
vec3 shaped(vec3 n) {
	
	if (hairy > 0.5 && isTuft() && !gl_FrontFacing) n = -n;
	vec3 across = dFdx(-vViewPosition), up = dFdy(-vViewPosition);
	vec3 a = cross(up, n), b = cross(n, across);
	float area = dot(across, a);
	vec3 lean = sign(area) * ((dFdx(standsOut) + foldLean.x) * a + (dFdy(standsOut) + foldLean.y) * b);
	
	float most = abs(area) * 0.9;
	lean *= min(1.0, most / max(length(lean), 1e-12));
	return normalize(max(abs(area), 1e-12) * n - lean);
}
`,to=`
	vec3 cloth = vTint;
	float personPx = max(length(fwidth(vRest)), 1e-5);
	
	skyHere = 0.42 + 0.58 * vShade;
	if (vPaint < 0.9) {
		cloth = vRest.y > 1.5 && vLimb.x < 0.5 ? facePaint(vTint, vRest, personPx) : limbPaint(vTint, vRest, personPx);
		if (vRest.y > 1.36 && vLimb.x < 0.5) underChin(false);
		diffuseColor.a = covered;
	} else if (vPaint < 1.9985) {
		skyHere = 1.0;
		vec3 own = isBeard() ? beardHair(vTint, vRest) : pepper(vTint, vRest, personPx);
		faced = abs(dot(normalize(vNormal), normalize(vViewPosition)));
		cloth = isTuft() ? lockPaint(own, vRest, personPx) : capPaint(vTint, vRest, personPx);
		diffuseColor.a = covered;
		known = gl_FrontFacing ? 0.5 : 0.85;
		gloss = 0.6;
	} else if (vPaint < 3.9 || (vPaint > 11.5 && vPaint < 12.5)) {
		cloth = clothPaint(vTint, vRest, personPx);
		if (vRest.y > 1.36) underChin(true);
	} else if (vPaint < 4.9) cloth = shoePaint(vTint, vRest);
	else if (vPaint > 6.9 && vPaint < 7.9 && vCode > 2) cloth = hatPaint(vTint, vRest, personPx);
	else if (vPaint < 7.9) {
		cloth *= 0.88 + 0.24 * cityNoise(vRest.xy * 60.0 + vRest.z * 50.0);
		if (vCode == 2) cloth = bagPrint(cloth, vRest);
		if (vCode == 1 && vRest.y > 1.6) {
			
			float rib = abs(sin(atan(vRest.x, vRest.z - 0.01) * 30.0));
			float seen = 1.0 - smoothstep(0.003, 0.009, personPx);
			standsOut = rib * 0.002 * seen;
			cloth *= mix(1.0, 0.72 + 0.36 * rib, seen) * (1.0 - 0.25 * smoothstep(0.006, 0.0, abs(vRest.y - 1.735)));
		}
		gloss = 0.62;
	} else if (vPaint > 12.5) {
		cloth = eyePaint(vRest);
		skyHere = 0.8;
		known = 0.6;
	} else gloss = mix(0.32, 0.8, smoothstep(0.0012, 0.0035, personPx)); 
	diffuseColor.rgb = cloth;
`,no=`
	roughnessFactor = gloss;
`,ro=`normal = shaped(normal);`,io={most:2.1,from:.02,to:.12},ao=`
	reflectedLight.indirectDiffuse *= 1.0 + ${io.most.toFixed(2)} * (1.0 - smoothstep(${io.from.toFixed(3)},
		${io.to.toFixed(3)}, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))));
`,oo=`
	
	vec3 upHere = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
	reflectedLight.indirectDiffuse *= skyHere * (1.26 - 0.26 * dot(normal, upHere));
	${ao}
	reflectedLight.indirectSpecular *= skyHere * skyHere;
	reflectedLight.directDiffuse *= mix(1.0, skyHere, 0.35);
${Ia}
${Da}
${$a}
${ya}
	known = max(known, max(0.45 * fleshy, 0.4 * clothy));
	reflectedLight.directDiffuse += known * reflectedLight.indirectDiffuse;
	reflectedLight.indirectDiffuse *= 1.0 - known;
`;export{An as A,bn as B,jr as C,Hn as D,mr as E,vn as F,an as G,Zt as H,yn as I,tn as J,j as K,gn as L,En as M,On as N,Mn as O,Tn as P,It as Q,xn as R,Ar as S,hr as T,Qt as U,Yt as V,nn as W,$t as X,on as Y,Rt as Z,V as _,no as a,ii as b,Ta as c,$i as d,Wi as f,gi as g,Ai as h,ro as i,kn as j,Jn as k,ea as l,Vi as m,io as n,ao as o,Ui as p,M as q,oo as r,eo as s,to as t,pa as u,mi as v,z as w,ci as x,_i as y,hn as z};