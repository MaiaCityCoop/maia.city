import{En as e,Fn as t,I as n,Lt as r,Rt as i,St as a,T as o,c as s,d as c,er as l,gt as u,h as d,ot as f,pt as p,r as m,s as h,yt as g}from"./BEgaXznR.js";import{i as _}from"./ChfsTlsx.js";import{i as ee,t as te}from"./_volC2w7.js";import{a as ne,r as re}from"./CiY4sv7S.js";import{n as ie,r as ae}from"./CUx_NUg_.js";import{n as oe}from"./DIAsGSzT.js";import{r as se}from"./D_lzQuKz.js";import{i as ce,o as v,r as y}from"./Bj5iP03k.js";import{a as le,i as ue,n as de,r as fe}from"./cLrHf73p.js";var[pe,b,x]=[.44,.45,.29],me=[[.89,-.215,.09,.08],[.93,-.205,.158,.125],[.99,-.19,.172,.135],[1,-.185,.182,.142],[1.08,-.145,.168,.128],[1.17,-.1,.166,.122],[1.27,-.055,.186,.128],[1.35,-.02,.198,.12],[1.4,0,.178,.1],[1.435,.015,.115,.082],[1.46,.03,.07,.07],[1.49,.04,.062,.064]],he=[[-.118,.02,.066,-.03],[-.105,.042,.082,0],[-.08,.056,.089,.03],[-.05,.065,.088,.062],[-.02,.071,.09,.082],[.012,.074,.083,.094],[.045,.076,.089,.098],[.08,.071,.078,.091],[.108,.053,.052,.068],[.125,.02,.018,.028]];function ge(e,t,n){let r=[12,7,5][n],i=t.pedals,a=[0,1.63,i+(t.cargo?.06:.085)];if(n===2){e.of(`shirt`).bar([0,.98,i-.17],[0,1.46,i],.15,.17,5,!0);for(let n of[-1,1])e.bar([n*.2,1.38,i],[n*.26,1.06,t.bar-.13],.05,.04,3);e.of(`skin`).egg(a,[.08,.13,.1],r,3),e.of(`helmet`).egg([0,a[1]+.05,a[2]-.03],[.09,.09,.1],r,3);for(let t of[-1,1])be(e,t,i,3,n)}else{_e(e,i,n?8:18),e.of(`skin`).bar([0,1.44,i+.03],[0,1.56,i+.06],.052,.05,r),ve(e,a,n);for(let a of[-1,1])ye(e,a,i,t.bar,r),be(e,a,i,r,n)}}function _e(e,t,n){let r=me.map(([e,r,i,a],o)=>Array.from({length:n+1},(s,c)=>{let l=c%n/n*Math.PI*2,u=o>2&&o<9?1+.035*Math.sin(c*2.4+o*1.9):1,[d,f]=[Math.cos(l)*u,Math.sin(l)*u];return[Math.abs(d)**.8*Math.sign(d)*i,e+f*a*.25,t+r-f*a]}));e.of(`trousers`).grid(r.slice(0,3)),e.of(`shirt`).grid(r.slice(2))}function ve(e,[t,n,r],i){let a=i?8:16,o=he.filter((e,t)=>!i||t%2==0||t===he.length-1),s=(e,i)=>o.map(([o,s,c,l])=>Array.from({length:a+1},(u,d)=>{let f=d%a/a*Math.PI*2,[p,m]=[Math.cos(f),-Math.sin(f)],h=m>0?c:l;return[t+p*(s+e),n+o*(1+e*3),r+m*(h+e)-i]}));e.of(`skin`).grid(s(0,0));let c=s(.014,.006),l=o.length-1;if(e.of(`helmet`).grid(c,(e,t)=>{let n=(t+.5)/a*Math.PI*2;return o[e][0]>(Math.sin(n)<-.25?.078-.05*Math.abs(Math.cos(n)):-.06)||e>=l-1?`helmet`:null}),!i){e.of(`skin`).egg([t,n-.018,r+.093],[.012,.024,.017],6,5);for(let i of[-1,1])e.of(`skin`).egg([t+i*.074,n-.008,r-.006],[.009,.029,.018],6,5),e.of(`helmet`).egg([t+i*.03,n+.014,r+.0815],[.014,.0055,.006],6,4);e.of(`helmet`).egg([t,n-.066,r+.0875],[.021,.0025,.004],6,3)}}function ye(e,t,n,r,i){let a=[t*.165,1.375,n+0],o=[t*.265,1.185,(n+r)/2-.045],s=[t*.275,1.075,r-.17],c=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],l=[[c(a,o,-.12),.05],[c(a,o,.08),.066],[c(a,o,.4),.057],[c(a,o,.8),.051],[c(c(a,o,.97),c(o,s,.03),.5),.05],[c(o,s,.25),.047],[c(o,s,.7),.04],[c(o,s,.97),.037]];e.of(`shirt`);let u=e=>{let[t,n]=[l[Math.max(e-1,0)][0],l[Math.min(e+1,l.length-1)][0]],r=[n[0]-t[0],n[1]-t[1],n[2]-t[2]],a=Math.hypot(r[0],r[1],r[2]),[o,s,c]=[r[0]/a,r[1]/a,r[2]/a],u=Math.hypot(s,c),[d,f]=[c/u,-s/u],p=[u,-o*s/u,-o*c/u],[m,h]=l[e];return Array.from({length:i+1},(e,t)=>{let n=t%i/i*Math.PI*2,[r,a]=[Math.cos(n)*h,Math.sin(n)*h];return[m[0]+p[0]*r,m[1]+p[1]*r+d*a,m[2]+p[2]*r+f*a]})};e.grid(l.map((e,t)=>u(t))),e.of(`skin`).egg([t*.275,1.058,r-.135],[.038,.027,.05],Math.min(i,8),5,1.2)}function be(e,t,n,r,i){let a=t*.095,o=[a,x,n],[s,c]=t>0?[`thighL`,`shinL`]:[`thighR`,`shinR`],l=(e,t=0)=>[a,x+e,n+t];e.of(`trousers`,s,o).bar(l(.02),l(-pe),.088,.062,r,!0),e.of(`trousers`,c,o),i<2&&e.egg(l(0),[.062,.062,.062],r,5),e.bar(l(.02),l(-b*.45),.062,.057,r),e.bar(l(-b*.45),l(-b+.08),.057,.043,r,!0),e.of(`leather`,c,o),i>1||(e.egg([a,x-b-.03,n+.05],[.042,.045,.125],i?6:10,i?4:6,1.3),i||e.of(`grey`,c,o).egg([a,x-b-.066,n+.052],[.044,.014,.13],10,4,1.6))}var S={paint:0,glass:1,plastic:2,tyre:3,rim:4,chrome:5,headlight:6,taillight:7,left:8,right:9,plate:10,inside:11,display:12,white:13,blue:14,grey:15,skin:16,shirt:17,trousers:18,helmet:19,leather:20,box:21,sign:22,pane:23,bellows:24,steel:25,number:26,reverse:27},C={still:0,wheel:1,front:2,fork:3,crank:4,thighL:5,shinL:6,thighR:7,shinR:8,taxi:9},w=(e,t)=>[e[0]-t[0],e[1]-t[1],e[2]-t[2]],xe=(e,t)=>[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]],Se=(e,t)=>e[0]*t[0]+e[1]*t[1]+e[2]*t[2],T=e=>{let t=Math.hypot(...e)||1;return[e[0]/t,e[1]/t,e[2]/t]},Ce=(e,t)=>(((Math.round(e[0]*2e3)+16384)*32768+Math.round(e[1]*2e3)+8192)*65536+Math.round(e[2]*2e3)+32768)*16+t,E=class{faces=[];stuff=0;motion=0;pivot=[0,0,0];of(e,t=`still`,n=[0,0,0]){return this.stuff=S[e],this.motion=C[t],this.pivot=n,this}tri(e,t,n,r=[]){let i=xe(w(t,e),w(n,e));if(Math.hypot(...i)<1e-9)return this;let a=(e,t)=>({p:e,uv:r[t]??[0,0]}),{stuff:o,motion:s,pivot:c}=this;return this.faces.push({c:[a(e,0),a(t,1),a(n,2)],stuff:o,motion:s,pivot:c,n:i,own:T(i)}),this}quad(e,t,n,r,i){return this.tri(e,t,n,i&&[i[0],i[1],i[2]]),this.tri(e,n,r,i&&[i[0],i[2],i[3]])}grid(e,t){for(let n=0;n+1<e.length;n++)for(let r=0;r+1<e[n].length;r++){let i=t?.(n,r);if(i===null)continue;i&&(this.stuff=S[i]);let[a,o]=[e[n],e[n+1]];this.quad(a[r],a[r+1],o[r+1],o[r])}return this}box([e,t,n],[r,i,a]){let o=(o,s,c)=>[o?r:e,s?i:t,c?a:n];return this.quad(o(0,0,1),o(1,0,1),o(1,1,1),o(0,1,1)).quad(o(1,0,0),o(0,0,0),o(0,1,0),o(1,1,0)).quad(o(1,0,1),o(1,0,0),o(1,1,0),o(1,1,1)).quad(o(0,0,0),o(0,0,1),o(0,1,1),o(0,1,0)).quad(o(0,1,1),o(1,1,1),o(1,1,0),o(0,1,0)).quad(o(0,0,0),o(1,0,0),o(1,0,1),o(0,0,1))}bar(e,t,n,r=n,i=6,a=!1){let o=T(w(t,e)),s=T(xe(o,Math.abs(o[1])>.9?[1,0,0]:[0,1,0])),c=xe(o,s),l=(e,t)=>Array.from({length:i+1},(n,r)=>{let a=r%i/i*Math.PI*2,[o,l]=[Math.cos(a)*t,Math.sin(a)*t];return[e[0]+s[0]*o+c[0]*l,e[1]+s[1]*o+c[1]*l,e[2]+s[2]*o+c[2]*l]}),[u,d]=[l(e,n),l(t,r)];for(let n=0;n<i;n++)this.quad(u[n],u[n+1],d[n+1],d[n]),a&&this.tri(t,d[n],d[n+1]).tri(e,u[n+1],u[n]);return this}egg([e,t,n],[r,i,a],o=8,s=5,c=1){let l=e=>Math.sign(e)*Math.abs(e)**(1/c),u=[];for(let c=0;c<=s;c++){let d=-Math.PI/2+c/s*Math.PI;u.push(Array.from({length:o+1},(s,c)=>{let u=c%o/o*Math.PI*2,f=l(Math.cos(d));return[e+r*f*l(Math.cos(u)),t+i*l(Math.sin(d)),n-a*f*l(Math.sin(u))]}))}return this.grid(u)}add(e,t=e=>e){for(let n of e.faces){let e=n.c.map(({p:e,uv:n})=>({p:t(e),uv:n})),r=xe(w(e[1].p,e[0].p),w(e[2].p,e[0].p));this.faces.push({...n,c:e,n:r,own:T(r),pivot:t(n.pivot)})}return this}mirror(e={}){let t=e=>[-e[0],e[1],e[2]],n=Object.keys(S);for(let r of this.faces.slice()){let i=({p:e,uv:n})=>({p:t(e),uv:r.stuff===S.plate?[1-n[0],n[1]]:n}),a=[i(r.c[0]),i(r.c[2]),i(r.c[1])],o=e[n[r.stuff]];this.faces.push({...r,c:a,stuff:o?S[o]:r.stuff,pivot:t(r.pivot),n:[-r.n[0],r.n[1],r.n[2]],own:[-r.own[0],r.own[1],r.own[2]]})}return this}get triangles(){return this.faces.length}build(e=38){let t=Math.cos(e*Math.PI/180),n=this.spots(),[r,i,a,o,c,l]=[[],[],[],[],[],[]],u=0;for(let e of this.faces)for(let s of e.c){let d=n.get(Ce(s.p,e.motion)),[f,p,m]=[0,0,0];for(let n of d.faces)Se(n.own,e.own)>t&&(f+=n.n[0],p+=n.n[1],m+=n.n[2]);let h=T([f,p,m]),g=d.points.find(t=>t.stuff===e.stuff&&Se(t.n,h)>.9998&&Math.abs(t.uv[0]-s.uv[0])+Math.abs(t.uv[1]-s.uv[1])<1e-6&&t.pivot[0]===e.pivot[0]&&t.pivot[1]===e.pivot[1]&&t.pivot[2]===e.pivot[2]);g||(g={stuff:e.stuff,n:h,uv:s.uv,pivot:e.pivot,id:u++},d.points.push(g),r.push(...s.p),i.push(...h),a.push(...s.uv),o.push(e.stuff,e.motion),c.push(...e.pivot)),l.push(g.id)}let d=new s,f=(e,t,n)=>d.setAttribute(e,new h(new Float32Array(t),n));return f(`position`,r,3),f(`normal`,i,3),f(`uv`,a,2),f(`part`,o,2),f(`pivot`,c,3),d.setIndex(new h(new Uint32Array(l),1)),d}spots(){let e=new Map;for(let t of this.faces)for(let n of t.c){let r=Ce(n.p,t.motion),i=e.get(r);i?i.faces.push(t):e.set(r,{faces:[t],points:[]})}return e}},we=e=>{let{length:t,nose:n,base:r}=y[e];return{front:t/2-n,rear:t/2-n-r}},Te={bike:{...we(`bike`),pedals:-.07,bar:.36,wheel:[.35,.35],cargo:!1},cargo:{...we(`cargo`),pedals:-.46,bar:-.02,wheel:[.26,.33],cargo:!0}},Ee=.29;function De(e,t,n=!0){let r=Te[e],i=new E,a=[6,4,3][t],o=t===0;Oe(i,[0,r.wheel[0],r.front],r.wheel[0],t,r.cargo?`wheel`:`front`),Oe(i,[0,r.wheel[1],r.rear],r.wheel[1],t,`wheel`);let s=(e,t,n=.016)=>i.bar(e,t,n,n,a),c=[0,Ee,r.pedals],l=[0,.9,r.pedals-.2],u=[0,.82,r.bar-.02];if(i.of(`box`),s(c,l,.017),t===2&&!r.cargo?(s(c,u,.024),s([0,r.wheel[1],r.rear],[0,.72,r.pedals-.14],.02),s(u,[0,r.wheel[0],r.front],.018)):r.cargo?(s(c,[0,.24,r.front-.25],.028),s([0,.24,r.front-.25],[0,.55,r.front-.12],.024),s([0,.55,r.front-.12],[0,.26,r.front],.02),s([0,.3,r.pedals+.12],u,.022),Ae(i,r)):(s(c,u,.021),s([0,.72,r.pedals-.14],u,.018),s(u,[0,r.wheel[0],r.front],.014)),t<2)for(let e of[-1,1])s([e*.05,.36,r.rear],[e*.02,.72,r.pedals-.14],.009),s([e*.05,.36,r.rear],[e*.03,Ee,r.pedals],.01);if(t===2&&!r.cargo)return n&&ge(i,r,t),i;let d=[0,1.02,r.bar-.06];i.of(`plastic`),s(u,d,.014);for(let e of[-1,1])i.bar(d,[e*.29,1.04,r.bar-.15],.012,.014,a);return i.of(`leather`).egg([0,.93,r.pedals-.22],[.08,.035,.13],t?5:8,3,1.3),t===0&&ke(i,r,n),i.of(`headlight`).box([-.025,.86,r.bar+.03],[.025,.91,r.bar+.06]),i.of(`taillight`).box([-.03,.6,r.rear-.12],[.03,.64,r.rear-.1]),n&&ge(i,r,t),o&&je(i,c),i}function Oe(e,t,n,r,i){let a=[32,12,7][r],o=(e,n,r)=>{let i=e%a/a*Math.PI*2;return[t[0]+n,t[1]+Math.sin(i)*r,t[2]+Math.cos(i)*r]};e.of(`tyre`,i,t);for(let t=0;t<a;t++){let i=[[-.019,n-.03],[0,n],[.019,n-.03],[-.019,n-.03]];for(let n=0;n<(r===2?2:3);n++){let[[r,a],[s,c]]=[i[n],i[n+1]];e.quad(o(t,r,a),o(t,s,c),o(t+1,s,c),o(t+1,r,a))}}if(r===2)return;e.of(`rim`,i,t);let s=r?4:18;for(let i=0;i<s;i++){let a=i/s*Math.PI*2,o=e=>[t[0]+e,t[1]+Math.sin(a)*(n-.03),t[2]+Math.cos(a)*(n-.03)],[c,l]=[i%2?-.028:.028,r?.003:.0014];e.bar([t[0]+c,t[1],t[2]],o(0),l,l,3)}if(!r){for(let t of[-1,1])for(let r=0;r<a;r++){let[i,a]=t>0?[r,r+1]:[r+1,r];e.quad(o(i,t*.013,n-.027),o(i,t*.01,n-.05),o(a,t*.01,n-.05),o(a,t*.013,n-.027))}e.bar([t[0]-.045,t[1],t[2]],[t[0]+.045,t[1],t[2]],.018,.018,8,!0)}}function ke(e,t,n){let r=(t,n,r,i)=>{let a=Array.from({length:8},(e,a)=>{let o=r+(i-r)*a/7,[s,c]=[n+Math.sin(o)*(n+.025),Math.cos(o)*(n+.025)];return[[.028,s,t+c],[-.028,s,t+c]]});e.grid(a).grid(a.map(e=>e.slice().reverse()))};if(e.of(`plastic`),r(t.rear,t.wheel[1],1.1,3.3),t.cargo||r(t.front,t.wheel[0],.9,2.6),e.box([-.06,.74,t.rear-.18],[.06,.755,t.rear+.22]),n)for(let n of[-1,1])e.of(`leather`).egg([n*.115,.6,t.rear-.03],[.05,.165,.15],10,6,2.2)}function Ae(e,t){let[n,r]=[t.bar+.16,t.front-.18],[i,a,o,s]=[.24,.31,.3,.72];e.of(`box`);let c=(e,t,n)=>[e,t,n],l=(e,t,i)=>[c(-e,t,n-i),c(-e,t,r+i),c(e,t,r+i),c(e,t,n-i)],[u,d]=[l(i,o,0),l(a,s,.06)],f=l(a-.03,s,.03),p=l(i-.03,o+.1,-.02);for(let t=0;t<4;t++){let n=(t+1)%4;e.quad(u[n],u[t],d[t],d[n]),e.quad(d[n],d[t],f[t],f[n]),e.quad(f[n],f[t],p[t],p[n])}e.quad(p[0],p[1],p[2],p[3]),e.of(`leather`).egg([0,.6,(n+r)/2-.05],[.17,.16,.2],6,4,1.5)}function je(e,t){e.of(`steel`,`crank`,t);for(let n of[-1,1]){let r=t[1]+n*.165;e.bar([n*.05,t[1],t[2]],[n*.07,r,t[2]],.011,.009,5),e.box([n*.12-.045,r-.012,t[2]-.04],[n*.12+.045,r+.012,t[2]+.04])}e.bar([.035,t[1],t[2]],[.042,t[1],t[2]],.09,.09,12,!0)}var Me={pocket:1300,bare:700},Ne={pocket:1e3,bare:600},Pe={pocket:1300,bare:900},Fe={pocket:800,bare:400},Ie=e=>t=>(n,r)=>!!t&&Math.hypot(n-t.x,r-t.z)>e[t.rung],[Le,Re,ze]=[Ie(Ne),Ie(Pe),Ie(Fe)],[Be,Ve]=[60,400],He=1.5,Ue=class{reach;x=0;z=0;constructor(e){this.reach=e?Ne[e.rung]:1/0}follow({camera:e,above:t}){let n=e.matrixWorld.elements;if([this.x,this.z]=[n[12],n[14]],!(t>Be)||!Number.isFinite(this.reach))return;let r=Math.min((t-Be)/(Ve-Be),1),[i,a,o]=[n[10],n[9],n[8]],s=Math.hypot(o,i)||1,c=this.reach*He,l=a>0?Math.min(t*s/a,c):c;this.x-=o/s*l*r,this.z-=i/s*l*r}from(e,t){return Math.sqrt((e-this.x)**2+(t-this.z)**2)}out(e,t){return this.from(e,t)>this.reach}},We=`
vec3 outside(vec3 at, vec3 way) {
	vec4 seen = street(at, way, 0.03);
	vec3 above = textureLod(envMap, envMapRotation * toCity(way), 1.5).rgb * envMapIntensity;
	return mix(above, seen.rgb, seen.a);
}
 
float along(vec2 p, vec2 a, vec2 b) {
	vec2 w = b - a;
	return length(p - a - w * clamp(dot(p - a, w) / dot(w, w), 0.0, 1.0));
}

 
vec3 beside(vec3 seen, vec2 at, vec3 cloth, vec3 dress, float sits, vec3 day) {
	float back = along(at, vec2(-0.02, -0.72), vec2(-0.2, -0.2)) - 0.075;
	back = min(back, length(max(abs(at - vec2(-0.2, -0.02)) - vec2(0.025, 0.06), 0.0)) - 0.03);
	seen = mix(seen, cloth * day * (0.7 + 0.5 * smoothstep(-0.7, 0.0, at.y)), smoothstep(0.015, -0.01, back));
	if (sits < 0.5) return seen;
	float trunk = along(at, vec2(0.05, -0.62), vec2(-0.02, -0.29)) - 0.125;
	trunk = min(trunk, along(at, vec2(0.0, -0.26), vec2(0.22, -0.46)) - 0.045);
	trunk = min(trunk, along(at, vec2(0.22, -0.46), vec2(0.48, -0.36)) - 0.035);
	seen = mix(seen, dress * day * (0.6 + 0.8 * smoothstep(-0.6, -0.2, at.y)), smoothstep(0.012, -0.012, trunk));
	vec2 head = at - vec2(0.02, 0.0);
	float face = min(length(head / vec2(0.088, 0.115)), length((at - vec2(0.0, -0.13)) / vec2(0.05, 0.09)));
	seen = mix(seen, vec3(0.2, 0.125, 0.09) * day, 1.0 - smoothstep(0.92, 1.08, face));
	float hair = (1.0 - smoothstep(1.0, 1.1, length((head - vec2(-0.02, 0.02)) / vec2(0.1, 0.118))))
		* smoothstep(-0.03, 0.02, head.y - head.x * 0.9);
	return mix(seen, vec3(0.03, 0.022, 0.016) * day, hair);
}
vec3 cabin(vec3 at, vec3 way) {
	float head = vText.z, seat = vText.w;
	bool van = head > 1.5;
	float belt = van ? head - 0.42 : head - 0.17, roof = head + 0.33;
	float who = fract(vMove.w * 17.0);
	vec3 day = skyFill() * 0.6 + uLand * 0.17;
	vec3 cloth = who < 0.6 ? vec3(0.035) : who < 0.85 ? vec3(0.09, 0.09, 0.1) : vec3(0.3, 0.25, 0.18);
	vec3 way1 = sign(way) * max(abs(way), 1e-3);
	vec3 far = vec3(sign(way1.x) * 0.72, way1.y > 0.0 ? roof : 0.35, way1.z > 0.0 ? seat + 1.05 : seat - (van ? 0.35 : 1.75));
	vec3 t3 = max((far - at) / way1, 0.0);
	float t = min(t3.x, min(t3.y, t3.z));
	vec3 end = at + way * t;
	vec3 seen = vec3(0.05) * day;
	if (t == t3.y) seen = (way.y > 0.0 ? vec3(0.32) : vec3(0.012)) * day;
	else {
		
		float glass = smoothstep(belt - 0.02, belt + 0.03, end.y) * smoothstep(roof - 0.02, roof - 0.1, end.y);
		if (t == t3.x) glass *= smoothstep(0.04, 0.07, abs(end.z - seat + 0.12)) * smoothstep(0.04, 0.07, abs(end.z - seat + 1.1));
		if (van && t == t3.z && way.z < 0.0) glass = 0.0;
		if (glass > 0.0) seen = mix(cloth * day, outside(end, way) * vec3(0.46, 0.5, 0.47), glass);
	}
	
	float across = smoothstep(0.75, 1.1, abs(way.x) / abs(way1.z));
	vec3 ahead1 = seen;
	if (across > 0.0) for (int i = 0; i < 2; i++) {
		float x = sign(way1.x) * (i == 0 ? 0.36 : -0.36), far1 = (x - at.x) / way1.x;
		if (far1 < 0.0 || far1 > t) continue;
		vec3 h = at + way * far1;
		float sits = !lamp(64.0) && (x > 0.0 || who >= 0.66) ? 1.0 : 0.0;
		vec3 dress = x > 0.0 ? vec3(0.04, 0.055, 0.1) : vec3(0.12, 0.1, 0.09);
		seen = beside(seen, vec2(h.z - seat + 0.02, h.y - head), cloth, dress, sits, day);
	}
	vec3 along1 = seen;
	seen = ahead1;
	
	for (int i = 0; i < 4; i++) {
		int k = way.z < 0.0 ? 3 - i : i;
		if (van && k == 0) continue;
		float z = k == 0 ? seat - 0.98 : k == 1 ? seat - 0.05 : k == 2 ? seat + 0.1 : seat + 0.56;
		float ahead = (z - at.z) / way1.z;
		if (ahead < 0.0 || ahead > t) continue;
		vec3 h = at + way * ahead;
		float x = abs(h.x) - 0.36, y = h.y - head;
		if (k < 2) {
			float rest = 1.0 - smoothstep(0.02, 0.045, length(max(abs(vec2(x, y + 0.02)) - vec2(0.09, 0.05), 0.0)));
			float back = 1.0 - smoothstep(0.05, 0.075, length(max(abs(vec2(x, y + 0.5)) - vec2(0.17, 0.33), 0.0)));
			float lit = 0.75 + 0.5 * smoothstep(-0.7, 0.0, y);
			seen = mix(seen, cloth * day * lit, max(rest, back));
		} else if (k == 2 && !lamp(64.0)) {
			
			if (h.x < 0.0 && who < 0.66) continue;
			float round1 = 1.0 - smoothstep(0.9, 1.06, length(vec2(x, y + 0.03) / vec2(0.082, 0.118)));
			float body = 1.0 - smoothstep(0.88, 1.05, length(vec2(x, y + 0.48) / vec2(0.225, 0.33)));
			vec3 dress = h.x > 0.0 ? vec3(0.05, 0.07, 0.12) : vec3(0.13, 0.12, 0.11);
			seen = mix(seen, dress * day, body);
			seen = mix(seen, (y > 0.02 ? vec3(0.04, 0.03, 0.022) : vec3(0.24, 0.15, 0.11)) * day, round1);
		} else if (k == 3 && h.x > 0.0) {
			float rim = abs(length(vec2(x, (h.y - belt + 0.02) * 1.1)) - 0.175);
			seen = mix(seen, vec3(0.012) * day, 1.0 - smoothstep(0.014, 0.026, rim));
		}
	}
	seen = mix(seen, along1, across);
	
	float dark = !van && at.z < seat - 0.2 && who > 0.45 ? 0.25 : 0.7;
	return seen * dark + uLand * 0.003;
}

 
vec3 driver(vec3 seen, vec2 p, vec3 day) {
	float seat = 1.0 - smoothstep(0.03, 0.06, length(max(abs(p - vec2(0.0, 1.28)) - vec2(0.17, 0.36), 0.0)));
	seen = mix(seen, vec3(0.018) * day, seat);
	float trunk = length(max(abs(p - vec2(0.0, 1.14)) - vec2(0.12 - 0.05 * smoothstep(1.2, 1.4, p.y), 0.26), 0.0));
	float arm = along(vec2(abs(p.x), p.y), vec2(0.2, 1.34), vec2(0.27, 1.06));
	arm = min(arm, along(vec2(abs(p.x), p.y), vec2(0.27, 1.06), vec2(0.14, 0.98)) + 0.01);
	vec3 cloth = vec3(0.035, 0.05, 0.095) * (0.65 + 0.9 * smoothstep(1.0, 1.45, p.y)) * (0.8 + 1.6 * p.x);
	seen = mix(seen, cloth * day, 1.0 - smoothstep(0.085, 0.105, trunk));
	seen = mix(seen, cloth * day * 1.35, 1.0 - smoothstep(0.045, 0.06, arm));
	float collar = smoothstep(0.012, 0.0, abs(p.x) - (p.y - 1.32) * 0.35) * smoothstep(1.32, 1.34, p.y) * smoothstep(1.49, 1.47, p.y);
	seen = mix(seen, vec3(0.42) * day, collar);
	vec2 head = p - vec2(0.0, 1.6);
	float neck = length(max(abs(p - vec2(0.0, 1.48)) - vec2(0.025, 0.05), 0.0));
	float round1 = length(head / vec2(0.074 + 0.012 * smoothstep(-0.08, 0.02, head.y), 0.113));
	vec3 skin = vec3(0.3, 0.19, 0.14) * (0.45 + 0.75 * smoothstep(-0.07, 0.07, head.x));
	
	skin *= 1.0 - 0.55 * exp(-pow((head.y - 0.012) / 0.013, 2.0)) * smoothstep(0.066, 0.05, abs(abs(head.x) - 0.03) + 0.02);
	skin *= 1.0 - 0.3 * exp(-pow((head.y + 0.055) / 0.007, 2.0)) * smoothstep(0.03, 0.02, abs(head.x));
	skin *= 1.0 - 0.25 * smoothstep(0.016, 0.0, abs(head.x + 0.008)) * smoothstep(0.03, -0.03, head.y) * step(-0.035, head.y);
	seen = mix(seen, skin * day * 0.7, 1.0 - smoothstep(0.02, 0.03, neck));
	seen = mix(seen, skin * day, 1.0 - smoothstep(0.93, 1.05, round1));
	float hair = (1.0 - smoothstep(1.0, 1.1, length((head - vec2(0.0, 0.014)) / vec2(0.09, 0.116))))
		* smoothstep(0.035, 0.05, head.y + abs(head.x) * abs(head.x) * 9.0);
	return mix(seen, vec3(0.035, 0.026, 0.02) * day, hair);
}
vec3 cab(vec3 at, vec3 way) {
	
	vec3 day = skyFill() * 0.42 + uLand * 0.1;
	float own = fract(vMove.w * 23.0);
	
	float foil = smoothstep(2.44, 2.5, at.y);
	float deep = max(-way.z, 0.15);
	vec3 wall = at + way * (1.75 / deep), sit = at + way * (0.95 / deep), desk = at + way * (0.35 / deep);
	
	float door = boxed(wall.xy - vec2(0.0, 1.62), vec2(0.92, 0.5), vec2(0.12))
		* smoothstep(0.03, 0.05, abs(abs(wall.x) - 0.36));
	float up = max(way.y, 1e-3), roof = (2.36 - at.y) / up;
	float strip = smoothstep(0.13, 0.05, abs(abs(at.x + way.x * roof) - 0.5)) * smoothstep(14.0, 4.0, roof);
	vec3 seen = mix(vec3(0.05), vec3(0.09), door * smoothstep(1.2, 2.3, wall.y)) * day;
	float lit = 0.008 + 0.03 * smoothstep(1.0, 2.1, wall.y) + 0.22 * strip;
	seen += vec3(1.0, 0.9, 0.74) * uNight * door * lit * (lamp(32.0) ? 1.0 : 0.0);
	seen = mix(seen, vec3(0.1) * day, smoothstep(2.3, 2.36, wall.y));
	float side = vText.z > 0.0 ? vText.z : 0.12;
	seen = driver(seen, sit.xy - vec2(side, 0.2), day + uNight * 0.012);
	
	seen = mix(seen, vec3(0.014) * day, smoothstep(1.17, 1.14, desk.y + 0.05 * abs(desk.x)));
	float screen = boxed(desk.xy - vec2(side - 0.34, 1.2), vec2(0.11, 0.075), vec2(0.006));
	seen = mix(seen, vec3(0.012, 0.018, 0.022) * (day + 0.4), screen);
	vec2 card1 = at.xy + way.xy * (0.06 / deep) - vec2(-0.62, 1.24);
	float digits = boxed(vec2(abs(card1.x) - 0.045, card1.y), vec2(0.022, 0.045), vec2(0.004))
		- boxed(vec2(abs(card1.x) - 0.045, abs(card1.y) - 0.02), vec2(0.009, 0.011), vec2(0.003));
	seen = mix(seen, mix(vec3(0.62), vec3(0.03), digits) * day, boxed(card1, vec2(0.1, 0.065), vec2(0.004)));
	
	vec2 blind = at.xy + way.xy * (0.12 / deep);
	float hem = own < 0.6 ? 1.86 + own * 0.4 : 2.34;
	float cloth = smoothstep(hem, hem + 0.008, blind.y) * smoothstep(0.98, 0.96, abs(blind.x - 0.03));
	vec3 fabric = vec3(0.36, 0.35, 0.32) * (0.9 + 0.1 * sin(blind.y * 95.0)) * smoothstep(hem - 0.02, hem + 0.02, blind.y);
	seen = mix(seen, fabric * day * (blind.y < hem + 0.025 ? 0.5 : 1.0), cloth);
	return mix(seen * 0.85, vec3(0.004) * day, foil) + uLand * 0.002;
}

 
vec3 somebody(vec3 seen, vec2 at, float high, float own, vec3 light) {
	vec3 dress = own < 0.25 ? vec3(0.03, 0.035, 0.05) : own < 0.4 ? vec3(0.3, 0.28, 0.25)
		: own < 0.5 ? vec3(0.22, 0.05, 0.04) : own < 0.7 ? vec3(0.09, 0.13, 0.2) : vec3(0.1, 0.1, 0.09);
	float size = 0.92 + 0.16 * fract(own * 31.0);
	at /= size;
	float trunk = length(max(abs(at - vec2(0.0, high - 0.52)) - vec2(0.1, 0.17), 0.0));
	float neck = length(max(abs(at - vec2(0.0, high - 0.2)) - vec2(0.035, 0.06), 0.0));
	vec2 head = at - vec2(0.012, high - 0.06);
	float skull = length(head / vec2(0.088, 0.118));
	seen = mix(seen, dress * light * (0.7 + 0.5 * smoothstep(high - 0.8, high - 0.3, at.y)), 1.0 - smoothstep(0.1, 0.14, trunk));
	seen = mix(seen, vec3(0.32, 0.2, 0.15) * light, 1.0 - smoothstep(0.02, 0.035, neck));
	seen = mix(seen, vec3(0.42, 0.275, 0.2) * light, 1.0 - smoothstep(0.94, 1.06, skull));
	vec3 hair = fract(own * 17.0) < 0.3 ? vec3(0.22, 0.15, 0.08) : fract(own * 17.0) < 0.45 ? vec3(0.3) : vec3(0.03, 0.022, 0.016);
	float cap = (1.0 - smoothstep(0.98, 1.1, length((head - vec2(-0.018, 0.018)) / vec2(0.098, 0.118))))
		* smoothstep(-0.03, 0.02, head.y - head.x * 0.9);
	return mix(seen, hair * light, cap);
}
vec3 saloon(vec3 at, vec3 way) {
	if (vPaper.x > 0.5) return cab(at, way);
	vec3 day = skyFill() * 0.7 + uLand * 0.2;
	vec3 lamps = vec3(1.0, 0.9, 0.74) * (lamp(32.0) ? uNight * 1.05 : 0.0);
	vec3 way1 = sign(way) * max(abs(way), 1e-3);
	float near = at.x > 0.0 ? 1.0 : -1.0;
	vec3 far = vec3(sign(way1.x) * 1.06, way1.y > 0.0 ? 2.36 : 0.36, at.z + sign(way1.z) * 9.0);
	vec3 t3 = max((far - at) / way1, 0.0);
	float t = min(t3.x, min(t3.y, t3.z));
	vec3 end = at + way * t;
	
	vec3 seen = mix(vec3(0.05), vec3(0.2), smoothstep(1.0, 2.2, end.y)) * (day + lamps);
	if (t == t3.y && way.y > 0.0) {
		float strip = smoothstep(0.1, 0.06, abs(abs(end.x) - 0.5));
		seen = vec3(0.45) * (day * 0.6 + lamps * 1.3) + strip * vec3(1.0, 0.94, 0.84) * uNight * step(0.01, lamps.r) * 1.5;
	} else if (t == t3.x) {
		float glass = smoothstep(0.98, 1.02, end.y) * smoothstep(2.3, 2.26, end.y)
			* smoothstep(0.03, 0.05, abs(fract(end.z / 1.36 + 0.5) - 0.5) * 1.36);
		seen = mix(vec3(0.3) * (day * 0.7 + lamps), outside(end, way) * 0.66, glass);
	}
	for (int i = 0; i < 3; i++) {
		
		float x = near * (i == 0 ? -0.72 : i == 1 ? 0.0 : 0.72);
		float ahead = (x - at.x) / way1.x;
		if (ahead < 0.0 || ahead > t || ahead > 5.0) continue;
		vec3 h = at + way * ahead, was = seen;
		float row = floor(h.z / 0.86), own = cityHash(vec2(row, float(i) * near + floor(vMove.w * 90.0)));
		vec2 p = vec2((fract(h.z / 0.86) - 0.5) * 0.86, h.y);
		vec3 light = day * (i == 2 ? 1.0 : 0.6) + lamps * (0.45 + 0.4 * smoothstep(1.0, 2.0, p.y));
		if (i == 1) {
			float pole = smoothstep(0.022, 0.014, abs((fract(h.z / 2.72) - 0.5) * 2.72));
			seen = mix(seen, vec3(0.4, 0.29, 0.04) * light, pole);
			if (own < 0.24) seen = somebody(seen, p + vec2(own - 0.12, 0.0), 2.02, fract(own * 13.0), light);
		} else {
			if (own < 0.46) seen = somebody(seen, p - vec2(0.02, 0.0), 1.6, fract(own * 13.0), light);
			vec2 q = p + vec2(0.25, -0.98);
			float back = 1.0 - smoothstep(0.03, 0.05, length(max(abs(q) - vec2(0.03, 0.36), 0.0)));
			seen = mix(seen, vec3(0.014, 0.026, 0.065) * light, back);
		}
		
		seen = mix(was, seen, smoothstep(0.12, 0.45, abs(way.x)));
	}
	return seen * 0.78 + uLand * 0.005;
}
`,Ge={walls:null},Ke={tram:-1,bus:-1,bodies:0,open:0},[qe,Je,Ye]=[2.6,1.28,46],[Xe,Ze]=[48,6];function Qe(e,t,n){for(let r of[0,1]){let i=r?-1:1,a=n=>e.roof(t.x+t.fz*i*n,t.z-t.fx*i*n),[o,s,c]=[qe,0,null];for(;o<Ye&&(c=a(o))===null;s=o,o*=Je);if(c===null)[n[r],n[r+2]]=[Xe,Ze];else{for(let e=0;e<4;e++){let e=(s+o)/2;a(e)===null?s=e:o=e}[n[r],n[r+2]]=[o,Math.max(c-t.y,4)]}}return n}var $e=new Map,et=(e,t,n)=>(e?1e6:0)+t*8+n,D={bus:50,tram:100},[O,k,A]=[256,64,4],tt=.75,j=[[``,`Betriebsfahrt`]];function nt(e){let t=new Map([...e].map(([e,t])=>[`${e} ${t}`,[e,t]]));t.size&&j.splice(0,j.length,...t.values())}var rt=(e,t)=>Math.max(j.findIndex(n=>n[0]===e&&n[1]===t),0);function it(t){if(typeof document>`u`)return null;let n=document.createElement(`canvas`),r=tt*_.written;n.width=O*A*r,n.height=k*80*r;let i=n.getContext(`2d`);i.scale(r,r),i.fillStyle=`#000`,i.fillRect(0,0,O*A,k*80),i.textBaseline=`middle`,[...t.map(e=>[e.line,e.to]),...j].forEach(([e,t],n)=>{let[r,a]=[n%2*O*2,Math.floor(n/2)*k];i.fillStyle=`#ffb347`,i.textAlign=`center`,i.font=`bold 54px "Arial Narrow", Arial, sans-serif`,i.fillText(e,r+O/4,a+k/2+1,O/2-16),i.textAlign=`left`,i.font=`44px "Arial Narrow", Arial, sans-serif`,i.fillText(t,r+O/2+12,a+k/2+2,O*1.5-24)}),at(i,72*k);for(let e=0;e<28;e++)ot(i,e);let a=79*k;i.fillStyle=`#f2c200`,i.fillRect(0,a,O,k),i.fillStyle=`#111`,i.textAlign=`center`,i.font=`bold 52px Arial, sans-serif`,i.fillText(`TAXI`,O/2,a+k/2+1),i.resetTransform();let o=new c(n);return o.colorSpace=e,o.minFilter=f,o.anisotropy=8,_.written===1?o:(o.userData.exact=!0,re(o))}function at(e,t){e.fillStyle=`rgba(0, 0, 0, 0.55)`;for(let n=0;n<O*A;n+=4)e.fillRect(n,0,1,t);for(let n=0;n<t;n+=4)e.fillRect(0,n,O*A,1)}function ot(e,t){let[n,r]=[t%A*O,(72+Math.floor(t/A))*k],i=r+k/2;e.fillStyle=`#17181a`,e.fillRect(n,r,O,k),e.fillStyle=`#dededa`,e.fillRect(n+4,r+4,O-8,k-8),e.fillStyle=`#12369c`,e.fillRect(n+4,r+4,22,k-8),e.textAlign=`center`,e.fillStyle=`#e8e8e8`,e.font=`bold 18px Arial, sans-serif`,e.fillText(`D`,n+15,r+46),e.fillStyle=`#e8c21a`;for(let t=0;t<12;t++){let i=t/12*Math.PI*2;e.fillRect(n+14+Math.cos(i)*7,r+20+Math.sin(i)*7,2,2)}let a=e=>`ABCDEFGHKLMNPRSTUVWXYZ`[Math.floor(v(t,e,71)*22)];e.fillStyle=`#0c0c0c`,e.font=`bold 50px "Arial Narrow", Arial, sans-serif`;let o=`0${Math.floor(v(t,9,72)*900+100)}`;e.fillText(`M`,n+50,i+3,34),e.fillText(`${a(1)}${a(2)}`,n+121,i+3,50),e.fillText(o,n+200,i+3,92);for(let[t,r]of[[-11,`#c98a2c`],[11,`#a9b0b4`]])e.fillStyle=r,e.beginPath(),e.arc(n+81,i+t,8,0,Math.PI*2),e.fill()}var st=`
bool lamp(float bit) { return mod(floor(vPaint.w / bit), 2.0) > 0.5; }
vec4 papers = vec4(0.0);
 
float soiled = 0.0;
 
float led = 0.55, ledLine = 0.3;
 
bool openDoor() {
	if (vText.w < ${D.bus-1}.0 || vBody.x > -0.8 || vBody.y < 0.325 || vBody.y > 2.36) return false;
	vec3 at = vText.w > ${D.tram-10}.0 ? vec3(vText.w - ${D.tram}.0, 99.0, 99.0) : vec3(4.825, 0.3, -4.35);
	vec3 off = abs(at - vBody.z);
	return min(off.x, min(off.y, off.z)) < 0.64;
}
 
bool seesIn() {
	float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	return grain < -vText.z && vPaper.x <= 0.5 && abs(vBody.x) > 0.9;
}
 
bool endWall() {
	return vText.z < -0.5 && abs(abs(vBody.z) - 4.36) < 0.03 && abs(vBody.x) < 1.07 && vBody.y > 0.33 && vBody.y < 2.5;
}
 
float soil() {
	float whose = fract(vMove.w * 13.7);
	float care = mix(0.22, 1.0, whose * whose);
	float cloudy = cityNoise(vBody.zy * vec2(3.1, 6.0) + vMove.w * 50.0) * 0.6
		+ cityNoise(vBody.zy * vec2(17.0, 9.0) + vBody.x * 11.0) * 0.4;
	float low = smoothstep(1.0, 0.18, vBody.y);
	float flat1 = smoothstep(0.55, 1.0, normalize(vUpward).y);
	float all = care * (0.06 + low * low * (0.25 + 0.75 * cloudy) + 0.16 * flat1 * (0.5 + cloudy));
	return clamp(all, 0.0, 0.85) * (1.0 - 0.55 * uWet);
}
 
vec2 behind(float deep, vec2 size) {
	vec3 ray = normalize(vSeen);
	vec2 slant = vec2(ray.x * (vBody.x < 0.0 ? -1.0 : 1.0), ray.y) / max(abs(ray.z), 0.3);
	return (vPaper - 0.5) * size + slant * deep;
}
`,ct=`
if (openDoor() || endWall()) discard;
int stuff = int(vStuff + 0.5);
if (stuff == ${S.pane} && seesIn()) discard;
vec4 look = uLooks[stuff], shine = uShines[stuff];
bool within = lamp(128.0) && vSides.z <= 0.0;
diffuseColor.rgb = look.rgb;
if (stuff == ${S.paint} || stuff == ${S.shirt}) diffuseColor.rgb = vPaint.rgb;


if (stuff == ${S.glass} || stuff == ${S.pane}) {
	float film = fract(vMove.w * 13.7);
	diffuseColor.rgb = vec3(0.004) + vec3(0.024, 0.022, 0.018) * film * film
		* (0.3 + 0.9 * cityNoise(vBody.zy * vec2(2.2, 4.0) + vBody.x * 3.0 + vMove.w * 40.0)) * (1.0 - uWet);
}

float whose = vMove.w * 5.0;
if (stuff == ${S.trousers})
	diffuseColor.rgb = whose < 2.0 ? look.rgb : whose < 3.2 ? vec3(0.022) : whose < 4.0 ? vec3(0.26, 0.2, 0.13) : vec3(0.1);
if (stuff == ${S.helmet})
	diffuseColor.rgb = whose < 1.0 ? vec3(0.25, 0.15, 0.06) : whose < 2.6 ? look.rgb : whose < 3.6 ? vec3(0.05, 0.025, 0.012)
		: whose < 4.3 ? vec3(0.5) : vec3(0.02, 0.05, 0.11);
bool lens = vPaper.x + vPaper.y > 0.0;
float nearby = 1.0 - smoothstep(0.02, 0.06, fwidth(vBody.x) + fwidth(vBody.y));
if (stuff == ${S.headlight}) {
	if (lens) {
		
		
		bool big = vText.z <= 0.0;
		vec2 m = behind(0.06, vec2(big ? 0.3 : 0.36, 0.11));
		float make = big ? 0.0 : fract(vMove.w * 5.7);
		float r = big ? length(vec2(abs(m.x) - 0.075, m.y)) * 0.85 : length(m - vec2(0.045, 0.004));
		if (make > 0.4) r = min(r, length(m - vec2(-0.055, 0.004)) * (make > 0.75 ? 1.0 : 1.35));
		float glass = smoothstep(0.035, 0.03, r), ring = smoothstep(0.042, 0.037, r) - glass;
		float strip = smoothstep(0.19, 0.15, vPaper.y) * smoothstep(0.06, 0.1, vPaper.y) * step(0.04, vPaper.x)
			+ smoothstep(0.9, 0.93, vPaper.x) * smoothstep(0.985, 0.96, vPaper.x) * step(make, 0.7);
		vec3 own = vec3(0.035 + 0.1 * smoothstep(0.0, 0.05, m.y)) * (0.8 + 0.2 * sin(m.x * 90.0));
		own += 0.16 * smoothstep(0.012, 0.0, abs(m.y + 0.034 + m.x * 0.08));
		own = mix(own, vec3(0.3), ring);
		
		own = mix(own, mix(vec3(0.012), vec3(0.2, 0.23, 0.27), smoothstep(0.004, -0.03, m.y - 0.004)), glass);
		if (big) strip = 0.0;
		own = mix(own, vec3(0.42), clamp(strip, 0.0, 1.0) * 0.8);
		
		
		vec2 soft = min(fwidth(vPaper), 0.5) + 0.001;
		float wide = clamp(max(soft.x / 0.17, soft.y / 0.36), 0.12, 1.0);
		vec2 spot = big ? vec2((0.25 - abs(vPaper.x - 0.5)) / 0.13, (vPaper.y - 0.5) / 0.36)
			: (vPaper - vec2(0.6, 0.5)) / vec2(0.17, 0.36);
		float core = 1.0 - smoothstep(1.0 - wide, 1.0 + wide, length(spot));
		vec2 rim = smoothstep(vec2(0.0), vec2(0.03, 0.1) + soft, vPaper) * smoothstep(vec2(0.0), vec2(0.03, 0.1) + soft, 1.0 - vPaper);
		diffuseColor.rgb = mix(vec3(0.05) + core * 0.3, own, nearby) * mix(0.04, 1.0, rim.x * rim.y);
		led = mix(core, glass, nearby);
		ledLine = mix(0.1, clamp(strip, 0.0, 1.0), nearby) * rim.y;
		shine.x = 0.35;
	} else diffuseColor.rgb *= 0.6;
}
if (stuff == ${S.taillight} && lens) {
	vec2 m = behind(0.025, vec2(0.32, 0.12));
	float rows = 0.5 + 0.5 * sin(m.x * 330.0);
	vec2 rim = smoothstep(0.0, 0.1, vPaper) * smoothstep(1.0, 0.9, vPaper);
	float strip = smoothstep(0.016, 0.01, abs(m.y - 0.018)) * rim.x;
	diffuseColor.rgb = mix(vec3(0.06, 0.002, 0.003), vec3(0.34, 0.006, 0.008), mix(0.4, strip * 0.75 + rows * 0.2, nearby) * rim.x * rim.y);
	led = mix(0.5, strip + rows * 0.2, nearby);
}
if (stuff == ${S.box}) diffuseColor.rgb = fract(whose) < 0.4 ? look.rgb : fract(whose) < 0.6 ? vec3(0.02, 0.05, 0.12)
	: fract(whose) < 0.8 ? vec3(0.02, 0.09, 0.06) : vec3(0.3);
if (stuff == ${S.plate} || stuff == ${S.display} || stuff == ${S.number} || stuff == ${S.sign}) {
	vec2 cell = stuff == ${S.plate}
		? vec2(mod(vText.y, 4.0), 72.0 + floor(vText.y / 4.0))
		: vec2(mod(vText.x, 2.0) * 2.0, floor(vText.x / 2.0));
	vec2 wide = stuff == ${S.plate} ? vec2(1.0, 1.0) : vec2(2.0, 1.0);
	if (stuff == ${S.number}) wide = vec2(0.5, 1.0);
	if (stuff == ${S.sign}) { cell = vec2(0.0, 79.0); wide = vec2(1.0); }
	papers = texture2D(uPaper, vec2((cell.x + vPaper.x * wide.x) / 4.0, 1.0 - (cell.y + 1.0 - vPaper.y) / 80.0));
	if (stuff == ${S.plate} || stuff == ${S.sign}) diffuseColor.rgb = papers.rgb;
}

if (stuff != ${S.glass} && stuff != ${S.pane} && !within && stuff != ${S.skin}) {
	soiled = soil();
	if (stuff == ${S.tyre}) soiled = 0.25 + 0.4 * soiled;
	if (stuff == ${S.rim}) soiled = 0.12 + 0.6 * soiled;
	if (stuff == ${S.shirt} || stuff == ${S.trousers} || stuff == ${S.helmet}) soiled = 0.0;
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.132, 0.108), soiled * 0.75);
}
`,lt=`
roughnessFactor = look.a;
if (stuff == ${S.paint}) {
	
	float pale = dot(vPaint.rgb, vec3(0.33));
	bool plain = lamp(16.0) || pale > 0.55 || fract(vMove.w * 7.3) < 0.3;
	shine.x = plain ? 0.0 : 0.5;
	roughnessFactor = plain ? 0.5 : 0.36;
}
roughnessFactor = mix(roughnessFactor, 0.9, soiled);
`,ut=`
{
	vec3 lit = vec3(0.0);
	float blink = step(0.5, fract(uTime * 1.45 + vMove.w));
	if (stuff == ${S.headlight} && lamp(1.0))
		lit = (vText.z > 0.0 ? vec3(1.0, 0.94, 0.84) : vec3(1.0, 0.84, 0.6)) * uLamps * mix(0.015, 3.6, max(led, ledLine * 0.4));
	else if (stuff == ${S.headlight} && lamp(512.0))
		lit = vec3(1.0, 0.97, 0.92) * uLamps * ledLine * 0.9;
	if (stuff == ${S.taillight}) {
		if (lamp(1.0)) lit = vec3(1.0, 0.012, 0.01) * uLamps * (0.06 + 0.42 * led);
		if (lamp(2.0)) lit = vec3(1.0, 0.016, 0.012) * uLamps * (0.4 + 1.2 * led);
	}
	if ((stuff == ${S.left} && lamp(4.0)) || (stuff == ${S.right} && lamp(8.0)))
		lit = vec3(1.0, 0.3, 0.01) * uLamps * 1.1 * blink;
	if (stuff == ${S.display} || stuff == ${S.number}) lit = papers.rgb * uLamps * 0.5;
	if (stuff == ${S.sign}) lit = papers.rgb * (uNight * 0.9 + 0.03) * step(1.0, vPaint.w);
	totalEmissiveRadiance += lit;
}
`,dt=`
#include <clearcoat_normal_fragment_maps>
if (shine.y > 0.0 && !within) {
	vec2 at = vBody.zy * 2.3 + vMove.w * 30.0;
	vec2 dent = vec2(cityNoise(at) - 0.5, cityNoise(at + 19.0) - 0.5) * 0.016;
	float near1 = 1.0 - smoothstep(0.002, 0.007, length(fwidth(vBody)));
	if (uWet > 0.05 && near1 > 0.0) {
		vec2 drop = vec2(vBody.z + vBody.x * 0.7, vBody.y + vBody.x * 0.4) * 70.0;
		vec2 to = fract(drop) - 0.5 + (vec2(cityHash(floor(drop)), cityHash(floor(drop) + 7.0)) - 0.5) * 0.5;
		dent += to * smoothstep(0.34, 0.2, length(to)) * step(0.5, cityHash(floor(drop) + 3.0)) * 1.4 * uWet * near1;
	}
	clearcoatNormal = normalize(clearcoatNormal + (viewMatrix * vec4(toCity(vec3(dent.x, dent.y, dent.x)), 0.0)).xyz);
}
`,ft=`
vec3 toBody(vec3 w) { return vec3(w.x * vMove.z - w.z * vMove.y, w.y, w.x * vMove.y + w.z * vMove.z); }
vec3 toCity(vec3 b) { return vec3(b.x * vMove.z + b.z * vMove.y, b.y, b.z * vMove.z - b.x * vMove.y); }
`,pt=`
uniform vec3 uLand, uFill;
 
vec3 skyFill() {
	const vec3 bright = vec3(0.21, 0.72, 0.07);
	return mix(uFill, uLand, smoothstep(0.6, 1.0, dot(uFill, bright) / max(dot(uLand, bright), 1e-5)));
}
const vec3 LAMPED = vec3(1.0, 0.64, 0.33);
 
vec3 lampsIn(vec3 from, vec3 r, float wide) {
	float up = 7.0 - from.y;
	if (uNight < 0.05 || r.y < 0.02 || up < 0.5) return vec3(0.0);
	vec4 sides = vSides.z > 0.0 ? vSides : vec4(9.0, 11.0, 16.0, 15.0);
	float phase = vMove.w * 6.0, hit = from.z + r.z * up / r.y;
	float mid = clamp((sides.x - sides.y) * 0.5, -6.0, 6.0), sum = 0.0;
	float first = floor((hit * 0.22 + phase) / 6.2832);
	for (int i = 0; i < 2; i++) {
		float z = ((first + float(i)) * 6.2832 - phase) / 0.22;
		vec3 to = vec3(mid - from.x, up, z - from.z);
		float far = length(to), size = 0.3 / far + wide;
		float off = length(r - to / far) / size;
		sum += exp(-off * off * 1.6) * min(0.06 / size, 1.0) * smoothstep(120.0, 60.0, far);
	}
	return LAMPED * uNight * 60.0 * sum;
}
 
float boxed(vec2 at, vec2 half2, vec2 soft) {
	vec2 e = smoothstep(half2 + soft, half2 - soft, abs(at));
	return e.x * e.y;
}
 
vec4 parkedOver(vec3 from, vec3 r, float blur, float edge1, vec3 light) {
	float row = max(edge1 * 0.56 - abs(from.x), 0.5) / max(abs(r.x), 1e-3);
	vec3 car = from + r * row;
	if (edge1 < 5.5 || car.y > 1.8 || car.y < 0.0) return vec4(0.0);
	float soft1 = max(blur * row, 0.03) + 0.12, at1 = car.z / 5.4 + vMove.w * 9.0, n = floor(at1);
	float x = (fract(at1) - 0.5) * 5.4;
	float body = boxed(vec2(x, car.y - 0.55), vec2(2.15, 0.36), vec2(soft1));
	float cabin1 = boxed(vec2(x + 0.25, car.y - 1.1), vec2(1.3 - (car.y - 0.9) * 0.8, 0.3), vec2(soft1));
	float kind = cityHash(vec2(n, r.x > 0.0 ? 1.0 : 2.0));
	vec3 hue = kind < 0.35 ? vec3(0.05) : kind < 0.6 ? vec3(0.24) : kind < 0.8 ? vec3(0.16) : vec3(0.04, 0.06, 0.13);
	float shown = max(body, cabin1) * step(0.12, kind) * (1.0 - smoothstep(30.0, 90.0, row));
	return vec4(mix(hue, vec3(0.06, 0.07, 0.08), cabin1 * (1.0 - body)) * light, shown * 0.85);
}
 
vec4 houses(vec3 from, vec3 r, float blur) {
	vec4 sides = vSides.z > 0.0 ? vSides : vec4(9.0, 11.0, 16.0, 15.0);
	bool left = r.x > 0.0;
	float wall = max(left ? sides.x - from.x : sides.y + from.x, 0.3) / max(abs(r.x), 1e-3);
	float road = r.y < 0.0 ? max(from.y, 0.02) / -r.y : 1e4;
	vec3 sun = toBody(uSun);
	
	vec3 beam = max(uLand - skyFill(), 0.0) / max(uSun.y, 0.12);
	vec3 shade = skyFill() * 0.7 + uLand * 0.12;
	
	
	vec3 pools = LAMPED * uNight * 0.2;
	float over = sun.x > 0.0 ? sides.z : sides.w;
	float across = sun.x > 0.0 ? sides.x : sides.y;
	float slope = max(uSun.y, 0.02) / max(abs(sun.x), 0.02);
	float edge1 = left ? sides.x : sides.y;
	if (road < wall) {
		vec3 at = from + r * road;
		
		vec3 own = mix(vec3(0.13), vec3(0.23, 0.22, 0.2), smoothstep(0.5, 0.6, abs(at.x) / edge1));
		float lit = smoothstep(-0.4, 0.4, (across - at.x * sign(sun.x)) * slope - over);
		float hidden = 1.0 - smoothstep(60.0, 260.0, road);
		float pool = 0.5 + 0.5 * cos(at.z * 0.22 + vMove.w * 6.0);
		
		vec3 wet = skyFill() * (0.06 + 0.22 * pow(1.0 - min(-r.y, 1.0), 3.0)) * uWet;
		return vec4(own * (shade * 1.35 + beam * uSun.y * lit + pools * (0.4 + pool)) + wet, hidden);
	}
	vec3 at = from + r * wall;
	float tall = left ? sides.z : sides.w;
	float wide = max(blur * wall, 0.02);
	float house = floor((at.z + vMove.w * 60.0) / 15.0) + (left ? 0.0 : 57.0);
	float tint = cityHash(vec2(house, 3.0));
	tall += (cityHash(vec2(house, 5.0)) - 0.5) * 3.0;
	float hides = smoothstep(tall + wide, tall - wide, at.y) * (1.0 - smoothstep(70.0, 260.0, wall));
	if (hides <= 0.0) return vec4(0.0);
	vec3 own = tint < 0.3 ? vec3(0.56, 0.48, 0.32) : tint < 0.55 ? vec3(0.56, 0.54, 0.5)
		: tint < 0.8 ? vec3(0.48, 0.36, 0.26) : vec3(0.38, 0.41, 0.4);
	vec2 cell = vec2(at.z / 2.7, at.y / 3.6);
	
	vec2 soft = vec2(wide / (2.7 * max(abs(r.x), 0.03)), wide / 3.6) + 0.02;
	float pane = boxed(fract(cell) - vec2(0.5, 0.55), vec2(0.2, 0.3), soft);
	pane = mix(pane, 0.24, smoothstep(0.25, 0.6, max(soft.x, soft.y)));
	float shop = smoothstep(3.8 + wide, 3.8 - wide, at.y);
	pane = mix(pane, 0.72, shop);
	float faces = left ? -sun.x : sun.x;
	float line = over - (sides.x + sides.y) * slope;
	float lit = max(faces, 0.0) * smoothstep(line - 0.5 - wide, line + 0.5 + wide, at.y);
	float pool = 0.5 + 0.5 * cos(at.z * 0.22 + vMove.w * 6.0);
	pools *= (0.3 + 0.9 * pool) * (0.25 + 0.75 * exp(-at.y * 0.12));
	vec3 light = mix(own, vec3(0.035), pane) * (shade + beam * lit + pools);
	
	float home = step(0.66, cityHash(floor(cell) + house));
	light += uNight * mix(pane * home * vec3(0.5, 0.3, 0.12), vec3(0.34, 0.27, 0.18), shop) * uLamps * 0.2;
	return vec4(light, hides);
}
vec4 street(vec3 from, vec3 r, float blur) {
	vec4 seen = houses(from, r, blur);
	vec4 sides = vSides.z > 0.0 ? vSides : vec4(9.0, 11.0, 16.0, 15.0);
	vec3 light = skyFill() * 0.95 + uLand * 0.2 + LAMPED * uNight * 0.03;
	vec4 cars = parkedOver(from, r, blur, r.x > 0.0 ? sides.x : sides.y, light);
	return vec4(mix(seen.rgb, cars.rgb, cars.a), max(seen.a, cars.a));
}
`,mt=`
#include <lights_fragment_maps>
#ifdef USE_ENVMAP
{
	vec3 to = normalize(vSeen);
	vec3 flat3 = toBody(transformNormalByInverseViewMatrix(geometryClearcoatNormal, viewMatrix));
	vec3 back = reflect(to, normalize(flat3));
	float bend = clamp(length(fwidth(back)) / max(length(fwidth(vBody)), 1e-4), 0.0, 40.0);
	float grown = length(fwidth(back));
	vec4 seen = street(vBody, back, 0.012 + grown + material.clearcoatRoughness * 0.5);
	clearcoatRadiance = mix(clearcoatRadiance, seen.rgb, seen.a);
	clearcoatRadiance += lampsIn(vBody, back, grown * 0.7 + material.clearcoatRoughness * 0.35);
	if (material.roughness < 0.5) radiance = mix(radiance, seen.rgb, seen.a * (1.0 - material.roughness));
	
	if (material.metalness > 0.6) radiance += lampsIn(vBody, back, grown + material.roughness * 0.25) * 0.5;
	if (stuff == ${S.pane}) totalEmissiveRadiance += saloon(vBody, to) * (1.0 - cityLying);
	
	if (stuff == ${S.glass} && vText.z > 0.0)
		totalEmissiveRadiance += cabin(vBody, to) * (1.0 - cityLying)
			* mix(0.42, 0.9, smoothstep(0.25, 0.6, abs(normalize(flat3).z)));
}
#endif
`,ht={paint:{colour:0xffffff,rough:.42,metal:.25,coat:1},glass:{colour:461066,rough:.03,coat:1},plastic:{colour:1316118,rough:.55},tyre:{colour:1118482,rough:.92},rim:{colour:0x9a9da1,rough:.3,metal:.85},chrome:{colour:0xc4c8cc,rough:.12,metal:1},headlight:{colour:0xb9c0c6,rough:.1,metal:.55,coat:1},taillight:{colour:5899528,rough:.12,coat:1},left:{colour:7021064,rough:.15,coat:1},right:{colour:7021064,rough:.15,coat:1},plate:{colour:0xffffff,rough:.45},inside:{colour:394758,rough:.8},display:{colour:526344,rough:.2,coat:1},white:{colour:0xe6e8e8,rough:.35,coat:1},blue:{colour:2126e3,rough:.35,coat:1},grey:{colour:6975348,rough:.5,metal:.2},skin:{colour:0xc89272,rough:.6},shirt:{colour:0xffffff,rough:.9},trousers:{colour:3489109,rough:.9},helmet:{colour:2761504,rough:.6},leather:{colour:2367002,rough:.6},box:{colour:3356732,rough:.6},sign:{colour:0xe8b400,rough:.4},pane:{colour:658703,rough:.05,coat:1},bellows:{colour:1710877,rough:.85},steel:{colour:4935250,rough:.45,metal:.7},number:{colour:526344,rough:.2,coat:1},reverse:{colour:7237746,rough:.2,coat:1}},gt=Object.keys(S).length;function _t(){let e=[],t=[],n=new d;for(let r of Object.keys(S)){let i=ht[r];n.set(i.colour),e[S[r]]=new l(n.r,n.g,n.b,i.rough),t[S[r]]=new l(i.metal??0,i.coat??0,0,0)}return{looks:e,shines:t}}var vt=[[0xc6c8c7,18],[9278102,14],[5659488,17],[2435116,23],[1915500,9],[4022916,4],[7999508,5],[4147778,3],[0xa8a296,3],[3484455,2],[0xaab0b4,2]],yt=0xd6c4a2;function bt(e){let t=e*100;for(let[e,n]of vt)if((t-=n)<0)return e;return 9278102}var xt=[1911359,5989488,9051940,0xd8d3c8,3099194,0xb98a3a,1447706,7243940,0xc9551f,3878730],St=e=>xt[Math.floor(e*xt.length)],Ct=4,M={low:1,brake:2,left:4,right:8,taxi:16,cabin:32,parked:64,short:128,day:512},wt=class{data;texture;constructor(e){let t=Math.max(Math.ceil(e*Ct/192),1);this.data=new Float32Array(192*t*4),this.texture=new o(this.data,192,t,i,n),this.texture.minFilter=this.texture.magFilter=a,this.texture.needsUpdate=!0}at(e){return e*Ct*4}},Tt=`
attribute vec2 part;
attribute vec3 pivot;
uniform highp sampler2D uCards;
flat varying float vStuff;
flat varying vec4 vPaint;
flat varying vec4 vMove;
flat varying vec4 vText;
flat varying vec4 vSides;
varying vec3 vBody;
varying vec3 vSeen;
varying vec2 vPaper;
vec4 card(int row) {
	int i = int(getIndirectIndex(gl_DrawID)) * ${Ct} + row;
	return texelFetch(uCards, ivec2(i % 192, i / 192), 0);
}
vec2 spin(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
 
void roll(inout vec3 p, inout vec3 n, vec3 at, float a) {
	p.yz = spin(p.yz - at.yz, a) + at.yz;
	n.yz = spin(n.yz, a);
}
 
void steer(inout vec3 p, inout vec3 n, vec3 at, float a) {
	p.zx = spin(p.zx - at.zx, a) + at.zx;
	n.zx = spin(n.zx, a);
}
const vec2 HIP = vec2(0.66, -0.2);
const float THIGH = 0.44, SHIN = 0.45, PEDAL = 0.165;
 
void leg(inout vec3 p, inout vec3 n, vec3 bb, float turn, bool shin) {
	vec2 foot = PEDAL * vec2(cos(turn), sin(turn)) + vec2(0.07, -0.05);
	vec2 way = foot - HIP;
	float d = min(length(way), THIGH + SHIN - 0.005);
	float down = atan(way.y, -way.x);
	float bend = acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2.0 * THIGH * d), -1.0, 1.0));
	float thigh = down + bend;
	vec2 knee = HIP + THIGH * vec2(-cos(thigh), sin(thigh));
	vec2 from = shin ? knee : HIP;
	vec2 rest = foot - knee;
	float a = shin ? atan(rest.y, -rest.x) : thigh;
	
	vec2 local = p.yz - bb.yz;
	p.yz = bb.yz + from + spin(local, -a);
	n.yz = spin(n.yz, -a);
}
`,Et=`
vPaint = card(0);
vMove = card(1);
vText = card(2);
vSides = card(3);
vStuff = part.x;
vPaper = uv;
{
	int how = int(part.y + 0.5);
	vec3 p = transformed, n = objectNormal;
	if (how == ${C.wheel} || how == ${C.front} || how == ${C.crank})
		roll(p, n, pivot, how == ${C.crank} ? vMove.z : vMove.x);
	if (how == ${C.wheel} || how == ${C.front}) {
		
		p.y -= 0.012;
		p.x += sign(p.x) * 0.014 * smoothstep(0.075, 0.0, p.y) * step(0.3, abs(p.x));
		p.y = max(p.y, 0.0);
	}
	if (how == ${C.front} || how == ${C.fork}) steer(p, n, how == ${C.fork} ? pivot : vec3(pivot.x, 0.0, pivot.z), vMove.y);
	if (how == ${C.thighL} || how == ${C.shinL}) leg(p, n, pivot, vMove.z, how == ${C.shinL});
	if (how == ${C.thighR} || how == ${C.shinR}) leg(p, n, pivot, vMove.z + 3.14159, how == ${C.shinR});
	if (how == ${C.taxi} && mod(floor(vPaint.w / 16.0), 2.0) < 0.5) p = pivot;
	transformed = p;
	objectNormal = n;
	vBody = p;
}
`,Dt=`
flat varying float vStuff;
flat varying vec4 vPaint;
flat varying vec4 vMove;
flat varying vec4 vText;
flat varying vec4 vSides;
varying vec3 vBody;
varying vec3 vSeen;
varying vec2 vPaper;
uniform vec4 uLooks[${gt}];
uniform vec4 uShines[${gt}];
uniform sampler2D uPaper;
uniform float uLamps;
${ft}
${st}
`;function Ot(e,t){return t.onBeforeCompile=t=>{t.uniforms.uCards={value:e.texture},t.vertexShader=t.vertexShader.replace(`#include <batching_pars_vertex>`,`#include <batching_pars_vertex>\n${Tt}`).replace(`#include <begin_vertex>`,`#include <begin_vertex>\nvec3 objectNormal = vec3(0.0, 1.0, 0.0);\n${Et}`)},t.customProgramCacheKey=()=>`vehicle shadow`,t}function kt(e){e.vertexShader=e.vertexShader.replace(`#include <batching_pars_vertex>`,`#include <batching_pars_vertex>\n${Tt}`).replace(`#include <beginnormal_vertex>`,`#include <beginnormal_vertex>\n#include <begin_vertex>\n${Et}`).replace(`vCity = (modelMatrix * cityAt).xyz;`,`cityAt = batchingMatrix * cityAt;
			cityUp = mat3(batchingMatrix) * cityUp;
			vCity = (modelMatrix * cityAt).xyz;
			vSeen = (vCity - cameraPosition) * mat3(batchingMatrix);
			// The wheels have turned by now; from here on these numbers say where ahead is.
			vMove.yz = normalize(batchingMatrix[2].xz);`);let t=e.vertexShader.lastIndexOf(`#include <begin_vertex>`);e.vertexShader=e.vertexShader.slice(0,t)+e.vertexShader.slice(t+23)}function At(e){e.fragmentShader=e.fragmentShader.replace(`#include <metalnessmap_fragment>`,`#include <metalnessmap_fragment>
metalnessFactor = shine.x * (1.0 - cityLying);`).replace(`#include <lights_physical_fragment>`,`#include <lights_physical_fragment>
			material.clearcoat = shine.y * (1.0 - cityLying) * (1.0 - soiled * 0.8);
			material.clearcoatRoughness += soiled * 0.35;
			// Three times what real lacquer gives back: the film curve swallows most of every faint
			// reflection, and a black car would lose the street it stands in.
			// Panes stay as they are, or nobody could look through one at a slant.
			bool pane1 = stuff == ${S.glass} || stuff == ${S.pane};
			bool lens1 = stuff >= ${S.headlight} && stuff <= ${S.right};
			material.clearcoatF0 = vec3(pane1 || lens1 ? 0.05 : mix(0.16, 0.1, uNight));
			material.clearcoatF90 = pane1 || lens1 ? 0.5 : 0.9;
			// A windscreen of a tram leans back: only its top finds the sky, or it would turn to milk.
			if (stuff == ${S.pane} && vPaper.x > 0.5) {
				float high = smoothstep(1.95, 2.42, vBody.y);
				material.clearcoatF0 = vec3(mix(0.022, 0.055, high));
				material.clearcoatF90 = mix(0.2, 0.42, high);
			}`).replace(`#include <clearcoat_normal_fragment_maps>`,dt).replace(`#include <envmap_physical_pars_fragment>`,`#include <envmap_physical_pars_fragment>\n${pt}\n#ifdef USE_ENVMAP\n${We}\n#endif`).replace(`#include <lights_fragment_maps>`,mt).replace(`float cityLying = `,`float cityLying = (lamp(64.0) ? 1.0 : 0.25) * `)}function jt(e){let t=new g({roughness:.4,metalness:0,clearcoat:1});t.clearcoatRoughness=.04,se(t,{soak:.08,film:.08,head:Dt,colour:ct,rough:lt,glow:ut});let{looks:n,shines:r}=_t(),i={value:1},a={value:null},o=t.onBeforeCompile.bind(t);t.onBeforeCompile=(t,s)=>{o(t,s),Object.assign(t.uniforms,{uCards:{value:e.texture},uLooks:{value:n},uShines:{value:r},uLamps:i,uPaper:a,uLand:oe.uLand,uFill:oe.uFill}),kt(t),At(t)};let s=t.customProgramCacheKey();return t.customProgramCacheKey=()=>`vehicle ${s}`,{material:t,lamps:i,paper:a}}function N(e,t){let n=e.length-1;if(t<=e[0][0])return e[0][1];if(t>=e[n][0])return e[n][1];let r=0;for(;t>e[r+1][0];)r++;let i=t=>(e[t+1][1]-e[t][1])/(e[t+1][0]-e[t][0]),a=e=>{if(e===0)return i(0);if(e===n)return i(n-1);let[t,r]=[i(e-1),i(e)];return t*r<=0?0:2*t*r/(t+r)},[[o,s],[c,l]]=[e[r],e[r+1]],u=c-o,d=(t-o)/u,[f,p]=[d*d,d*d*d];return(2*p-3*f+1)*s+(p-2*f+d)*u*a(r)+(3*f-2*p)*l+(p-f)*u*a(r+1)}function Mt(e,t,n,r,i){let[a,o]=[i*i,i*i*i];return[0,1,2].map(s=>.5*(2*t[s]+(n[s]-e[s])*i+(2*e[s]-5*t[s]+4*n[s]-r[s])*a+(3*t[s]-e[s]-3*n[s]+r[s])*o))}var Nt=[[0,.052],[.05,.03],[.13,.013],[.28,.009],[.46,.016],[.62,.0105],[.728,0],[.75,.0045],[.79,.0115],[.9,.023],[1,.045]],Pt=e=>N(Nt,e),Ft=10,[P,It,Lt,Rt,F,I,L,R,zt,z]=[0,1,2,3,4,5,6,7,8,9],Bt=[[1,1],[1,1],[1,1],[1,1]],Vt=.05,Ht=.0035,[Ut,Wt]=[7.12,2.9],Gt=.026,Kt=class{b;seams=[];drawn;plain=!1;ended=[];cuts=new Map;constructor(e){this.b=e}get ends(){let e=this.b.wheel+.08;return[Math.min(this.b.axles[0]-e,.42),Math.max(this.b.axles[1]+e,this.b.length-.34)]}flank(e,t){let{b:n}=this,r=n.width/2*N(n.plan,e),i=(t-n.sill)/(N(n.belt,e)-n.sill),a=Math.min(...n.axles.map(r=>Math.hypot(e-r,t-n.wheel))),o=Math.min(Math.max(1-(a-n.wheel-.055)/.12,0),1),s=o*o*(3-2*o);return r-Pt(i)*(1-.85*s)+.006*s}section(e){let{b:t}=this,n=t.width/2*N(t.plan,e),r=N(t.belt,e),i=Math.max(N(t.top,e),r+.012),a=i-r,o=t.length/2-e,s=Math.max(t.sill,this.arch(e)),c=Math.max(t.sill+(r-t.sill)*.52,s+.05),l=Math.max(r-.1,c+.02),u=Math.max(a-.03,0)*.93,d=n-.045,f=d-.02-u*t.lean,p=t=>this.bow(e)*(1-t*t)*Math.min(a/.2,1),m=(e,t)=>[e,t,o+p(e/n)],h=[];for(let[t,n]of[s,s+.035,c,l].entries())h[t]=[this.flank(e,n),n,o];return h[F]=[d,r,o],h[I]=m(d-.012,r+Math.min(.025,a*.3)),h[L]=m(f,r+Math.min(.03,a*.4)+u),h[R]=m(f-.075,r+a*.97),h[zt]=m((f-.075)*.5,r+a*.993),h[z]=m(0,i),h}at(e,t){let n=this.cuts.get(e);n||this.cuts.set(e,n=this.section(e));let r=Math.floor(t),i=t-r;if(!i)return n[r];let[a,o]=[n[r],n[r+1]],s=[0,1,2].map(e=>a[e]+(o[e]-a[e])*i);if(t<F)return[this.flank(e,s[1]),s[1],s[2]];if(r===I)return[s[0]+.06*i*(1-i)*Math.min(o[1]-a[1],1),s[1],s[2]];if(r<L)return s;let c=r>L?n[r-1]:a.map((e,t)=>2*e-o[t]),[l,u,d]=n[zt];return Mt(c,a,o,n[r+2]??[-l,u,d],i)}bow(e){let{screen:t,back:n}=this.b;return e<(t[1]+n[0])/2?.13*Math.max(1-Math.max(e-t[1],0)/.5,0):-.1*Math.max(1-Math.max(n[0]-e,0)/.5,0)}arch(e){let{wheel:t,axles:n}=this.b,r=t+Vt,i=Math.min(Math.abs(e-n[0]),Math.abs(e-n[1]));return i<r?t+Math.sqrt(r*r-i*i):0}endRow(e,t,n){let{b:r}=this,i=this.ends[e],a=this.at(i,t);if(t===z)return Array.from({length:n+1},()=>a);let o=e?r.tail:r.nose,s=e=>N(o.map((t,n)=>[n,t[e]]),9-t),c=e&&r.length<5?Gt*Math.min(Math.max((5.2-t)/1.6,0),1):0,[l,u]=[s(0)+(t>Wt+.01?c:0),s(1)];return Array.from({length:n+1},(t,i)=>{let o=i/n,s=o**r.round[e],c=e?r.length-l:l,d=r.length/2-c;return[a[0]*o,u+(a[1]-u)*s*s,d+(a[2]-d)*s]})}end(e,t,n){return n.map(n=>this.endRow(e,n,t))}onEnd(e,t,n,r=.006){let i=this.depth(e,t,n),a=.012,o=(i-this.depth(e,Math.max(t-a,0),n))/a,s=(this.depth(e,t,n+a)-this.depth(e,t,n-a))/(2*a),c=Math.min(Math.hypot(1,o,s),5)*r;return[t,n,i+(e?-c:c)]}depth(e,t,n){let r=this.drawn?.steps??24,i=(this.ended[e]??=(this.drawn?.lines??Array.from({length:28},(e,t)=>t/3)).map(t=>this.endRow(e,t,r))).map(e=>{let n=e.at(-1)[0],i=Math.min(n>0?t/n:1,1)*r,a=Math.min(Math.floor(i),r-1),[o,s]=[e[a],e[a+1]];return[t,o[1]+(s[1]-o[1])*(i-a),o[2]+(s[2]-o[2])*(i-a)]}),a=0;for(;a<i.length-2&&n>i[a+1][1];)a++;let[o,s]=[i[a],i[a+1]],c=Math.min(Math.max((n-o[1])/(s[1]-o[1]||1),0),1);return o[2]+(s[2]-o[2])*c}onSide(e,t,n=.004){let r=this.section(e);if(t<r[F][1])return[this.flank(e,t)+n,t,r[F][2]];let i=F;for(;i<L-1&&t>r[i+1][1];)i++;let[a,o]=[r[i],r[i+1]],s=Math.min(Math.max((t-a[1])/(o[1]-a[1]||1),0),1);return[a[0]+(o[0]-a[0])*s+n,t,a[2]+(o[2]-a[2])*s]}stuffAt(e,t){let{b:n}=this,r=Math.floor(e),i=([e,n])=>t>e&&t<n;if(e>=.5&&r<F&&this.seams.some(e=>Math.abs(t-e)<Ht)||e===Ut&&t<n.screen[0])return`inside`;let a=n.length<5?n.axles[1]+.3:n.length;return e===Wt&&(t<n.axles[0]-.1||t>a)?`inside`:r>=R&&t>n.screen[0]-.07&&t<n.screen[0]?`plastic`:r>=R&&(i(n.screen)||i(n.back)&&n.blind===void 0)?`glass`:r===I&&i(n.windows)?n.blind!==void 0&&t>n.blind||e>=(n.brow??9)?`paint`:n.posts.some(i)||e>(n.brow??6)-.1?`plastic`:`glass`:r===F&&i(n.windows)&&n.blind===void 0?this.plain||e===4.5?`plastic`:`chrome`:r===P&&!this.arch(t)?`plastic`:`paint`}endStuff(e,t,n){let r=Math.floor(t);return(e?t===Wt&&this.b.length<5:t===Ut||t===Wt)?`inside`:e&&this.b.hatch&&r===I&&n<.9?this.seams.length?`plastic`:`glass`:r===P?`plastic`:`paint`}half(e,t,n,r){let i=n.map(e=>t.map(t=>this.at(t,e)));for(let r=0;r+1<n.length;r++)for(let a=0;a+1<t.length;a++){let o=(t[a]+t[a+1])/2;e.of(this.stuffAt(n[r],o));let[s,c]=[i[r],i[r+1]];e.quad(s[a],s[a+1],c[a+1],c[a])}e.of(`inside`);let a=this.b.width/2-.3,o=i[0];for(let n=0;n+1<t.length;n++){let[t,r]=[o[n],o[n+1]];e.quad(t,[a,t[1],t[2]],[a,r[1],r[2]],r),e.quad([a,t[1],t[2]],[0,this.b.sill,t[2]],[0,this.b.sill,r[2]],[a,r[1],r[2]])}for(let t of[0,1]){let i=this.end(t,r,n);for(let a=0;a+1<n.length;a++)for(let o=0;o<r;o++){e.of(this.endStuff(t,n[a],(o+.5)/r));let[s,c,l,u]=[i[a][o],i[a][o+1],i[a+1][o+1],i[a+1][o]];t?e.quad(c,s,u,l):e.quad(s,c,l,u,Bt)}}}};function qt(e,t){let{b:n}=e,[r,i]=e.ends,a=e=>e>r+.03&&e<i-.03,o=[n.screen[0],n.screen[1],n.back[0],n.back[1]];t<3&&o.push(...n.windows),t<2&&o.push(...n.posts.flat(),...n.blind===void 0?[]:[n.blind]);let s=[];if(t<2){s.push(...n.top.map(([e])=>e));let e=t?5:12;for(let r of n.axles)for(let i=1;i<e;i++)(t?o:s).push(r+(n.wheel+Vt)*Math.cos(i/e*Math.PI));let a=t?n.length>5?.8:.46:n.length>5?.18:.13;for(let e=r;e<i;e+=a)s.push(e)}else if(t===2)for(let e of n.axles)for(let t of[-.98,-.6,.6,.98])s.push(e+t*(n.wheel+.05));else s.push((n.screen[1]+i)/2);let c=[];if(t<2)for(let e of n.axles)for(let t of[-1,1])c.push([e+t*(n.wheel+Vt),.002]);if(!t)for(let t of e.seams)c.push([t,Ht]);let l=[r,i,...c.filter(([e])=>a(e)).flatMap(([e,t])=>[e-t,e+t])],u=(e,t)=>{for(let n of e)n>r&&n<i&&l.every(e=>Math.abs(e-n)>t)&&l.push(n)};return u(o,[.01,.025,.14,.3][t]),u(s,[.018,.13,.14,.3][t]),l.sort((e,t)=>e-t)}var Jt=Array.from({length:Ft},(e,t)=>t),Yt=[0,1,1.3,1.65,2,2.3,2.6,2.67,2.9,2.935,3,3.33,3.66,4,4.5,5,5.3,5.6,5.93,6,6.33,6.66,7,7.12,7.165,7.5,8,8.5,9],Xt=[P,1,Lt,2.5,Rt,F,I,L,R,zt,z],Zt=[P,Lt,F,I,L,z],Qt=[P,F,L,z],B=e=>e.split(`, `).map(e=>e.split(` `).map(Number)),V=e=>{let{length:t,width:n,wheel:r,nose:i,base:a}=y[e];return{length:t,width:n,wheel:r,axles:[i,i+a]}},H={compact:{...V(`compact`),sill:.21,lean:.4,round:[3.1,4],hatch:!0,top:B(`0.42 0.79, 0.8 0.885, 1.12 0.945, 1.27 0.985, 2.04 1.39, 2.35 1.448, 2.75 1.47, 3.3 1.45, 3.75 1.395, 3.95 1.36`),belt:B(`0.42 0.74, 0.9 0.845, 1.27 0.9, 2 0.93, 3.2 0.97, 4 1.0`),plan:B(`0.42 0.95, 0.86 0.995, 2.2 1, 3.5 0.995, 3.95 0.945`),screen:[1.27,2.04],back:[4.28,4.28],windows:[1.5,3.88],posts:B(`2.36 2.47, 3.3 3.36`),nose:B(`0.3 0.8, 0.2 0.775, 0.12 0.735, 0.07 0.7, 0.045 0.67, 0.035 0.63, 0.02 0.56, 0 0.44, 0.01 0.29, 0.05 0.21`),tail:B(`0.3 1.37, 0.27 1.365, 0.235 1.35, 0.225 1.325, 0.06 1.02, 0.045 0.98, 0.035 0.86, 0 0.56, 0.02 0.34, 0.09 0.25`)},estate:{...V(`estate`),sill:.2,lean:.42,round:[3,4],hatch:!0,top:B(`0.42 0.74, 0.9 0.85, 1.3 0.92, 1.45 0.96, 2.3 1.375, 2.65 1.435, 3.05 1.45, 3.7 1.435, 4.2 1.385, 4.42 1.35`),belt:B(`0.42 0.69, 0.9 0.81, 1.45 0.89, 2.2 0.92, 3.6 0.95, 4.5 0.97`),plan:B(`0.42 0.94, 0.88 0.99, 2.2 1, 3.9 0.995, 4.42 0.93`),screen:[1.45,2.3],back:[4.76,4.76],windows:[1.7,4.38],posts:B(`2.62 2.73, 3.56 3.62`),nose:B(`0.3 0.75, 0.2 0.735, 0.12 0.7, 0.07 0.67, 0.05 0.64, 0.04 0.6, 0.02 0.53, 0 0.42, 0.01 0.28, 0.06 0.2`),tail:B(`0.33 1.36, 0.31 1.355, 0.28 1.34, 0.27 1.315, 0.08 0.99, 0.06 0.95, 0.04 0.85, 0 0.56, 0.02 0.33, 0.09 0.25`)},suv:{...V(`suv`),sill:.29,lean:.36,round:[3.6,4.4],hatch:!0,clad:!0,top:B(`0.42 0.98, 0.9 1.06, 1.3 1.12, 1.45 1.155, 2.16 1.56, 2.5 1.635, 2.95 1.67, 3.6 1.65, 4.15 1.59, 4.4 1.55`),belt:B(`0.42 0.92, 0.9 1.01, 1.45 1.06, 2.2 1.08, 3.6 1.11, 4.5 1.14`),plan:B(`0.42 0.96, 0.88 1, 2.2 0.99, 3.7 1, 4.4 0.945`),screen:[1.45,2.16],back:[4.72,4.72],windows:[1.66,4.32],posts:B(`2.52 2.63, 3.46 3.53`),nose:B(`0.28 0.99, 0.19 0.97, 0.12 0.94, 0.07 0.9, 0.05 0.86, 0.035 0.8, 0.02 0.7, 0 0.55, 0.015 0.39, 0.07 0.29`),tail:B(`0.31 1.55, 0.29 1.545, 0.25 1.53, 0.24 1.5, 0.07 1.16, 0.055 1.11, 0.03 0.98, 0 0.66, 0.02 0.43, 0.1 0.34`)},saloon:{...V(`saloon`),sill:.19,lean:.46,round:[2.7,3.2],top:B(`0.42 0.7, 0.8 0.81, 1.08 0.885, 1.22 0.93, 2.1 1.375, 2.45 1.43, 2.8 1.44, 3.15 1.415, 3.45 1.36, 4.18 1.075, 4.4 1.06`),belt:B(`0.42 0.66, 0.9 0.8, 1.22 0.86, 2.2 0.91, 3.4 0.96, 4.4 1.01`),plan:B(`0.42 0.93, 0.84 0.985, 2.2 1, 3.7 0.99, 4.35 0.92`),screen:[1.22,2.1],back:[3.4,4.18],windows:[1.5,3.72],posts:B(`2.55 2.63, 3.42 3.45`),nose:B(`0.28 0.71, 0.18 0.69, 0.1 0.65, 0.06 0.61, 0.045 0.58, 0.035 0.55, 0.015 0.48, 0 0.39, 0.015 0.27, 0.08 0.19`),tail:B(`0.2 1.06, 0.12 1.06, 0.05 1.055, 0.03 1.045, 0.025 1.02, 0.03 0.98, 0.05 0.88, 0 0.6, 0.03 0.33, 0.12 0.25`)},van:{...V(`van`),sill:.28,lean:.14,round:[3.8,7],top:B(`0.42 1.05, 0.75 1.16, 1.02 1.25, 1.84 2.18, 2.1 2.42, 2.5 2.56, 3.1 2.62, 5 2.62, 5.6 2.6`),belt:B(`0.42 0.95, 0.9 1.08, 1.4 1.16, 2.2 1.19, 5.7 1.19`),plan:B(`0.42 0.95, 0.9 0.99, 2 1, 5.2 1, 5.6 0.985`),screen:[1.02,1.84],back:[5.93,5.93],windows:[1.3,2.2],posts:[],blind:2.22,brow:5.6,nose:B(`0.26 1.07, 0.18 1.05, 0.12 1.01, 0.08 0.98, 0.06 0.95, 0.05 0.9, 0.03 0.8, 0 0.55, 0.01 0.38, 0.05 0.28`),tail:B(`0.1 2.6, 0.08 2.595, 0.05 2.57, 0.03 2.52, 0.015 1.3, 0.01 1.2, 0.01 1.05, 0.01 0.7, 0 0.42, 0.03 0.34`)}},$t={compact:{lamp:B(`0.47 0.6, 0.83 0.62, 0.83 0.75, 0.47 0.665`),tail:B(`0.5 0.8, 0.84 0.8, 0.84 0.95, 0.5 0.94`),grille:[.46,.63,.665],intake:[.62,.27,.42],plates:[.46,.57],doors:[1.3,2.4,3.32],spokes:5,mirror:.98},estate:{lamp:B(`0.5 0.57, 0.86 0.58, 0.86 0.7, 0.5 0.65`),tail:B(`0.46 0.79, 0.85 0.79, 0.85 0.92, 0.46 0.89`),grille:[.4,.4,.66],intake:[.7,.24,.34],plates:[.41,.6],doors:[1.42,2.66,3.62],spokes:5,mirror:.97,rail:!0},suv:{lamp:B(`0.48 0.77, 0.88 0.79, 0.88 0.9, 0.48 0.87`),tail:B(`0.5 0.92, 0.88 0.92, 0.88 1.05, 0.5 1.03`),grille:[.38,.62,.87],intake:[.7,.36,.5],plates:[.52,.76],doors:[1.42,2.56,3.55],spokes:5,mirror:1.13,rail:!0},saloon:{lamp:B(`0.5 0.55, 0.85 0.57, 0.84 0.69, 0.5 0.6`),tail:B(`0.44 0.84, 0.86 0.84, 0.86 0.95, 0.44 0.93`),intake:[.6,.23,.33],plates:[.4,.66],doors:[1.3,2.58,3.5],spokes:9,mirror:.96},van:{lamp:B(`0.6 0.78, 0.92 0.8, 0.92 1.0, 0.6 0.92`),tail:B(`0.83 0.74, 0.945 0.74, 0.945 1.36, 0.83 1.36`),grille:[.52,.72,.93],intake:[.66,.34,.5],plates:[.6,.62],doors:[1.22,2.24,3.6],spokes:6,mirror:1.35}};function en(e,t,n,r,[i,a],o,s,c=0){let l=e=>{let n=Math.min(e-i,a-e,o),l=o-Math.sqrt(Math.max(o*o-(o-n)**2,0)),u=r(e)-l,d=c?c+l:0;return Array.from({length:6},(n,r)=>t.onEnd(1,d+(u-d)*r/5,e,s))},u=a-i-2*o,d=[0,.15,.45,1].map(e=>e*o),f=[...d.map(e=>i+e),i+o+u/2,...d.toReversed().map(e=>a-e)];e.of(n);for(let t=0;t+1<f.length;t++){let[n,r]=[l(f[t]),l(f[t+1])];for(let t=0;t<5;t++)e.quad(n[t+1],n[t],r[t],r[t+1])}}var tn=(e,t,n,r)=>[[e,t],[n,t],[n,r],[e,r]];function nn(e,t,n){let{b:r}=t,i=(n,r,i,a,o,s=.004)=>{let c=[a-r>.1?4:1,o-i>.1?4:1];U(e.of(n),t,1,tn(r,i,a,o),c,s)};if(r.length>5){cn(e,t,i);return}let[a,o]=[n.plates[1],r.tail[6][1]];i(`plastic`,0,a+.075,.2,a+.1,.02);let s=n.tail[0][1];if(s-o>.03&&i(`inside`,.56,o,.565,s),r.hatch&&an(e,t),!n.grille)return;let c=r.tail[9][1]+.05,[l,,u]=t.onEnd(1,.52,c+.03,0);e.of(`steel`).bar([l,c,u+.12],[l,c,u-.012],.032,.034,10),e.of(`inside`).bar([l,c,u+.12],[l,c,u-.004],.028,.028,10,!0)}function rn(e){let[t,n]=e.end(1,1,[5,6]).map(e=>e[1]),r=e.end(1,1,[5,6]).map(e=>e[0]),[i,a]=[Math.max(t[1],r[0][1]),Math.min(n[1],r[1][1])];return{at:e=>{let r=Math.min(Math.max((e-t[1])/(n[1]-t[1]),0),1);return(t[0]+(n[0]-t[0])*r)*(10/12)},low:i,high:a}}function an(e,t){let{at:n,low:r,high:i}=rn(t);en(e,t,`glass`,e=>n(e)-.035,[r+.03,i-.02],.055,.004);let a=(e,n,r)=>t.onEnd(1,e,n,r);e.of(`plastic`).bar(a(0,r+.02,.012),a(.3,r+.085,.014),.011,.007,5),e.bar(a(.02,r+.06,.01),a(.42,r+.075,.01),.006,.006,4),sn(e,t,i,6),on(e,t)}function on(e,t){let[n,r,i]=[t.b.windows[1]+.004,.34,5],a=(e,a,o)=>{let s=n-r+r*e/i,c=t.section(s)[4][1];return t.onSide(s,c+(a?.026+.15*(e/i)**1.6+(a-1):-.006),o)};for(let t=0;t<i;t++)e.of(`paint`).quad(a(t,0,.004),a(t+1,0,.004),a(t+1,1,.004),a(t,1,.004)),e.of(`plastic`),e.quad(a(t,1,.004),a(t+1,1,.004),a(t+1,1.016,.004),a(t,1.016,.004))}function sn(e,t,n,r){let i=t.b.tail[2][1],a=t.end(1,1,[6])[0][1][0]-.05,o=e=>{let o=a*e/r,s=.03*(e/r)**4,c=.075*(1-.45*(e/r)**5),l=t.onEnd(1,o,i-s,.001),u=t.onEnd(1,o,n-.012-s,0),d=Math.min(l[2],u[2])-c;return[l,[o,i-.014-s,d],[o,i-.032-s,d+.006],u]};for(let t=0;t<r;t++){let[n,i]=[o(t),o(t+1)];for(let t=0;t<3;t++)e.of(t<2?`paint`:`inside`),e.quad(n[t],i[t],i[t+1],n[t+1]);if(t>1||r<6)continue;let a=(e,t)=>[e[0],e[1]+t,e[2]-.006];e.of(`taillight`),e.quad(a(n[2],.014),a(i[2],.014),a(i[2],.003),a(n[2],.003))}}function cn(e,t,n){n(`inside`,0,.62,.006,2.42),n(`inside`,.77,.62,.776,2.42),n(`inside`,0,2.42,.776,2.427);for(let e of[.86,1.4,2.2])n(`plastic`,.745,e,.81,e+.07,.02);n(`plastic`,.03,1.02,.17,1.06,.022),n(`taillight`,0,2.385,.14,2.41,.01),t.b.blind===void 0&&(en(e,t,`plastic`,()=>.68,[1.3,2.02],.07,.004,.07),en(e,t,`glass`,()=>.65,[1.33,1.99],.055,.008,.1))}function ln(e,t){let{b:n}=t;n.hatch&&sn(e,t,rn(t).high,1),n.length<5||(U(e.of(`inside`),t,1,tn(0,.62,.007,2.42),[1,3],.012),n.blind===void 0&&U(e.of(`glass`),t,1,tn(.09,1.32,.66,2),[1,2],.012))}function U(e,t,n,[r,i,a,o],[s,c],l=.006,u=!1){let d=(e,s)=>{let c=t=>(r[t]*(1-e)+i[t]*e)*(1-s)+(o[t]*(1-e)+a[t]*e)*s;return t.onEnd(n,c(0),c(1),l)};for(let t=0;t<s;t++)for(let r=0;r<c;r++){let[i,a,o,l]=[t/s,(t+1)/s,r/c,(r+1)/c],f=[d(i,o),d(a,o),d(a,l),d(i,l)],p=[[i,o],[a,o],[a,l],[i,l]].map(([e,t])=>u===`own`?[e,t]:[n?.5-e/2:.5+e/2,t]),m=[f[1],f[0],f[3],f[2]];n?e.quad(...m,u?[p[1],p[0],p[3],p[2]]:void 0):e.quad(...f,u?p:void 0)}}var W=(e,t,n,r=0)=>[[0,t],[e,t],[e+r,n],[0,n]];function un(e,t,n){let{b:r}=t;dn(e,t,n);let i=r.tail[9][1];U(e.of(`plastic`),t,1,W(r.width*.36,i+.01,i+.17,.05),[6,3],.008);for(let r of[0,1]){let i=n.plates[r];U(e.of(`plate`),t,r,W(.26,i-.055,i+.055),[3,1],.021,!0)}nn(e,t,n),fn(e,t,n),hn(e,t,n)}function dn(e,t,n){let{b:r}=t,[i,a,o]=n.intake;U(e.of(`inside`),t,0,W(i,a+.045,o,-.05),[12,5],.012),U(e.of(`plastic`),t,0,W(i-.02,(a+o)/2+.01,(a+o)/2+.03),[8,1],.018),U(e.of(`plastic`),t,0,W(Math.min(i+.12,r.width*.42),a-.045,a-.015),[10,1],.012);let s=Math.min(i+.2,r.width*.42),c=[[i+.07,a+.05],[s,a+.08],[s,o+.03],[i+.05,o-.02]];if(U(e.of(`inside`),t,0,c,[4,3],.01),n.grille){let[r,i,a]=n.grille;U(e.of(`chrome`),t,0,W(r-.032,i-.01,a+.01,.045),[8,4],.012),U(e.of(`inside`),t,0,W(r-.045,i,a,.045),[8,4],.016);let o=Math.max(Math.round((a-i)/.045),1);for(let n=0;n<o;n++){let s=i+(n+.5)*(a-i)/o;U(e.of(`plastic`),t,0,W(r-.045+.045*(n+.5)/o,s-.007,s+.007),[6,1],.022)}}}function fn(e,t,n){let{b:r}=t;U(e.of(`headlight`),t,0,n.lamp,[8,3],.007,`own`);let[,i]=n.lamp,a=[[i[0]-.13,i[1]-.05],[i[0],i[1]-.045],[i[0],i[1]-.02],[i[0]-.13,i[1]-.025]];U(e.of(`left`),t,0,a,[4,1],.007),U(e.of(`taillight`),t,1,n.tail,[8,4],r.length>5?.02:.011,`own`);let[,o,s]=n.tail,c=[[o[0]-.15,o[1]+.02],[o[0]-.02,o[1]+.02],[s[0]-.02,o[1]+.055],[s[0]-.15,o[1]+.055]];U(e.of(`left`),t,1,c,[4,1],r.length>5?.025:.016);let[l,u]=o[0]-n.tail[0][0]<.36?[o[0]-.15,o[1]+.075]:[o[0]-.33,o[1]+.02],d=[[l,u],[l+.11,u],[l+.11,u+.03],[l,u+.03]];r.length<5&&U(e.of(`reverse`),t,1,d,[2,1],.016)}function pn(e,t){let{b:n}=t,r=(e,n,r)=>t.onSide(e,n,r),i=(t,n,i,a)=>{let o=[r(t,i,0),r(n,i,0),r(n,a,0),r(t,a,0)];e.of(`paint`);for(let t=0;t<4;t++)e.bar(o[t],o[(t+1)%4],.011,.011,6)},a=(t,n,i,a,o,s)=>{e.of(t);let c=Math.ceil((i-n)/.6);for(let t=0;t<c;t++){let[l,u]=[n+(i-n)*t/c,n+(i-n)*(t+1)/c];e.quad(r(l,a,s),r(u,a,s),r(u,o,s),r(l,o,s)),e.quad(r(l,o,s),r(u,o,s),r(u,o+.004,0),r(l,o+.004,0))}},[o,s]=[2.36,n.length-.4],c=n.axles[1];n.blind!==void 0&&(i(o,3.5,1.32,2.3),i(3.72,c+.35,1.32,2.3),i(c+.52,s,1.32,2.3)),a(`plastic`,3.62,s-.1,1.2,1.225,.014),a(`plastic`,o,c-.46,.55,.66,.016),a(`plastic`,c+.46,s,.55,.66,.016),a(`plastic`,n.axles[0]+.46,o-.06,.55,.66,.016)}function mn(e,t,n){let{b:r}=t,i=r.wheel+Vt+.002;e.of(`plastic`);for(let a of r.axles){let o=[.065,0].map(e=>{let o=Array.from({length:n+1},(o,s)=>{let c=Math.PI-s/n*Math.PI,[l,u]=[a-Math.cos(c)*(i+e),r.wheel+Math.sin(c)*(i+e)];return t.onSide(l,u,.012)}),s=n=>t.onSide(a+n*(i+e),r.sill+.02,.012);return[s(1),...o,s(-1)]});e.grid(o)}}function hn(e,t,n){let{b:r}=t,i=e=>t.section(e)[4][1];gn(e,t),r.length>5&&pn(e,t);for(let r of n.doors.slice(1)){let n=i(r)-.13,a=(e,i,a)=>t.onSide(r-.05-e,n+i,a);e.of(`inside`).quad(a(.21,-.02,.003),a(0,-.02,.003),a(0,.02,.003),a(.21,.02,.003)),e.of(`paint`),e.quad(a(.2,-.011,.03),a(.01,-.011,.03),a(.01,.013,.028),a(.2,.013,.028)),e.quad(a(.2,.013,.028),a(.01,.013,.028),a(.01,.017,0),a(.2,.017,0))}let a=r.windows[0]+.16,[o,s,c]=t.onSide(a,n.mirror-.06),l=r.length>5?.17:.075;e.of(`plastic`).bar([o-.05,s,c],[o+.08,s+.03,c],.022,.02,5),e.of(`paint`).egg([o+.15,s+l*.75,c+.01],[.105,l,.06],12,7,1.35);let u=(t,n,r,i)=>{e.of(t);let a=e=>{let t=e/12*Math.PI*2,a=e=>Math.sign(e)*Math.abs(e)**.55;return[o+.15+a(Math.cos(t))*n,s+l*.75+a(Math.sin(t))*r,c-i]};for(let t=0;t<12;t++)e.tri([o+.15,s+l*.75,c-i],a(t+1),a(t))};if(u(`plastic`,.092,l*.88,.05),u(`chrome`,.08,l*.76,.054),!n.rail)return;let d=e=>{let n=t.section(e)[7];return[n[0]+.015,n[1]+.03,n[2]]};e.of(`plastic`);let[f,p]=[r.screen[1]+.25,r.windows[1]-.15];for(let t=0;t<5;t++)e.bar(d(f+(p-f)*t/5),d(f+(p-f)*(t+1)/5),.014,.014,5)}function gn(e,t){let{b:n}=t,[r,i]=n.screen,a=(e,n,r)=>{let i=t.at(e,7+2*(1-n));return[i[0],i[1]+r,i[2]+r*.6]},o=e=>r+(i-r)*e;e.of(`plastic`),e.bar(a(o(-.03),.92,.012),a(o(.13),.2,.018),.008,.006,4),e.bar(a(o(.05),.75,.014),a(o(.16),.12,.014),.007,.007,4);let s=n.length-(n.hatch?.75:n.length-n.back[0]+.12);if(n.blind===void 0){let n=t.section(s)[9];e.of(`paint`).egg([0,n[1]+.012,n[2]],[.018,.045,.075],6,5,1.2)}let[c,l]=[n.axles[1]+.12,t.section(n.axles[1]+.12)[4][1]-.2];e.of(`inside`);let u=(n,r,i,a)=>{let[o,s]=[(i-n)/4,(a-r)/4],c=i-n>a-r,l=(e,l)=>c?t.onSide(n+o*e,l?a:r,.005):t.onSide(l?n:i,r+s*e,.005);for(let t=0;t<4;t++)e.quad(l(t,0),l(t+1,0),l(t+1,1),l(t,1))};u(c,l,c+.005,l+.16),u(c+.17,l,c+.175,l+.16),u(c,l,c+.175,l+.005),u(c,l+.155,c+.175,l+.16)}function _n(e,t,n,r){let i=[[4,2],[4,1],[1,1]][r-1];if(U(e.of(`headlight`),t,0,n.lamp,i,r===2?.024:.014,`own`),U(e.of(`taillight`),t,1,n.tail,i,r===2?.024:.015,`own`),r>1)return;let a=(e,t,n)=>[[0,t],[e,t],[e,n],[0,n]],[o,s,c]=n.grille??n.intake;U(e.of(`inside`),t,0,a(o,s,c),[3,2],.014);for(let r of[0,1]){let i=n.plates[r];U(e.of(`plate`),t,r,a(.26,i-.055,i+.055),[1,1],.021,!0)}let[,l,u]=n.tail,d=[[l[0]-.15,l[1]+.02],[l[0]-.02,l[1]+.02],[u[0]-.02,l[1]+.055],[u[0]-.15,l[1]+.055]];U(e.of(`left`),t,1,d,[2,1],.02),ln(e,t);let[f,p,m]=t.onSide(t.b.windows[0]+.16,n.mirror);e.of(`paint`).egg([f+.13,p,m],[.1,t.b.length>5?.16:.07,.06],5,3,1.4),e.of(`inside`);let[h,g]=[t.b.sill+.12,e=>t.section(e)[4][1]-.02];for(let[r,i]of n.doors.entries()){let n=Math.max(h,t.arch(i)&&t.arch(i)+.03);for(let r=0;r<2;r++){let a=(e,a)=>t.onSide(i+e,n+(g(i)-n)*(r+a)/2,.008);e.quad(a(0,0),a(.011,0),a(.011,1),a(0,1))}if(!r)continue;let a=(e,n)=>t.onSide(i-e,g(i)-.11+n,.012);e.quad(a(.24,0),a(.06,0),a(.06,.024),a(.24,.024))}let[_,ee,te]=n.intake;n.grille&&U(e,t,0,a(_,ee+.045,te),[3,1],.014)}var vn=class extends Kt{c;constructor(e){super({length:e.length,width:e.width,wheel:e.wheel,axles:e.axles,sill:e.sill,nose:e.nose,tail:e.tail,round:e.round,lean:0,top:[[0,e.roof[1]],[e.length,e.roof[1]]],belt:[[0,e.pane[0]],[e.length,e.pane[0]]],plan:[[0,1],[e.length,1]],screen:[-9,-9],back:[99,99],windows:[0,0],posts:[]}),this.c=e}get ends(){return[this.c.ends[0],this.c.length-this.c.ends[1]]}section(e){let{c:t}=this,n=t.width/2,r=t.length/2-e,i=Math.max(t.sill,this.arch(e)),a=[],[o,s]=t.pane,[c,l]=t.roof;return a[P]=[n-.03,i,r],a[It]=[n,i+.05,r],a[Lt]=[n,Math.max(o-.1,i+.07),r],a[Rt]=[n,Math.max(o,i+.09),r],a[F]=[n-t.lean*.4,(o+s)/2,r],a[I]=[n-t.lean,s,r],a[L]=[n-t.lean-.02,s+(c-s)*.75,r],a[R]=[n-t.lean-.1,c,r],a[zt]=[(n-t.lean)*.6,l-.02,r],a[z]=[0,l,r],a}at(e,t){let n=this.section(e),[r,i]=[Math.floor(t),t%1],a=n[r];return i?a.map((e,t)=>e+(n[r+1][t]-e)*i):a}flank(e,t){let[n,r]=this.c.pane;return this.c.width/2-this.c.lean*Math.max((t-n)/(r-n),0)*.8}arch(e){let{wheel:t,axles:n,closed:r}=this.c;if(r)return 0;let i=t+.05,a=Math.min(Math.abs(e-n[0]),Math.abs(e-n[1]));return a<i?t+Math.sqrt(i*i-a*a):0}stuffAt(e){let[t,n,r,i,a]=this.c.bands;return e===P?t:e<Rt?n:e<I?r:e<R?i:a}endStuff(e,t,n){return t===Lt&&!e&&n<.9||t===I&&!e?this.c.bands[2]:this.stuffAt(t)}stations(e){let[t,n]=this.ends,r=[t,n];if(this.c.closed){let i=[8,4,1][e];for(let e=1;e<i;e++)r.push(t+(n-t)*e/i);return r.sort((e,t)=>e-t)}let i=[12,6,2][e];for(let e of this.c.axles)for(let t=0;t<=i;t++)r.push(e+(this.c.wheel+.05)*Math.cos(t/i*Math.PI));return r.filter(e=>e>=t&&e<=n).sort((e,t)=>e-t)}};function yn(e,t,[n,r,i,a],o){let s=(e,n)=>{let r=t.onEnd(0,Math.abs(e),n,o);return[e,r[1],r[2]]},c=(e,t,n)=>s(e[0]+(t[0]-e[0])*n,e[1]);for(let t=0;t<4;t++){let[o,s]=[t/4,(t+1)/4],l=[[o,0],[s,0],[s,1],[o,1]];e.quad(c(n,r,o),c(n,r,s),c(a,i,s),c(a,i,o),l)}}function G(e,t,[n,r],[i,a],o){let s=(e,n,r)=>{let i=r%o/o*Math.PI*2;return[t[0]+e,t[1]+Math.sin(i)*n,t[2]+Math.cos(i)*n]};for(let t=0;t<o;t++)e.quad(s(n,r,t),s(i,a,t),s(i,a,t+1),s(n,r,t+1))}function bn(e,t,n){let{x:r,y:i,z:a,r:o,width:s}=t,c=t.motion??`wheel`,l=[o>.28?32:o>.15?24:16,13,7][n],u=[r,i,a],d=o*(t.rim??.68);if(e.of(`tyre`,c,u),n===2){G(e,u,[0,o],[0,0],l),e.of(`rim`,c,u),G(e,u,[.006,d*.9],[.006,0],l);return}if(G(e,u,[-s,o*.97],[-.02,o],l),n===1){G(e,u,[-.02,o],[-.004,d],l),e.of(`rim`,c,u),G(e,u,[-.004,d],[-.02,d*.78],l),e.of(`inside`,c,u),G(e,u,[-.02,d*.78],[-.03,0],l),e.of(`rim`,c,u);for(let t=0;t<5;t++){let n=t/5*Math.PI*2,o=(e,t)=>[r-.012,i+Math.sin(n)*e+Math.cos(n)*t,a+Math.cos(n)*e-Math.sin(n)*t];e.quad(o(0,.04),o(d*.85,.034),o(d*.85,-.034),o(0,-.04))}return}G(e,u,[-.02,o],[-.004,o*.965],l),G(e,u,[-.004,o*.965],[.003,o*.86],l),G(e,u,[.003,o*.86],[-.006,d],l),e.of(`rim`,c,u),G(e,u,[-.006,d],[-.012,d*.965],l);let f=Math.min(s*.75,.16);G(e,u,[-.012,d*.965],[-.04,d*.93],l),e.of(`inside`,c,u),G(e,u,[-.04,d*.93],[-f,d*.9],l),G(e,u,[-f,d*.9],[-f,0],l),s>.12&&(e.of(`steel`,c,u),G(e,u,[-f*.72,d*.68],[-f*.72,d*.36],22),e.of(`inside`,c,u),G(e,u,[-f*.7,d*.36],[-.05,d*.2],12)),xn(e,t,d,c)}function xn(e,t,n,r){let{x:i,y:a,z:o}=t,s=t.spokes??5;e.of(`rim`,r,[i,a,o]);let c=(e,t,n,r)=>{let[s,c]=[Math.cos(e),Math.sin(e)];return[i+r,a+c*t+s*n,o+s*t-c*n]};for(let t=0;t<s;t++)for(let r of s<7?[-.13,.13]:[0]){let[i,a]=[t/s*Math.PI*2,t/s*Math.PI*2+r*1.4],[o,l]=s<7?[n*.095,n*.1]:[n*.085,n*.075],[u,d]=[n*.16,n*.97],f=[c(i,u,-o,-.008),c(a,d,-l,-.016),c(a,d,l,-.016)];e.quad(c(i,u,o,-.008),f[2],f[1],f[0]),e.quad(f[0],f[1],c(a,d,-l,-.06),c(i,u,-o,-.06)),e.quad(c(i,u,o,-.06),c(a,d,l,-.06),f[2],c(i,u,o,-.008))}G(e,[i,a,o],[-.03,n*.25],[-.008,n*.2],14),G(e,[i,a,o],[-.008,n*.2],[-.012,n*.13],14),e.of(`inside`,r,[i,a,o]);for(let t=0;t<5;t++){let r=(t+.5)/5*Math.PI*2;G(e,[i,a+Math.sin(r)*n*.175,o+Math.cos(r)*n*.175],[-.0065,n*.028],[-.0065,0],6)}e.of(`rim`,r,[i,a,o]),G(e,[i,a,o],[-.012,n*.13],[-.004,n*.11],14),G(e,[i,a,o],[-.004,n*.11],[-.002,0],14)}var{length:K,width:Sn,nose:q,base:J,wheel:Cn}=y.bus,wn=K/2,Tn=[[.55,1.8],[5.05,6.35],[9.75,10.95]],Y=new vn({length:K,width:Sn,wheel:Cn,axles:[q,q+J],sill:.3,pane:[1.08,2.5],roof:[2.86,2.95],lean:.05,ends:[.4,.25],round:[3.4,6],nose:[[.3,2.95],[.24,2.93],[.12,2.86],[.06,2.72],[.05,2.5],[.03,1.8],[.01,1.08],[0,.95],[.03,.4],[.07,.3]],tail:[[.2,2.95],[.16,2.93],[.08,2.86],[.05,2.72],[.04,2.5],[.03,1.8],[.02,1.08],[0,.95],[.03,.42],[.08,.34]],bands:[`plastic`,`blue`,`pane`,`blue`,`white`]}),X=(e,t,n)=>[[0,t],[e,t],[e,n],[0,n]],En=[[`headlight`,0,B(`0.66 0.63, 1.15 0.65, 1.14 0.83, 0.72 0.8`)],[`left`,0,B(`0.7 0.53, 0.98 0.54, 0.98 0.575, 0.7 0.57`)],[`taillight`,1,B(`1.05 0.8, 1.2 0.8, 1.2 1.5, 1.05 1.5`)],[`left`,1,B(`1.05 1.52, 1.2 1.52, 1.2 1.72, 1.05 1.72`)]],Dn=B(`-0.85 2.56, 0.85 2.56, 0.85 2.82, -0.85 2.82`);function On(e){let t=new E,n=e<2?Jt:Zt;Y.half(t,Y.stations(Math.min(e,2)),n,[10,4,2,1][e]);for(let[n,r,i]of En)U(t.of(n),Y,r,i,r?[2,2]:e?[2,1]:[6,2],.012,`own`);if(e<3)for(let n of[q,q+J]){let r={x:Sn/2-.03,y:Cn,z:wn-n,r:Cn,width:.28},i=n===q?`front`:`wheel`;bn(t,{...r,rim:.6,spokes:8,motion:i},e)}return e===0&&kn(t),t.mirror({left:`right`}),yn(t.of(`display`),Y,Dn,.03),e<3&&An(t,e),t}function kn(e){U(e.of(`inside`),Y,0,X(.6,.4,.55),[5,1],.006),U(e.of(`plate`),Y,0,X(.26,.58,.69),[3,1],.014,!0),U(e.of(`plate`),Y,1,X(.26,.72,.83),[3,1],.014,!0),U(e.of(`blue`),Y,1,X(1,1.06,1.72),[4,3],.012);for(let t=0;t<7;t++)U(e.of(`inside`),Y,1,X(.62,1.14+t*.062,1.17+t*.062),[3,1],.016);U(e.of(`inside`),Y,1,X(1,1.055,1.062),[4,1],.015);let t=wn-.12;e.of(`plastic`).bar([1.16,2.72,t],[1.34,2.66,t+.24],.022,.022,5),e.bar([1.34,2.66,t+.24],[1.36,2.36,t+.22],.022,.022,5),e.egg([1.37,2.16,t+.2],[.12,.21,.06],8,5,1.8);let n=(e,t)=>Y.onEnd(0,e,t,.025);e.bar(n(.04,1.12),n(.98,1.17),.009,.008,4),e.bar(n(.16,1.03),n(.5,1.15),.012,.009,4);let r=(t,n,r,i)=>U(e.of(`inside`),Y,0,B(`${t} ${n}, ${r} ${n}, ${r} ${i}, ${t} ${i}`),[4,1],.006);r(0,.93,1.02,.938),r(.6,.4,.608,.93),e.of(`inside`);for(let t=2.1,n=0;t<K-.6;t+=1.42,n++){let r=(e,n,r=.006)=>Y.onSide(t+e,n,r);e.quad(r(0,1.1),r(.035,1.1),r(.035,1.8),r(0,1.8)),e.quad(r(0,1.8),r(.035,1.8),r(.035,2.48),r(0,2.48)),n%2&&t+1.42<K&&e.quad(r(.035,2.13),r(1.42,2.13),r(1.42,2.15),r(.035,2.15)),[q,q+J].some(e=>Math.abs(t-e)<Cn+.12)||e.quad(r(0,.36,.003),r(.008,.36,.003),r(.008,1.06,.003),r(0,1.06,.003))}let i=(e,t)=>Y.onSide(e,t,.003);for(let[t,n]of[[.6,q-.62],[q+.62,q+J-.62],[q+J+.62,K-.3]])e.quad(i(t,.62),i(n,.62),i(n,.628),i(t,.628))}function An(e,t){let n=(n,r,i,a)=>e.of(`white`).egg([0,2.93,wn-(n+r)/2],[i,a,(r-n)/2],t?8:12,t?3:5,3);if(n(1.6,4.4,.95,.13),n(5,8.4,.95,.13),n(9.4,11.2,.9,.12),t===2)return;let r=(e,t,n)=>{let r=Y.onSide(e,t,n);return[-r[0],r[1],r[2]]};for(let[t,n]of Tn){let i=(t,n,i,a,o)=>e.quad(r(n,i,o),r(t,i,o),r(t,a,o),r(n,a,o));e.of(`plastic`),i(t,n,.36,1.1,.008),i(t,n,1.1,2.55,.008),e.of(`pane`);let a=(t+n)/2;for(let[e,r]of[[t+.05,a-.02],[a+.02,n-.05]])i(e,r,.46,1.1,.016),i(e,r,1.1,2.48,.016)}e.of(`display`),e.quad(r(3.3,2.22,.016),r(2.05,2.22,.016),r(2.05,2.44,.016),r(3.3,2.44,.016),[[0,0],[1,0],[1,1],[0,1]])}var Z={hatch:{kind:`compact`,body:{top:B(`0.42 0.82, 0.8 0.9, 1.1 0.955, 1.24 0.99, 1.98 1.385, 2.3 1.45, 2.8 1.475, 3.4 1.46, 3.8 1.42, 3.95 1.39`),belt:B(`0.42 0.77, 0.9 0.86, 1.24 0.915, 2 0.935, 3.2 0.955, 4 0.975`),screen:[1.24,1.98],windows:[1.46,3.62],posts:B(`2.34 2.44, 3.28 3.34`),nose:B(`0.3 0.83, 0.2 0.81, 0.11 0.775, 0.06 0.74, 0.04 0.7, 0.03 0.65, 0.015 0.57, 0 0.45, 0.02 0.3, 0.06 0.22`),tail:B(`0.26 1.4, 0.23 1.395, 0.19 1.38, 0.18 1.35, 0.07 1.02, 0.055 0.98, 0.04 0.86, 0 0.56, 0.02 0.34, 0.09 0.25`)},face:{lamp:B(`0.45 0.58, 0.83 0.6, 0.81 0.77, 0.45 0.74`),tail:B(`0.56 0.78, 0.84 0.78, 0.82 1, 0.58 0.98`),grille:[.41,.62,.71],intake:[.55,.28,.4],plates:[.47,.67],doors:[1.3,2.39,3.34],spokes:7}},touring:{kind:`estate`,body:{top:B(`0.42 0.79, 0.9 0.87, 1.3 0.93, 1.45 0.965, 2.3 1.38, 2.65 1.44, 3.1 1.46, 3.8 1.45, 4.25 1.41, 4.45 1.37`),belt:B(`0.42 0.74, 0.9 0.83, 1.45 0.89, 2.2 0.915, 3.6 0.935, 4.5 0.95`),windows:[1.7,4.36],posts:B(`2.6 2.7, 3.5 3.57`),nose:B(`0.26 0.79, 0.17 0.775, 0.09 0.745, 0.05 0.71, 0.035 0.67, 0.03 0.62, 0.015 0.54, 0 0.42, 0.01 0.28, 0.06 0.2`)},face:{lamp:B(`0.44 0.6, 0.87 0.61, 0.86 0.715, 0.44 0.7`),tail:B(`0.62 0.66, 0.87 0.66, 0.85 0.99, 0.68 0.99`),grille:[.34,.42,.7],plates:[.4,.74],doors:[1.42,2.64,3.6],spokes:10}},cross:{kind:`suv`,body:{top:B(`0.42 0.97, 0.9 1.05, 1.3 1.11, 1.45 1.15, 2.16 1.55, 2.5 1.625, 2.95 1.655, 3.5 1.62, 4 1.51, 4.4 1.38`),windows:[1.66,4.2],posts:B(`2.52 2.63, 3.4 3.47`),tail:B(`0.3 1.385, 0.28 1.38, 0.24 1.36, 0.225 1.33, 0.07 1.17, 0.055 1.12, 0.03 0.98, 0 0.66, 0.02 0.43, 0.1 0.34`)},face:{lamp:B(`0.44 0.81, 0.88 0.84, 0.88 0.92, 0.44 0.88`),tail:B(`0.3 1, 0.89 0.99, 0.89 1.07, 0.3 1.06`),grille:[.4,.56,.8],plates:[.48,.8],doors:[1.42,2.56,3.5],spokes:7,rail:!1}},limousine:{kind:`saloon`,body:{top:B(`0.42 0.76, 0.9 0.87, 1.22 0.925, 1.34 0.95, 2.15 1.375, 2.5 1.43, 2.85 1.44, 3.15 1.42, 3.4 1.37, 3.95 1.09, 4.4 1.05`),belt:B(`0.42 0.71, 0.9 0.82, 1.4 0.875, 2.2 0.905, 3.4 0.935, 4.4 0.97`),screen:[1.34,2.15],back:[3.36,3.96],windows:[1.6,3.68],posts:B(`2.58 2.68, 3.4 3.44`),nose:B(`0.28 0.77, 0.18 0.755, 0.1 0.72, 0.06 0.69, 0.045 0.65, 0.035 0.6, 0.015 0.53, 0 0.42, 0.015 0.28, 0.07 0.2`),tail:B(`0.2 1.045, 0.12 1.04, 0.06 1.03, 0.04 1.01, 0.03 0.98, 0.03 0.94, 0.03 0.84, 0 0.58, 0.03 0.33, 0.12 0.25`)},face:{lamp:B(`0.46 0.57, 0.85 0.585, 0.84 0.705, 0.46 0.68`),tail:B(`0.5 0.77, 0.86 0.77, 0.85 0.92, 0.5 0.9`),grille:[.34,.45,.68],intake:[.6,.24,.36],plates:[.4,.6],doors:[1.4,2.63,3.52],spokes:5}},crew:{kind:`van`,body:{blind:void 0,windows:[1.3,5.3],posts:B(`2.2 2.34, 3.55 3.65, 4.55 4.65`)},face:{spokes:5}}},jn=e=>e in Z?Z[e].kind:e;function Mn(e){let t=jn(e),n=Z[e];return{body:{...H[t],...n?.body},face:{...$t[t],...n?.face}}}var Nn=new Set([`estate`,`limousine`]);function Pn(e){let{b:t}=e,n=new E,[r,i]=[t.width/2-.03,t.length/2-.05],a=e=>t.length/2-e,o=t.belt[3][1],s=Math.max(...t.top.map(([,e])=>e))-.02,[c,l]=[a(t.length-.12),a(t.screen[0])],[u,d]=[a(t.hatch||t.blind?t.length-.4:t.back[0]),a(t.screen[1])],f=(e,t,n,r)=>[[e,t,r],[e,t,n],[-e,t,n],[-e,t,r]],p=(e,t)=>{for(let r=0;r<4;r++){let i=(r+1)%4;n.quad(e[r],e[i],t[i],t[r])}},[m,h]=[f(r,.2,-i,i),f(r,o-.04,-i,i)],[g,_]=[f(r-.07,o,c,l),f(r-.25,s,u,d)];return p(m,h),n.quad(h[0],h[1],h[2],h[3]),n.of(t.blind?`paint`:`glass`),p(g,_),n.of(`paint`).quad(_[0],_[1],_[2],_[3]),n}function Fn(e,t){let{body:n,face:r}=Mn(e),i=new Kt(n);if(t===4)return Pn(i);let{b:a}=i;t||(i.seams=r.doors),i.plain=!Nn.has(e);let o=new E,s=[Yt,Xt.map(e=>e===2.5&&a.brow?a.brow:e).sort((e,t)=>e-t),Zt,Qt][t],c=[12,5,3,1][t];i.drawn={lines:s,steps:c},i.half(o,qt(i,t),s,c),t===0?un(o,i,r):_n(o,i,r,t),a.clad&&t<2&&mn(o,i,t?6:16);let l=a.width/2-.02;for(let[e,n]of a.axles.entries()){let i={x:l,y:a.wheel,z:a.length/2-n,r:a.wheel,width:.2},s=e?`wheel`:`front`;t<3&&bn(o,{...i,motion:s,spokes:r.spokes},t)}return o.mirror({left:`right`}),e===`estate`&&In(o,i,t),o}function In(e,t,n){if(n>2)return;let r=2.75,i=t.section(r).at(-1)[1]-.01,a=t.b.length/2-r;e.of(`plastic`,`taxi`,[0,i-.2,a]).box([-.2,i,a-.07],[.2,i+.03,a+.07]),e.of(`sign`,`taxi`,[0,i-.2,a]);let o=(e,t,n)=>[e*(1-t*.6),i+.03+t,a+n*(.055-t*.25)],s=[[0,0],[1,0],[1,1],[0,1]];e.quad(o(-.19,0,1),o(.19,0,1),o(.19,.13,1),o(-.19,.13,1),s),e.quad(o(.19,0,-1),o(-.19,0,-1),o(-.19,.13,-1),o(.19,.13,-1),s),e.quad(o(.19,0,1),o(.19,0,-1),o(.19,.13,-1),o(.19,.13,1)),e.quad(o(-.19,0,-1),o(-.19,0,1),o(-.19,.13,1),o(-.19,.13,-1)),e.quad(o(-.19,.13,1),o(.19,.13,1),o(.19,.13,-1),o(-.19,.13,-1))}var Ln=(e,t)=>e===`kick`?zn(t):Bn(t);function Rn(e,t,n,r,i){let a=new E;bn(a,{x:r/2,y:n,z:t,r:n,width:r/2,rim:.62,spokes:6,motion:t>0?`front`:`wheel`},i===0?0:2),a.mirror(),e.add(a)}function zn(e){let t=new E,n=[10,6,4][e],[r,i]=[.43,-.42];Rn(t,r,.12,.055,e),Rn(t,i,.12,.055,e);let a=[0,.3,r-.05],o=[0,1.14,r-.2];return t.of(`plastic`).box([-.085,.1,-.32],[.085,.165,.27]),t.of(`leather`).box([-.075,.165,-.31],[.075,.17,.25]),t.of(`paint`).bar([0,.15,.25],a,.036,.036,n),t.bar(a,o,.03,.024,n,!0),t.of(`steel`).bar(a,[0,.12,r],.028,.03,n),t.of(`plastic`),t.bar([-.24,1.15,r-.24],[.24,1.15,r-.24],.014,.014,n,!0),t.egg([0,.27,r+.01],[.04,.02,.13],n,4,1.5),t.egg([0,.25,i],[.04,.02,.14],n,4,1.5),t.egg([0,1.13,r-.16],[.045,.05,.04],n,4,1.8),t.of(`headlight`).egg([0,.98,r-.125],[.025,.03,.015],n,4),t.of(`taillight`).box([-.025,.24,i-.15],[.025,.27,i-.14]),t.of(`steel`).bar([.03,.12,-.05],[.15,.01,-.1],.008,.008,4),t}function Bn(e){let t=new E,n=[16,9,6][e],r=[9,5,4][e],[i,a]=[.63,-.62];Rn(t,i,.225,.1,e),Rn(t,a,.225,.11,e),t.of(`paint`),t.egg([0,.55,-.5],[.19,.2,.44],n,r,1.35),t.egg([0,.42,i+.01],[.075,.07,.24],n,r,1.3),t.of(`plastic`).box([-.17,.26,-.22],[.17,.33,.38]);let o=Array.from({length:e?4:8},(t,n,r=e?3:7)=>{let i=n/r,[a,o]=[.3+i*.62,.4+Math.sin(i*2.4)*.075-i*.04],s=.16+Math.sin(i*Math.PI)*.07-i*.03;return[1,.5,0,-.5,-1].map(e=>[s*e,a,o+.05*(1-e*e)])});if(t.of(`paint`).grid(o),t.of(`plastic`).grid(o.map(e=>e.map(([e,t,n])=>[e,t,n-.02]).reverse())),t.of(`paint`).egg([0,1,.42],[.13,.09,.11],n,r,1.3),t.of(`headlight`).egg([0,1,.515],[.06,.055,.025],n,r),t.of(`steel`).bar([0,.4,i-.02],[0,.9,.43],.03,.03,n),t.of(`plastic`).bar([-.33,1.03,.33],[.33,1.03,.33],.015,.015,6,!0),t.of(`leather`).egg([0,.79,-.32],[.145,.055,.37],n,r,1.6),t.of(`taillight`).egg([0,.62,-.92],[.06,.035,.02],n,4),t.of(`plastic`).box([-.09,.3,-.95],[.09,.45,-.93]),t.of(`plate`).quad([.1,.42,-.955],[-.1,.42,-.955],[-.1,.6,-.94],[.1,.6,-.94],[[0,0],[1,0],[1,1],[0,1]]),t.of(`steel`).bar([.13,.28,-.35],[.14,.24,-.86],.045,.05,8,!0),e===2)return t;for(let e of[-1,1])t.of(`chrome`).bar([e*.2,1.04,.34],[e*.3,1.24,.36],.006,.006,4),t.egg([e*.3,1.27,.36],[.05,.045,.012],8,4),t.of(`left`).egg([e*.17,.86,.47],[.03,.025,.02],6,4);return t}var{section:Q,width:Vn,bogie:Hn}=ce,$=.24,Un=[[$,3.24],[$,3.22],[$,3.1],[$,2.95],[$,2.45],[$,1.7],[$,.98],[$,.88],[$,.33],[$,.28]],Wn=[[1.3,3.24],[1.02,3.22],[.74,3.1],[.6,2.95],[.42,2.45],[.14,1.7],[.01,.98],[0,.88],[.09,.4],[.2,.3]],Gn=e=>new vn({length:Q,width:Vn,wheel:.33,axles:[Q/2-Hn/2,Q/2+Hn/2],sill:.26,pane:[.98,2.45],roof:[3.08,3.24],lean:.05,ends:[e===`head`||e===`tail`?1.35:$,$],nose:e===`head`||e===`tail`?Wn:Un,tail:Un,round:[2.5,9],closed:!0,bands:[`grey`,`blue`,`pane`,`white`,`grey`]}),Kn={head:[[1.5,2.35],[6.65,7.95]],middle:[[1.3,2.6]],power:[[6.6,7.9]],tail:[[1.3,2.6]]};function qn(e,t){let n=Gn(e),r=new E,i=t<2?Jt:Zt;n.half(r,n.stations(t),i,e===`head`||e===`tail`?[12,6,2][t]:1);let a=Q/2;if((e===`head`||e===`tail`)&&Jn(r,n,e===`tail`,t),t<2){for(let e of[Hn/2,-Hn/2])bn(r,{x:ce.gauge/2+.07,y:.33,z:e,r:.33,width:.14,rim:.86,spokes:8},1);Xn(r,n,e),r.of(`steel`).box([.3,.2,-1.4],[.98,.33,1.4])}return r.mirror({left:`right`}),t<2&&Qn(r,n,Kn[e],e===`tail`),t||Zn(r,n,e),$n(r,-a,t),(e===`middle`||e===`power`)&&$n(r,a,t),er(r,e,t),e===`power`&&nr(r,t),e===`head`&&yn(r.of(`display`),n,[[-.6,2.56],[.6,2.56],[.56,2.84],[-.56,2.84]],.04),e===`tail`?(yn(r.of(`number`),n,[[-.2,2.56],[.2,2.56],[.2,2.84],[-.2,2.84]],.04),new E().add(r,e=>[-e[0],e[1],-e[2]])):r}function Jn(e,t,n,r){let i=r?[2,1]:[6,2],a=n?`taillight`:`headlight`;if(U(e.of(`inside`),t,0,[[.42,.56],[.98,.6],[.98,.84],[.42,.76]],i,.01),U(e.of(a),t,0,[[.48,.63],[.78,.65],[.78,.76],[.48,.72]],i,.02,`own`),U(e.of(`left`),t,0,[[.82,.66],[.95,.67],[.95,.78],[.82,.76]],i,.02),r)return;U(e.of(`plastic`),t,0,[[0,.32],[.9,.36],[.9,.46],[0,.46]],[6,1],.02);let[o,s,c]=t.onSide(1.4,2.5,0);e.of(`plastic`).bar([o-.03,s,c],[o+.2,s+.02,c+.06],.025,.02,5);let l=(e,n)=>t.onEnd(0,e,n,.03);e.bar(l(.1,1.04),l(.44,1.62),.02,.014,5),e.bar(l(.46,1.2),l(.42,2.02),.012,.012,4);let u=(n,r,i,a)=>U(e.of(`inside`),t,0,Yn(n,r,i,a),[3,1],.008);u(0,.8,.36,.808),u(.352,.48,.36,.8)}var Yn=(e,t,n,r)=>[[e,t],[n,t],[n,r],[e,r]];function Xn(e,t,n){let r=n===`head`||n===`tail`?2.5:1.1;e.of(`inside`);for(let n=r;n<Q-.6;n+=1.36){let r=(e,r)=>t.onSide(n+e,r,.006);e.quad(r(0,1),r(.06,1),r(.06,1.72),r(0,1.72)),e.quad(r(0,1.72),r(.06,1.72),r(.06,2.43),r(0,2.43))}for(let n=r+.03,i=0;n<Q-.4;n+=1.36,i++){let r=(e,r)=>t.onSide(n+e,r,.003);if(e.quad(r(0,.33),r(.009,.33),r(.009,.86),r(0,.86)),i%2||n+1.3>Q)continue;let a=(e,r)=>t.onSide(n+e,r,.007);e.quad(a(.03,2.06),a(1.32,2.06),a(1.32,2.085),a(.03,2.085))}let i=(e,n)=>t.onSide(e,n,.003);e.quad(i(r,.6),i(Q-.3,.6),i(Q-.3,.608),i(r,.608)),e.of(`white`);let a=(e,n)=>t.onSide(e,n,.004),o=n===`head`||n===`tail`?1.4:.3;e.quad(a(o,.86),a(Q-.3,.86),a(Q-.3,.93),a(o,.93))}function Zn(e,t,n){let r=n===`head`||n===`tail`?3.95:2.55;e.of(`display`);for(let n of[1,-1]){let i=(e,i)=>{let[a,,o]=t.onSide(r+(n>0?e:1-e)*1.2,i,.005);return[n*a,i,o]};e.quad(i(0,2.2),i(1,2.2),i(1,2.4),i(0,2.4),[[0,0],[1,0],[1,1],[0,1]])}}function Qn(e,t,n,r){for(let[i,a]of n){let n=(e,n,i)=>{let a=t.onSide(e,n,i);return[r?a[0]:-a[0],a[1],a[2]]},o=(t,i,a,o,s)=>{let[c,l,u,d]=[n(i,a,s),n(t,a,s),n(t,o,s),n(i,o,s)];r?e.quad(l,c,d,u):e.quad(c,l,u,d)};e.of(`inside`),o(i,a,.3,.98,.006),o(i,a,.98,2.52,.006);let s=(i+a)/2,c=a-i>1?[[i+.025,s-.008],[s+.008,a-.025]]:[[i+.025,a-.025]];for(let[t,n]of c)e.of(`blue`),o(t,n,.33,.98,.014),e.of(`plastic`),o(t,n,.98,2.49,.014),e.of(`pane`),o(t+.06,n-.06,.62,.98,.019),o(t+.06,n-.06,.98,2.42,.019);e.of(`sign`),o(s+.02,s+.055,1.24,1.3,.026)}}function $n(e,t,n){let r=n?1:3,i=Math.sign(t),a=(e,t)=>{let[n,r,i]=[Vn/2-.09-t,.4,3.12-t];return[[-n,r,e],[-n,i-.2,e],[-n+.2,i,e],[n-.2,i,e],[n,i-.2,e],[n,r,e]]};e.of(`bellows`);for(let o=0;o<r;o++){let[s,c]=[t-i*$*(1-o/r),t-i*$*(1-(o+1)/r)],l=(s+c)/2,u=n?[a(s,0),a(c+i*.02,0)]:[a(s,.04),a(l,0),a(c,.04)];for(let t=0;t+1<u.length;t++){let[n,r]=[u[t],u[t+1]];for(let t=0;t<5;t++)i>0?e.quad(n[t],r[t],r[t+1],n[t+1]):e.quad(r[t],n[t],n[t+1],r[t+1])}}}function er(e,t,n){let r=(t,r,i,a)=>{let[o,s]=[3.17,n?8:16];if(e.of(`grey`).egg([0,o,(t+r)/2],[i,a,(r-t)/2],s,n?3:6,7),!n)for(let n of[-1,1])for(let a=t+.25;a+.5<r-.1;a+=.72)for(let t=0;t<4;t++){let[r,s]=[o+.05+t*.036,o+.07+t*.036],c=(e,t)=>[n*(i+.003),e,t];e.of(`inside`),n>0?e.quad(c(r,a+.5),c(r,a),c(s,a),c(s,a+.5)):e.quad(c(r,a),c(r,a+.5),c(s,a+.5),c(s,a))}},i=(t,r,i)=>e.of(`steel`).bar([t,3.27,r],[t,3.27,i],.03,.03,n?4:6);t===`head`||t===`tail`?(r(-3.9,-.6,.85,.25),r(-.3,2.2,.8,.22)):t===`middle`?(r(-3.9,-.3,.85,.25),r(.1,3.9,.85,.25)):(r(-3.9,-1.3,.85,.25),r(2.6,3.9,.85,.22),i(.7,-1.4,2.7),i(-.7,-1.4,2.7));for(let e of[-.95,.95])i(e,-4.2,t===`head`||t===`tail`?2.4:4.2)}var tr=5.5;function nr(e,t){let[n,r,i]=[[0,3.42,1.9],[0,4.25,.35],[0,5.41,1.5]],a=t?4:6;e.of(`steel`),e.bar(n,r,.045,.035,a);for(let t of[-1,1])e.bar([t*.09,r[1],r[2]],[t*.32,i[1],i[2]],.02,.016,a),e.bar([t*.45,3.2199999999999998,2.35],[t*.45,3.42,.9],.03,.03,a);e.bar([-.45,3.36,1.9],[.45,3.36,1.9],.03,.03,a);for(let t of[-.17,.17]){let[n,r]=[5.455,i[2]+t];e.bar([-.55,n,r],[.55,n,r],.022,.022,a);for(let t of[-1,1])e.bar([t*.55,n,r],[t*.85,n-.2,r],.018,.014,a)}t||G(e,[.045,r[1],r[2]],[0,.07],[.02,0],8)}var rr=[...Object.keys(H),...Object.keys(Z),`bus`,`bike`,`cargo`,`bike left`,`kick`,`scooter`,`head`,`middle`,`power`,`tail`];function ir(e,t){if(e in H||e in Z)return Fn(e,t);if(e===`bus`)return On(t);let n=Math.min(t,2);return e===`bike`||e===`cargo`?De(e,n):e===`bike left`?De(`bike`,n,!1):e===`kick`||e===`scooter`?Ln(e,n):qn(e,n)}var ar={compact:5,estate:5,suv:5,saloon:5,van:5,hatch:5,touring:5,cross:5,limousine:5,crew:5,bus:4,bike:3,cargo:3,"bike left":3,kick:3,scooter:3,head:3,middle:3,power:3,tail:3},or=new Set([`bike`,`cargo`,`bike left`,`kick`]),sr=(e=0)=>ie(cr(e));function*cr(e=0,t=rr){let n=new Map;for(let r of t){let t=r in H||r in Z?e:0,i=[];for(let e=t;e<ar[r];e++){let t=yield*ae(ir(r,e));i.push(yield*ae(t.build(or.has(r)?70:38)))}n.set(r,[...Array.from({length:t},()=>i[0]),...i])}return n}var lr=[22,70,210,480],ur={head:.45,middle:.45,power:.45,tail:.45,bus:.5},dr=.33,fr=45,pr=120,mr=[0,0,0,0],hr=class e{mesh;cards;paint;shapes=new Map;degree;model=[];matrix=new p;movers=new ee;near=1;ahead=[0,0,0];eye=[0,0,0];ring;constructor(e,t,n=900,i){this.ring=new Ue(t);let a=i??sr(_.finest),o=e+n,[s,c]=[0,0];for(let e of new Set([...a.values()].flat()))s+=e.attributes.position.count,c+=e.index.count;this.cards=new wt(o),this.paint=jt(this.cards),this.movers.drawnBy(this.paint.material,te),this.mesh=new m(o,s,c,this.paint.material),this.mesh.customDepthMaterial=Ot(this.cards,new u({depthPacking:r})),this.mesh.name=`vehicles`,this.mesh.castShadow=this.mesh.receiveShadow=!0,this.mesh.frustumCulled=!1,this.mesh.sortObjects=!1,this.degree=new Int8Array(o).fill(-1),i||ie(this.fill(a))}static*of(t,n,r,i){let a=yield*cr(_.finest,i),o=yield*ae(new e(t,n,r,a));return yield*o.fill(a),o}*fill(e){let n=new Map,r=e=>{let t=n.get(e)??this.mesh.addGeometry(e);return n.set(e,t),e.dispose(),t};for(let[t,n]of e)this.shapes.set(t,n.map(r)),yield;for(let e of this.shapes.values())for(let n of e)this.mesh.getBoundingSphereAt(n,new t);ne(this.mesh)}add(e){let t=this.mesh.addInstance(this.shapes.get(e)[0]);return this.model[t]=e,this.mesh.setVisibleAt(t,!1),t}turn(e,t){this.hide(e),this.model[e]=t,this.beside(e,mr)}close(e,t){let[n,r]=[e.x-this.eye[0],e.z-this.eye[2]];return n*n+r*r<t*t}look(e){let{camera:t,quality:n}=e;this.ring.follow(e);let r=t.matrixWorld.elements;this.ahead[0]=-r[8],this.ahead[1]=-r[9],this.ahead[2]=-r[10],this.eye[0]=r[12],this.eye[1]=r[13],this.eye[2]=r[14];let i=Math.tan(t.fov*Math.PI/360)/Math.tan(42*Math.PI/360);this.near=i*(n===`high`?1:n===`medium`?1.3:1.8)}hide(e){this.degree[e]!==-1&&(this.degree[e]=-1,this.mesh.setVisibleAt(e,!1))}show(e,t,n,r){let[i,a,o]=[t-this.eye[0],n-this.eye[1],r-this.eye[2]],s=Math.sqrt(i*i+a*a+o*o);if(i*this.ahead[0]+a*this.ahead[1]+o*this.ahead[2]<-8&&s>fr||s>pr&&this.ring.out(t,r))return this.hide(e),!1;let c=this.model[e],l=s*this.near*(ur[c]??1),u=ar[c]-1,d=0;for(;d<u&&l>lr[d];)d++;return this.degree[e]===d||(this.degree[e]===-1&&this.mesh.setVisibleAt(e,!0),this.degree[e]=d,this.mesh.setGeometryIdAt(e,this.shapes.get(c)[d])),!0}place(e,t,n=0,r=0){let i=this.matrix.elements,[a,o,s]=[t.fx,t.fy+r,t.fz],c=1/Math.sqrt(a*a+o*o+s*s);a*=c,o*=c,s*=c;let l=1/Math.sqrt(a*a+s*s),[u,d]=[s*l,-a*l],[f,p,m]=[o*d,s*u-a*d,-o*u],[h,g]=[Math.cos(n),Math.sin(n)];i[0]=u*h-f*g,i[1]=-p*g,i[2]=d*h-m*g,i[4]=f*h+u*g,i[5]=p*h,i[6]=m*h+d*g,i[8]=a,i[9]=o,i[10]=s,i[12]=t.x,i[13]=t.y,i[14]=t.z,this.mesh.setMatrixAt(e,this.matrix);let _=Math.hypot(t.x-this.eye[0],t.y-this.eye[1],t.z-this.eye[2]);this.movers.tell(e,_*(ur[this.model[e]]??1)*dr,i)}dress(e,t,n,r,i=e){let{data:a}=this.cards,o=this.cards.at(e);a.set(t,o),a[o+8]=n,a[o+9]=r,a[o+7]=i*.618034%1}seats(e,t,n){let r=this.cards.at(e);this.cards.data[r+10]=t,this.cards.data[r+11]=n}beside(e,t){let n=this.cards.at(e)+12;for(let e=0;e<4;e++)this.cards.data[n+e]=t[e]}drive(e,t,n,r,i=0){let{data:a}=this.cards,o=this.cards.at(e);a[o+3]=t,a[o+4]=n,a[o+5]=r,a[o+6]=i}send(){this.cards.texture.needsUpdate=!0}dispose(){this.mesh.dispose(),this.cards.texture.dispose(),this.paint.material.dispose(),this.paint.paper.value?.dispose()}},gr=.34,_r=[0xd2d3d1,0xd2d3d1,0xd8a800,2308444,8357515,0xcdd0d0,5462109],vr={compact:[4.28,1.79,.67,.87,.7],estate:[4.76,1.85,.63,.85,.73],suv:[4.72,1.89,.83,.98,.74],saloon:[4.69,1.85,.61,.89,.72],van:[5.93,2.02,.88,.95,.82],bus:[12.18,2.55,.73,1.1,1],bike:[1.8,.4,.88,.62,.01],cargo:[2.55,.5,.88,.62,.01],tram:[ce.section,2.3,.7,.7,.62]},yr=60,br=[1,1,1],xr=new d,Sr=e=>(xr.set(e),[xr.r,xr.g,xr.b]);function Cr(e,t){let n=e===`estate`&&v(t,51)<gr;return n?{hex:yt,taxi:n}:e===`van`?{hex:_r[Math.floor(v(t,52)*_r.length)],taxi:n}:e===`bike`||e===`cargo`?{hex:St(v(t,53)),taxi:n}:{hex:bt(v(t,54)),taxi:n}}var wr=Object.fromEntries(Object.entries(Z).map(([e,{kind:t}])=>[t,e])),Tr=(e,t,n=!1)=>!n&&v(t,58)<.5&&wr[e]||e;function Er(e){if(!(e in H))return[0,0];let t=H[e];return[Math.max(...t.top.map(([,e])=>e))-(e===`van`?1:.36),t.length/2-t.screen[1]-.42]}var[Dr,Or]=[0,1].map(()=>({x:0,y:0,z:0,dx:0,dz:0}));function kr(e,t,n){e.at(t,n-4,Dr),e.at(t,Math.min(n+26,e.length[t]),Or);let r=Dr.dx*Or.dz-Dr.dz*Or.dx;return r>.6?M.right:r<-.6?M.left:0}var Ar=(e,t)=>D.tram+(t===0?-2.7:t===1&&e>2?-2.65:2.65),jr=class{world;fleet;cars=[];taxi=new Uint8Array(980);sections=[];pose=fe();shown=[];sides=[0,0,0,0];constructor(e,t){this.world=e,this.fleet=t;let n=e.plan.tramSigns.length;e.kinds.forEach((e,r)=>{let{hex:i,taxi:a}=Cr(e,r),o=t.add(Tr(e,r,a));this.cars.push(o),this.taxi[r]=+!!a,t.dress(o,Sr(i),n,Math.floor(v(r,55)*28)),t.seats(o,...Er(e))});for(let n=0;n<56;n++){let r=e.trams.sections[n]>3?[`head`,`power`,`middle`,`tail`]:[`head`,`power`,`tail`];this.sections.push(r.map(e=>t.add(e)))}}update(e,t){let{world:n,fleet:r}=this,{now:i}=n;for(let a=0;a<980;a++){let o=this.cars[a];if(i.path[a]===-1){r.hide(o);continue}let s=n.kinds[a],c=de(n,a,s,this.pose);if(!r.show(o,c.x,c.y,c.z))continue;let[l,u]=[i.v[a]+i.a[a]*n.into,i.a[a]],d=i.run[a]+ue(n,a)-i.s[a],f=a>=820,p=l*l*c.steer/y[s].base,m=f?Math.atan(p/9.8):-p*.006,h=f&&l>.5?.02*Math.sin(d*1.25):0;s===`bus`&&(this.sign(a,o),r.seats(o,-($e.get(et(!0,a,0))??0),Ke.bus===a?D.bus:0)),r.place(o,c,m+h,f?0:Math.max(Math.min(u,2),-4)*.004),f||this.mirror(o,c);let g=this.taxi[a]?M.taxi:0;t?g|=M.low|this.close(a):!f&&s!==`van`&&v(a,57)<.7&&(g|=M.day),f||(g|=this.signs(a,l,u)|(s===`bus`?M.cabin:0)),r.drive(o,g,d/y[s].wheel%(Math.PI*2),c.steer,d*1.25%(Math.PI*2)),e.put(c,vr[s],g)}for(let n=0;n<56;n++)this.tram(n,e,t)}sign(e,t){let{world:n,fleet:r}=this,i=n.buses.lineOf(e);if(!i||this.shown[e]===i)return;this.shown[e]=i;let a=n.plan.tramSigns.length+rt(i.line,i.sign),o=Math.floor(v(e,55)*28);r.dress(t,Sr(Cr(`bus`,e).hex),a,o)}mirror(e,t){Ge.walls&&this.fleet.close(t,yr)&&this.fleet.beside(e,Qe(Ge.walls,t,this.sides))}close(e){let{now:t}=this.world,n=t.ahead[e];return n===-1?0:t.s[n]-y[this.world.kinds[n]].length-t.s[e]<13?M.short:0}signs(e,t,n){let{now:r,plan:i}=this.world,a=n<-.9||t<.15?M.brake:0,o=r.path[e];if(r.halt[e]>0)return a|M.right;if(o>=i.rails)return a|kr(i.paths,o,r.s[e]);let s=o<i.lanes?r.next[e]:o;if(s===-1||o<i.lanes&&i.paths.length[o]-r.s[e]>45)return a;let{bend:c}=i.net.links[s-i.lanes];return c>.6?a|=M.right:c<-.6&&(a|=M.left),a}tram(e,t,n){let{world:r,fleet:i}=this,{now:a}=r,o=this.sections[e],s=a.tramS[e]+a.tramV[e]*r.into,c=a.tramA[e]<-.4||a.tramV[e]<.15,l=a.tramRun[e],u=l<0?0:r.plan.service.sign(l,a.tramS[e]);for(let l=0;l<o.length;l++){let d=o[l];if(a.tramRoute[e]===-1){i.hide(d);continue}let f=le(r,e,l,ce.section,this.pose);if(!i.show(d,f.x,f.y,f.z))continue;i.place(d,f),this.mirror(d,f);let p=M.cabin;(n||l===0||l===o.length-1)&&(p|=M.low),c&&(p|=M.brake),i.dress(d,br,u,0);let m=Ke.tram===e&&Ke.bodies&1<<l?Ar(o.length,l):0;i.seats(d,-($e.get(et(!1,e,l))??0),m),i.drive(d,p,s/.33%(Math.PI*2),0);let h=l===0?M.low:l===o.length-1?p&M.brake:0;t.put(f,vr.tram,n?h:0)}}};export{Ne as A,nt as C,et as D,$e as E,De as F,C as I,S as L,ze as M,Le as N,Qe as O,Re as P,E as R,j as S,Ke as T,M as _,Cr as a,St as b,tr as c,Mn as d,On as f,wt as g,Kt as h,Tr as i,Me as j,Ge as k,qn as l,$t as m,vr as n,Er as o,H as p,Sr as r,hr as s,jr as t,Fn as u,Ot as v,it as w,bt as x,jt as y};