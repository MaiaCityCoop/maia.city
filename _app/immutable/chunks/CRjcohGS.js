import{$n as e,Qn as t,bt as n,er as r,h as i}from"./BEgaXznR.js";import{t as a}from"./DF6cQgUo.js";import{a as o,c as s,o as c,t as l}from"./Dc2xN6ps.js";import{C as u,D as d,H as f,N as p,V as m,_ as h,b as g,f as _,h as v,l as y,m as b,o as x,r as ee,w as te,x as S,y as C}from"./D03F8Z_W.js";import{n as ne}from"./Ck_E6Jty.js";import{g as re,h as ie,r as w}from"./Dr5EluT5.js";import{r as ae}from"./D_lzQuKz.js";import"./Cp-fpqdA.js";import{t as oe}from"./CLkZZdMV.js";import{r as se}from"./B-BLEP_z.js";import{n as ce}from"./CUx_NUg_.js";import{o as le}from"./CiY4sv7S.js";var T=[[640,705,1040],[540,738,1100],[500,758,1160],[440,788,1205],[400,812,1262],[340,850,1400],[300,878,1420],[240,925,1440],[200,948,1520],[140,972,1550],[100,998,1570],[40,1030,1585],[0,1062,1588],[-60,1138,1605],[-100,1184,1622],[-160,1238,1655],[-200,1283,1672],[-260,1324,1692],[-300,1345,1700],[-360,1370,1704],[-460,1403,1706],[-560,1437,1706],[-660,1450,1706],[-760,1468,1706],[-860,1480,1712],[-940,1495,1745],[-1e3,1505,1800],[-1080,1508,1872],[-1135,1512,1898],[-1200,1560,1905],[-1300,1632,1900],[-1340,1655,1830],[-1400,1690,1850],[-1500,1745,1912],[-1600,1800,1980],[-1700,1845,2031],[-1800,1888,2094],[-1900,1935,2156],[-2e3,1985,2245],[-2080,2025,2320],[-2200,2085,2375],[-2300,2128,2406],[-2400,2172,2455],[-2500,2255,2512],[-2560,2290,2556]],ue=[[620,925,1045,1064],[500,958,1085,1112],[430,1e3,1116,1146],[370,1036,1134,1166],[290,1118,1174,1210],[230,1168,1215,1252],[150,1217,1268,1310],[100,1248,1300,1334],[40,1281,1345,1385],[0,1296,1400,1440],[-50,1311,1445,1490],[-130,1350,1512,1556],[-190,1388,1562,1606],[-260,1425,1586,1628],[-340,1457,1590,1632],[-450,1493,1562,1592],[-560,1524,1582,1622],[-650,1545,1594,1634],[-750,1562,1598,1640],[-850,1578,1612,1656],[-940,1593,1650,1696],[-1e3,1602,1690,1738],[-1100,1638,1768,1818],[-1180,1669,1826,1880],[-1260,1712,1880,1935]],de=[[1551,-194],[1577,-226]],E={at:[1599.7,-438.5],turn:1.883,upper:-8.5,lower:-14},D=(e,t)=>{let[n,r]=[Math.cos(E.turn),Math.sin(E.turn)];return[E.at[0]+n*e-r*t,E.at[1]+r*e+n*t]},fe=[{at:D(0,44),half:[98,27],turn:E.turn,high:E.lower,soft:5},{at:D(0,-1),half:[22,13.4],turn:E.turn,high:E.upper,soft:2.4}],pe=[[1008.5,517],[1034,527.5],[1020.5,548],[1003.5,524.5]];function me(e,t,n){let r=-1/0;return e.forEach(([i,a],o)=>{let[s,c]=e[(o+1)%e.length],[l,u]=[s-i,c-a];r=Math.max(r,((t-i)*u-(n-a)*l)/Math.hypot(l,u))}),r}function he(e,t){let[n,r]=[e-E.at[0],t-E.at[1]],[i,a]=[Math.cos(E.turn),Math.sin(E.turn)],[o,s]=[i*n+a*r,i*r-a*n];return Math.min(Math.max(Math.abs(o)-20,Math.abs(s-5)-17),Math.hypot(o,s-45.6)-10.4)}var ge=(e,t)=>Math.min(me(pe,e,t),he(e,t));function _e(e,t){let n=e.length-1;if(t>=e[0][0])return[...e[0]];if(t<=e[n][0])return[...e[n]];let r=1;for(;e[r][0]>t;)r++;let[i,a]=[e[r-1],e[r]],o=(i[0]-t)/(i[0]-a[0]);return i.map((e,t)=>e+(a[t]-e)*o)}var O=T[0][0],k=T.at(-1)[0];function ve(e,t,n=0){if(t>O-n||t<k)return!1;let[,r,i]=_e(T,t);return e>r+n&&e<i-n}var A=Math.ceil((O-k)/320),ye=e=>[k+e*320,Math.min(k+(e+1)*320,O)],be=2**A-1,xe=[`grass`,`wood`,`gravel`,`trail`,`sand`],Se=[{name:`Praterinsel`,ring:[[948,330],[960,250],[1010,150],[1075,62],[1130,-5],[1200,-70],[1262,-125],[1290,-130],[1262,-20],[1230,40],[1195,105],[1130,190],[1060,290],[1e3,335]]}],j=e=>e.toFixed(1),Ce=(e,t)=>`${t}[${e.length}](${e.map(e=>`${t}(${e.map(j).join(`, `)})`).join(`, `)})`,M=Se[0].ring,we={uWalkThere:{value:0}},Te=`
uniform int uWalkThere;
const vec3 walkHome[${T.length}] = ${Ce(T,`vec3`)};
const vec2 walkIsle[${M.length}] = ${Ce(M,`vec2`)};
bool onIsle(vec2 at) {
	bool hit = false;
	for (int i = 0, j = ${M.length-1}; i < ${M.length}; j = i++) {
		vec2 a = walkIsle[i], b = walkIsle[j];
		if ((a.y > at.y) != (b.y > at.y) && at.x < (b.x - a.x) * (at.y - a.y) / (b.y - a.y) + a.x) hit = !hit;
	}
	return hit;
}
bool atWalk(vec2 at) {
	if (at.x < 700.0 || at.y > ${j(O)} || at.y < ${j(k)}) return false;
	for (int i = 1; i < ${T.length}; i++) {
		vec3 b = walkHome[i];
		if (b.x > at.y) continue;
		vec3 a = walkHome[i - 1];
		vec3 here = mix(a, b, (a.x - at.y) / (a.x - b.x));
		return at.x > here.y && at.x < here.z;
	}
	return false;
}
bool walkBrings(int kind, vec2 at) {
	int stretch = clamp(int((at.y - ${j(k)}) / ${j(320)}), 0, ${A-1});
	if ((uWalkThere >> stretch & 1) == 0) return false;
	if (${xe.map(e=>`kind == ${s(e)}`).join(` || `)}) return atWalk(at);
	return kind == ${s(`pavement`)} && onIsle(at);
}
`,Ee=90,N=1.5,De=(e,t,n)=>Math.min(Math.max(e,t),n),P=(e,t,n=0)=>e>w.minX+n&&e<w.maxX-n&&t>w.minZ+n&&t<w.maxZ-n;function Oe(e){return(t,n)=>{let[r,i]=[De(t,w.minX,w.maxX),De(n,w.minZ,w.maxZ)],a=Math.hypot(t-r,n-i);if(a===0)return re(t,n);let o=e(t,n);if(a>=Ee)return o;let s=1-a/Ee;return o+(re(r,i)-e(r,i))*s*s*(3-2*s)}}var ke={uLakeThere:{value:0}},Ae=`
uniform float uLakeThere;
bool atLake(vec2 at) {
	return at.x > ${(w.minX+N).toFixed(1)} && at.x < ${(w.maxX-N).toFixed(1)}
		&& at.y > ${(w.minZ+N).toFixed(1)} && at.y < ${(w.maxZ-N).toFixed(1)};
}
`,je=()=>ie.filter(({x:e,z:t})=>P(e,t)),Me=e=>f(e,P),Ne=e=>(t,n,r)=>P(t,n)?e(t,n,r):ne(r),F=[...te.rim.slice(0,7),[-100,66.2],[74.6,66.2],[86,72],[91,30],[91,-52],[82,-56],[72.4,-61.5],[64.6,-67.4],[-44,-67.4]];function Pe(e,t){let[n,r]=[1/0,!1];for(let i=0,a=F.length-1;i<F.length;a=i++){let[o,s]=[F[i],F[a]],[c,l]=[s[0]-o[0],s[1]-o[1]],[u,d]=[e-o[0],t-o[1]];o[1]>t!=s[1]>t&&u<c*d/l&&(r=!r);let f=Math.min(Math.max((u*c+d*l)/(c*c+l*l),0),1);n=Math.min(n,Math.hypot(u-c*f,d-l*f))}return r?0:n}var Fe={uStadiumThere:{value:0}},I=e=>e.toFixed(4),[Ie,Le]=[I(Math.cos(d)),I(Math.sin(d))],L=F.length,Re=`
uniform float uStadiumThere;
const vec2 STADIUM_RIM[${L}] = vec2[${L}](${F.map(([e,t])=>`vec2(${I(e)}, ${I(t)})`).join(`, `)});
bool atStadium(vec2 city) {
	vec2 off = city - vec2(${I(u[0])}, ${I(u[1])});
	if (uStadiumThere < 0.5 || dot(off, off) > 19600.0) return false;
	vec2 at = vec2(off.x * ${Ie} + off.y * ${Le}, off.y * ${Ie} - off.x * ${Le});
	bool inner = false;
	for (int i = 0, j = ${L-1}; i < ${L}; j = i++) {
		vec2 a = STADIUM_RIM[i];
		vec2 b = STADIUM_RIM[j];
		if ((a.y > at.y) != (b.y > at.y) && at.x < (b.x - a.x) * (at.y - a.y) / (b.y - a.y) + a.x)
			inner = !inner;
	}
	return inner;
}
`,ze={tHoleIndex:{value:null},tHoleBed:{value:null},uHoleFrame:{value:new r},uHoleAtlas:{value:new t(1,1)},uHoles:{value:0},...m},R=e=>e.toFixed(1),Be=`
${p}
uniform highp sampler2D tHoleIndex;
uniform sampler2D tHoleBed;
uniform vec4 uHoleFrame;
uniform vec2 uHoleAtlas;
uniform float uHoles;
 
bool inWater(vec2 at) {
	if (atWave(at, 0.3)) return true;
	if (uHoles < 0.5) return false;
	vec2 from = at - uHoleFrame.xy, cell = floor(from / ${R(32)});
	if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= uHoleFrame.z || cell.y >= uHoleFrame.w) return false;
	float slot = texelFetch(tHoleIndex, ivec2(cell), 0).x;
	if (slot < -0.5) return false;
	vec2 tile = vec2(mod(slot, ${R(60)}), floor(slot / ${R(60)})) * ${R(oe)} + 1.0;
	return textureLod(tHoleBed, (tile + from - cell * ${R(32)}) / uHoleAtlas, 0.0).z > 0.0;
}
`,z={field:-7,terrace:2.2},Ve=31,B=e=>{let t=Math.min(Math.max(e,0),1);return t*t*(3-2*t)},He={made:!1};function Ue(e){return He.made=!0,(t,n)=>{let r=e(t,n);if(t<-2330||t>-1560||n<60||n>1260)return r;let[i,a]=S(t,n),o=C(i,a);if(o>=Ve&&i>-120)return r;let s=z.field+(r-z.field)*B(o/Ve);if(i>-120||Math.abs(a)>b.half+30)return s;let c=Math.max(Math.abs(a)-b.half,0)/24,l=Math.max(i-b.east,0)/(Ge-b.east),u=Math.max(b.west-i,0)/14,d=B(1-Math.hypot(c,Math.max(l,u))),f=s+(z.terrace-s)*d,p=1-B(c);return p>0&&i>b.east?f+(We(i)-f)*p:f}}function We(e){let t=Math.min(Math.max((e-_.from)/(_.to-_.from),0),1);return z.terrace+(z.field-z.terrace)*t}var Ge=-146,Ke={uWiesnThere:{value:0}},qe=(e,t,n=0)=>e>x.west+n&&e<x.east-n&&t>x.north+n&&t<x.south-n;function V(e,t,n=0){if(e<-2330||e>-1560||t<60||t>1260)return!1;let[r,i]=S(e,t);return qe(r,i,n)||C(r,i)<-n}var H=e=>e.toFixed(4),Je=`
uniform float uWiesnThere;
vec2 wiesnAt(vec2 city) {
	vec2 d = city - vec2(${H(ee[0])}, ${H(ee[1])});
	return vec2(d.x * ${H(Math.cos(v))} + d.y * ${H(Math.sin(v))}, d.y * ${H(Math.cos(v))} - d.x * ${H(Math.sin(v))});
}
float offWiesn(vec2 at) {
	float v = (at.y - ${H(y.b)}) / ${H(y.long)};
	float u = (at.x - ${H(y.a)} - ${H(y.lean)} * v - ${H(y.bow)} * v * v) / ${H(y.wide)};
	float o = pow(pow(abs(u), ${H(y.round)}) + pow(abs(v), ${H(y.round)}), ${H(1/y.round)});
	return (o - 1.0) * length(at - vec2(${H(y.a)}, ${H(y.b)})) / max(o, 0.05);
}
bool onWiesnHill(vec2 at, float lap) {
	return at.x > ${H(x.west)} + lap && at.x < ${H(x.east)} - lap
		&& at.y > ${H(x.north)} + lap && at.y < ${H(x.south)} - lap;
}
bool atWiesn(vec2 city, float lap) {
	if (uWiesnThere < 0.5 || city.x < -2330.0 || city.x > -1560.0 || city.y < 60.0 || city.y > 1260.0) return false;
	vec2 at = wiesnAt(city);
	return offWiesn(at) < -lap || onWiesnHill(at, lap);
}
`;function Ye(e,t){if(!V(e,t))return!0;let[n,r]=S(e,t);return C(n,r)>1&&Math.abs(r)>44}function Xe(e){let t=f(e,(e,t)=>!Ye(e,t)),{bushAt:n,bushes:r}=t,i=(e,t)=>{let n=new e.constructor(e.length+t.length);return n.set(e),n.set(t,e.length),n},a=h.filter(([,,e])=>e<5),o=a.flatMap(([e,t])=>g(e,t).map(e=>Math.round(e*100))),s=a.flatMap(([,,e,t])=>[se.indexOf(`bush`),e*10,t*10]);return{...t,bushAt:i(n,o),bushes:i(r,s)}}function Ze(e){let[t,n]=[e.map(e=>e[0]),e.map(e=>e[1])];return[(Math.min(...t)+Math.max(...t))/2,(Math.min(...n)+Math.max(...n))/2]}function Qe(e){return new Set(e.filter(({ring:e})=>V(...Ze(e),1)).map(e=>e.i))}var U=1024,W=U*U,G=1023;function K(e){let t=e>>>0;return()=>{t=t+0x6d2b79f5>>>0;let e=Math.imul(t^t>>>15,1|t);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var q=[],$e=0;function J(e=0){return q[$e]??=new Float32Array(W),q[$e++].fill(e)}var Y=(e,t)=>({light:J(e),high:J(),steep:t});function X(e,t,n){let r=J(),[i,a,o]=[e,1,0],s=K(n);for(let e=0;e<t;e++,i*=2,a*=.5){let e=Float32Array.from({length:i*i},s);o+=a;let t=i/U;for(let n=0;n<U;n++){let o=n*t,s=Math.floor(o),c=(o-s)**2*(3-2*(o-s)),[l,u]=[s*i,(s+1)%i*i];for(let o=0;o<U;o++){let s=o*t,d=Math.floor(s),f=(s-d)*(s-d)*(3-2*(s-d)),p=d+1===i?0:d+1,m=e[l+d]*(1-f)+e[l+p]*f,h=e[u+d]*(1-f)+e[u+p]*f;r[n*U+o]+=(m*(1-c)+h*c)*a}}}for(let e=0;e<W;e++)r[e]/=o;return r}function et(e,t,n,r,i,a){let o=Math.ceil(r);for(let s=-o;s<=o;s++)for(let c=-o;c<=o;c++){let o=(c*c+s*s)/(r*r);if(o>=1)continue;let l=(n+s&G)<<10|t+c&G,u=a*Math.sqrt(1-o);u<=e.high[l]||(e.high[l]=u,e.light[l]=i*(.82+.18*(1-o)))}}function tt(e,t,n,r,i,a,o){let[s,c]=[Math.cos(r),Math.sin(r)];for(let r=0;r<i;r++){let l=r/i,u=Math.sin(l*2.2)*i*.12,d=Math.round(t+s*r-c*u),f=Math.round(n+c*r+s*u),p=o*(.35+.65*Math.sin(l*2.4));for(let t of l<.7?[0,1]:[0]){let n=(f+(Math.abs(s)>.7?t:0)&G)<<10|d+(Math.abs(s)>.7?0:t)&G;p<=e.high[n]||(e.high[n]=p,e.light[n]=a*(.62+.5*l)*(t?.86:1))}}}function nt(){let e=Y(.36,2.2),t=K(11);for(let n=0;n<95e3;n++){let n=t(),r=n<.05?.78:n<.14?.3:.42+t()*.2;et(e,t()*U,t()*U,1.1+t()**2*2.6,r,.5+t()*.5)}return e}var rt={tile:3,arc:1.5,row:.1,stone:.098,radius:1.06};function it(){let e=Y(.24,5),{tile:t,arc:n,row:r,stone:i,radius:a}=rt,o=Math.round(t/r),s=t/U,c=Float32Array.from({length:4096},K(5));for(let l=0;l<U;l++)for(let u=0;u<U;u++){let d=u*s,f=Math.floor(d/n),p=d-(f+.5)*n,m=Math.sqrt(a*a-p*p),h=(l*s+m+t)/r,g=(Math.floor(h)%o+o)%o,_=a*Math.asin(p/a)/i+g%2*.5+40,v=Math.floor(_),y=g*53+v*7+f*1301&4093,b=m/a;at(e,l*U+u,_-v,h-Math.floor(h),i,r*b,y,c)}return e}function at(e,t,n,r,i,a,o,s){let c=.004+s[o]*.003,l=Math.abs(n-.5+(s[o+1]-.5)*.06)*i-i/2+c,u=Math.abs(r-.5+(s[o+2]-.5)*.06)*a-a/2+c,d=Math.min(i,a)*.2,f=Math.hypot(Math.max(l+d,0),Math.max(u+d,0))-d,p=Math.max(-(f+Math.min(Math.max(l,u)+d,0)),0);if(f>0&&p<=0)return;let m=Math.min(p/(d*1.4),1),h=(n-.5)*(s[o+1]-.5)*.3+(r-.5)*(s[o+2]-.5)*.3;e.high[t]=.25+.6*Math.sqrt(m)*(.8+s[o]*.2)+h,e.light[t]=(.36+s[o]*.3)*(.7+.3*m)}function ot(){let e=Y(.24,4),t=Float32Array.from({length:4096},K(6)),n=.16,r=2.4/U;for(let i=0;i<U;i++)for(let a=0;a<U;a++){let o=i*r/n,s=Math.floor(o),c=a*r/n+t[s]*.9,l=s*31+Math.floor(c)%15*7+64&4093;at(e,i*U+a,c-Math.floor(c),o-s,n,n,l,t)}return e}function st(){let e=Y(.5,.8),t=K(21),n=X(24,4,22);for(let r=0;r<W;r++){let i=t();e.light[r]=.42+n[r]*.16+(i-.5)*.12,e.high[r]=n[r]*.5+i*.12}for(let n=0;n<6e4;n++){let[n,r,i]=[t()*U,t()*U,t()<.45],a=(r&G)<<10|n&G;for(let n of[0,1,U,1025])e.light[(a+n)%W]=i?.24+t()*.1:.62+t()*.12}return e}function ct(){let e=Y(.4,3),t=K(31),n=X(256,2,32);for(let t=0;t<W;t++)e.light[t]=.36+n[t]*.2;for(let n=0;n<26e3;n++)et(e,t()*U,t()*U,1.6+t()**3*7,.36+t()*.32,.3+t()*.7);return e}function lt(){let e=Y(.2,2.6),t=K(41),n=X(20,3,42);for(let r=0;r<12e4;r++){let[r,i]=[t()*U,t()*U],a=n[(i&G)<<10|r&G],o=(.34+t()*.34)*(.75+a*.5);tt(e,r,i,t()*Math.PI*2,9+t()*20,o,.35+t()*.65*a)}return e}function ut(){let e=Y(.32,2.4),t=K(51),n=X(64,3,52);for(let t=0;t<W;t++)e.light[t]=.25+n[t]*.25;for(let n=0;n<9e3;n++)et(e,t()*U,t()*U,5+t()*9,.3+t()*.45,.2+t()*.4);for(let n=0;n<3e3;n++)tt(e,t()*U,t()*U,t()*6.3,20+t()*50,.42,.8);return e}function dt({light:e,high:t,steep:n},r){let i=.5/(e.reduce((e,t)=>e+t,0)/W);for(let a=0;a<U;a++){let[o,s]=[(a-1&G)<<10,(a+1&G)<<10];for(let c=0;c<U;c++){let l=a<<10|c,u=t[a<<10|c-1&G]-t[a<<10|c+1&G],d=t[o|c]-t[s|c],f=1/Math.sqrt(1+(u*u+d*d)*n*n);r[l*4]=127.5+127.5*u*n*f,r[l*4+1]=127.5+127.5*d*n*f,r[l*4+2]=Math.min(Math.max(e[l]*i,0),1)*255,r[l*4+3]=Math.min(Math.max(t[l],0),1)*255}}}function ft(e){let t=X(14,5,61),n=X(5,5,62),r=X(9,3,63),i=K(64),a=J();for(let e=0;e<34;e++){let[e,t,n]=[i()*U,i()*U,i()*6.3],r=i()<.4;for(let o=0,s=120+i()*380;o<s;o++){n+=(i()-.5)*(r?.12:.55),e+=Math.cos(n),t+=Math.sin(n);let o=(t&G)<<10|e&G;a[o]=1,a[(o+1)%W]=Math.max(a[(o+1)%W],.7)}}for(let i=0;i<W;i++)e[i*4]=a[i]*255,e[i*4+1]=t[i]*255,e[i*4+2]=n[i]*255,e[i*4+3]=r[i]*255}function*pt(e=U){let t=e*e*4,n=new Uint8Array(t*c.length),r=e<1024?new Uint8Array(W*4):void 0,i={asphalt:nt,setts:it,granite:st,gravel:ct,grass:lt,litter:ut,blocks:ot};for(let[a,o]of c.entries()){let s=r??n.subarray(a*t,(a+1)*t);$e=0,o===`wear`?ft(s):dt(i[o](),s),r&&n.set(le(r,U,U,Math.log2(U/e)),a*t),a<c.length-1&&(yield)}return q=[],n}var mt=(e=U)=>ce(pt(e)),Z={courses:[.42,.4,.4],long:.58,band:4,channel:3.5,pavement:[.4,.6]},ht={square:`vec3(${Z.courses.join(`, `)}), ${Z.long}`,pavement:`vec3(${Z.pavement[0]}), ${Z.pavement[1]}`},Q=(...e)=>`(${e.map(e=>`kind == ${s(e)}`).join(` || `)})`,gt=(l.size*l.step).toFixed(1),_t=`
varying vec4 vPaved;
varying vec4 vTone;
varying vec3 vPicture;
uniform highp sampler2DArray uPaving;
uniform sampler2D uField;

#define IS_TAR ${Q(`road`,`trambed`,`paint`,`redlane`,`cycle`,`symbol`,`yard`,`trail`)}
#define IS_PAINT ${Q(`paint`,`symbol`)}
#define IS_DRIVEN ${Q(`road`,`lane`,`trambed`,`paint`,`redlane`,`gutter`,`steel`,`groove`)}
#define IS_SLAB ${Q(`slabs`)}
#define IS_PLATE ${Q(`pavement`,`walk`,`plates`,`platform`,`trackpad`)}
#define IS_STONE ${Q(`kerb`,`rim`)}
#define IS_RIBBED ${Q(`tactile`)}
#define IS_SETT ${Q(`setts`,`lane`,`gutter`,`bank`)}
#define IS_STEEL ${Q(`steel`,`steelflush`)}
#define IS_GROOVE ${Q(`groove`,`grooveflush`)}
#define IS_GREEN ${Q(`grass`,`tramgrass`)}
#define IS_LOOSE ${Q(`gravel`,`sand`,`wood`,`rail`)}
#define IS_WATER ${Q(`river`,`pond`,`basin`,`pool`,`foam`)}
#define IS_RIVER ${Q(`river`,`foam`)}
#define IS_FOAM ${Q(`foam`)}
#define IS_BASIN ${Q(`basin`,`pool`)}
#define WEAR ${c.indexOf(`wear`)}.0

float grain(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float swell(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x),
		mix(grain(i + vec2(0, 1)), grain(i + vec2(1, 1)), f.x), f.y);
}
 
vec3 wave(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
	float a = grain(i), b = grain(i + vec2(1, 0)), c = grain(i + vec2(0, 1)), d = grain(i + vec2(1, 1));
	return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y,
		du * (vec2(b, c) - a + (a - b - c + d) * u.yx));
}
 
float joint(float off, float wide, float px) {
	return clamp((wide * 0.5 - abs(off)) / max(px, 1e-4) + 0.5, 0.0, 1.0) * min(1.0, wide / max(px, 1e-4));
}
struct Slab { float joint; float own; float row; vec2 lean; };
 
Slab slabs(vec2 uv, vec2 px, vec3 courses, float size, float gap) {
	float all = courses.x + courses.y + courses.z;
	float turns = floor(uv.y / all);
	float v = uv.y - turns * all;
	float row = turns * 3.0, tall = courses.x;
	if (v > courses.x + courses.y) { v -= courses.x + courses.y; row += 2.0; tall = courses.z; }
	else if (v > courses.x) { v -= courses.x; row += 1.0; tall = courses.y; }
	float u = uv.x / size + grain(vec2(row, 7.0)) * 5.0;
	float col = floor(u);
	
	float at = 0.18 * (grain(vec2(col, row)) - 0.5);
	float next = 1.0 + 0.18 * (grain(vec2(col + 1.0, row)) - 0.5);
	u -= col;
	if (u < at) { next = at; col -= 1.0; at = -1.0; } else if (u > next) { at = next; col += 1.0; next = 2.0; }
	float du = min(u - at, next - u) * size;
	float dv = min(v, tall - v);
	Slab s;
	s.own = grain(vec2(col * 1.7, row * 3.1));
	s.row = row;
	float calm = smoothstep(0.7, 0.2, max(px.x / size, px.y / tall));
	s.joint = mix(gap / size + gap / tall, max(joint(du, gap, px.x), joint(dv, gap, px.y)), calm);
	s.own = mix(0.5, s.own, calm);
	s.lean = (vec2(s.own, fract(s.own * 17.3)) - 0.5) * calm;
	return s;
}
 
vec2 rings(vec2 at) {
	vec2 slope = vec2(0);
	for (int i = 0; i < 2; i++) {
		vec2 p = at * (i == 0 ? 3.1 : 4.7) + float(i) * 11.3;
		vec2 id = floor(p);
		float beat = uTime * (1.3 + 0.7 * grain(id + 3.0)) + grain(id) * 7.0;
		float age = fract(beat);
		vec2 drop = 0.25 + 0.5 * vec2(grain(id + floor(beat)), grain(id.yx + floor(beat) + 5.0));
		vec2 to = fract(p) - drop;
		float d = length(to), front = d - age * 0.5;
		slope += to / max(d, 0.01) * sin(front * 48.0) * exp(-abs(front) * 20.0) * (1.0 - age);
	}
	return slope;
}
 
vec4 picture(vec2 uv, float layer, bool mixed) {
	vec2 dx = dFdx(uv), dy = dFdy(uv);
	vec4 a = texture(uPaving, vec3(uv, layer));
	if (!mixed) return a;
	mat2 turn = mat2(0.62, 0.785, -0.785, 0.62) * 0.83;
	vec4 b = textureGrad(uPaving, vec3(turn * uv + 0.37, layer), turn * dx, turn * dy);
	b.rg = (mat2(0.62, -0.785, 0.785, 0.62) * (b.rg - 0.5)) + 0.5;
	return mix(a, b, smoothstep(0.35, 0.65, swell(uv * 1.9)));
}
vec4 wearAt(vec2 at) { return texture(uPaving, vec3(at / ${28 .toFixed(1)}, WEAR)); }
vec4 fieldAt(vec2 at) {
	return texture2D(uField, (at - vec2(${a.minX.toFixed(1)}, ${a.minZ.toFixed(1)})) / ${gt});
}
 
float laneAt(float told, float px) {
	float lane = (told * 255.0 - 128.0) / 30.0;
	
	
	float hurry = length(vec2(dFdx(lane), dFdy(lane))) / max(px, 0.001);
	return mix(abs(fract(lane + 0.5) - 0.5), 0.5, smoothstep(0.42, 0.62, hurry));
}
`,$=Z.channel.toFixed(2),vt=`
struct Ground { vec3 colour; float rough; float metal; vec2 slope; float wet; float pool; float snow; };

 
void tar(inout Ground g, int kind, vec2 at, vec2 uv, vec4 worn, float lane, float px, float high) {
	bool road = IS_DRIVEN;
	float rut = road ? exp(-pow((lane - 0.25) / 0.085, 2.0)) : 0.0;
	float oil = road ? exp(-pow(lane / 0.05, 2.0)) : 0.0;
	vec2 cell = vec2(9.0, 3.1);
	vec2 id = floor(uv / cell + 0.13 * vec2(0.0, 1.0));
	float odd = grain(id + 0.5);
	if (odd < 0.13 && !IS_PAINT) {
		vec2 in_ = fract(uv / cell + 0.13 * vec2(0.0, 1.0)) * cell;
		vec2 size = cell * vec2(0.25 + 0.6 * grain(id + 1.5), 0.35 + 0.5 * grain(id + 2.5));
		vec2 d = min(in_ - 0.15, size - in_);
		float edge = min(d.x, d.y);
		float patch_ = clamp(edge / max(px, 0.01) + 0.5, 0.0, 1.0);
		g.colour *= mix(1.0, odd < 0.08 ? 0.8 : 1.13, patch_);
		g.colour *= 1.0 - 0.5 * joint(edge, 0.04, px);
	}
	g.colour *= 0.86 + 0.28 * worn.b;
	g.colour *= 1.0 - 0.16 * smoothstep(0.5, 0.75, worn.g);
	g.colour *= 1.0 - 0.10 * rut * (0.6 + 0.8 * worn.b) - 0.13 * oil * worn.g * 1.6;
	g.rough -= 0.16 * rut;
	g.slope *= 1.0 - 0.45 * rut;
	
	
	float seam = worn.r * (road ? 1.0 : 0.6) * smoothstep(0.54, 0.66, swell(at * 0.031 + 4.0));
	g.colour = mix(g.colour, vec3(0.018), seam * 0.8);
	g.rough = mix(g.rough, 0.5, seam);
}

 
void manhole(inout Ground g, vec2 at, float px) {
	vec2 id = floor(at / 11.0);
	if (grain(id + 0.7) > 0.4 || px > 0.35) return;
	vec2 middle = (id + 0.2 + 0.6 * vec2(grain(id + 1.7), grain(id + 2.7))) * 11.0;
	float kerb = textureLod(uField, (middle - vec2(CITY_X, CITY_Z)) / CITY_SPAN, 0.0).b;
	vec2 to = at - middle;
	float d = length(to);
	if (d > 0.5 || kerb < 0.2) return;
	float lid = clamp((0.31 - d) / px + 0.5, 0.0, 1.0);
	float ring = clamp((0.41 - d) / px + 0.5, 0.0, 1.0);
	vec2 stud = abs(fract(to * 14.0) - 0.5);
	float iron = 0.075 + 0.035 * smoothstep(0.34, 0.26, max(stud.x, stud.y)) * smoothstep(0.03, 0.01, px);
	g.colour = mix(g.colour, vec3(0.19, 0.185, 0.175), ring);
	g.colour = mix(g.colour, vec3(iron, iron * 0.95, iron * 0.88), lid);
	g.rough = mix(g.rough, 0.5, lid);
	g.metal = lid * 0.6;
	g.colour *= 1.0 - 0.6 * joint(d - 0.31, 0.014, px);
	g.slope *= 1.0 - ring;
}

 
float wallAt(vec2 at, vec2 way, float off, float ahead) {
	return fieldAt(at + vec2(-way.y, way.x) * off + way * ahead).a * ${4 .toFixed(1)};
}
 
float channel(vec2 at, vec2 way, float across, float px) {
	if (px > 0.25) return 0.0;
	float strip = 0.55, middle = (floor(across / strip) + 0.5) * strip - across;
	float here = wallAt(at, way, middle, 0.0);
	if (here < ${$} - strip * 1.6 || here > ${$} + strip * 1.6) return 0.0;
	float left = wallAt(at, way, middle - strip, 0.0), right = wallAt(at, way, middle + strip, 0.0);
	
	float bend = abs(wallAt(at, way, middle, 1.5) - wallAt(at, way, middle, -1.5));
	bool last = here < ${$} && max(left, right) >= ${$};
	return last && bend < 0.3 ? 1.0 : 0.0;
}
 
void small(inout Ground g, vec2 uv, vec2 wide, float px) {
	Slab s = slabs(uv, wide, vec3(0.1, 0.11, 0.1), 0.11, 0.014);
	g.colour *= 0.62 * (1.0 + 0.45 * (s.own - 0.5)) * (1.0 - 0.6 * s.joint);
	g.rough = mix(0.72, 0.95, s.joint);
	g.slope += s.lean * 0.05;
}

void stones(inout Ground g, int kind, vec2 at, vec2 uv, vec2 way, vec2 wide, vec4 worn, float px) {
	Slab s;
	if (IS_SLAB && channel(at, way, uv.y, px) > 0.5) {
		small(g, uv, wide, px);
		return;
	}
	if (IS_SLAB) s = slabs(uv.yx, wide.yx, ${ht.square}, 0.012);
	else if (IS_STONE) s = slabs(uv, wide, vec3(40.0), 1.05, 0.008);
	else s = slabs(uv, wide, ${ht.pavement}, 0.008);
	float strong = mix(IS_SLAB ? 0.3 : 0.16, 0.1, smoothstep(0.01, 0.1, px));
	g.colour *= 1.0 + strong * (s.own - 0.5);
	
	if (IS_SLAB) g.colour *= mix(1.0 - 0.38 * step(mod(s.row, ${(Z.band*3).toFixed(1)}), 0.5), 0.97, smoothstep(0.25, 0.8, px));
	
	g.colour *= mix(vec3(1.0), vec3(1.05, 1.0, 0.93), step(0.72, fract(s.own * 7.7)) * 0.5);
	g.colour *= 1.0 - (IS_SLAB ? 0.74 : 0.62) * s.joint;
	g.rough = mix(g.rough + 0.1 * (fract(s.own * 3.3) - 0.5), 0.95, s.joint);
	g.slope += s.lean * 0.018;
	
	if (px < 0.03 && !IS_STONE) {
		vec2 id = floor(uv * 4.0);
		vec2 to = fract(uv * 4.0) - 0.2 - 0.6 * vec2(grain(id + 9.1), grain(id + 4.2));
		float spot = smoothstep(0.075, 0.05, length(to)) * step(0.92, grain(id + 2.2));
		g.colour *= 1.0 - 0.2 * spot;
	}
	g.colour *= 0.88 + 0.24 * worn.b;
	g.colour *= 1.0 - 0.14 * smoothstep(0.52, 0.8, worn.g);
	if (IS_RIBBED) {
		float rib = sin(uv.x * 6.2832 / 0.05);
		float calm = smoothstep(0.03, 0.008, wide.x);
		g.colour *= 1.0 + 0.14 * rib * calm;
		g.slope.x += cos(uv.x * 6.2832 / 0.05) * 0.5 * calm;
	}
}

 
void lawn(inout Ground g, vec2 at, vec4 worn, float px, float high) {
	float broad = swell(at * 0.045) * 0.6 + swell(at * 0.21) * 0.4;
	g.colour *= mix(vec3(0.82, 0.9, 0.75), vec3(1.22, 1.1, 1.05), broad);
	g.colour = mix(g.colour, g.colour * vec3(1.35, 1.08, 0.72), smoothstep(0.58, 0.8, worn.g) * 0.6);
	g.colour *= mix(1.0, 0.6 + 0.8 * high, smoothstep(0.05, 0.008, px));
}

 
void rain(inout Ground g, int kind, vec2 at, vec4 worn, float lane, float kerb, float high) {
	float thirst = IS_TAR ? 0.5 : IS_SLAB || IS_PLATE || IS_SETT || IS_STONE ? 0.48 : 0.35;
	if (IS_STEEL) thirst = 0.0;
	
	float low = 0.93 - cityNoise(at * 0.35) * 0.65 - cityNoise(at * 1.9) * 0.35;
	if (IS_DRIVEN) low -= 0.07 * exp(-pow((lane - 0.25) / 0.09, 2.0)) + 0.1 * smoothstep(0.2, 0.0, kerb);
	low += (high - 0.5) * (IS_SETT || IS_LOOSE ? 0.14 : 0.05);
	float pool = smoothstep(0.5, 0.36, low) * smoothstep(0.35, 0.95, g.wet);
	if (IS_GREEN || IS_PAINT && worn.g < 0.5) pool *= 0.2;
	g.colour *= 1.0 - thirst * g.wet;
	g.colour = mix(g.colour, g.colour * 0.72, pool);
	g.rough = mix(g.rough, g.rough * 0.42 + 0.05, g.wet * (IS_GREEN || IS_LOOSE ? 0.3 : 1.0));
	g.rough = mix(g.rough, 0.035, pool);
	g.slope *= 1.0 - 0.96 * pool;
	g.pool = pool;
}

 
void snow(inout Ground g, int kind, vec2 at, float lane, float kerb, float wall, float high, float px) {
	if (uSnow <= 0.0 || IS_STEEL) return;
	
	float fall = snowLies(at, px, uSnow);
	float steps = swell(at * 2.3) * 0.55 + swell(at * 7.0) * 0.45;
	vec3 white = vec3(0.84, 0.87, 0.92);
	vec3 slush = vec3(0.36, 0.35, 0.34);
	float cover = fall;
	vec3 tone = white;
	if (IS_DRIVEN) {
		float rut = exp(-pow((lane - 0.25) / 0.12, 2.0));
		float heap = smoothstep(0.24, 0.05, kerb);
		cover *= clamp(0.62 + 0.5 * heap - 1.1 * rut + 0.5 * (steps - 0.5), 0.0, 1.0);
		tone = mix(slush, white * 0.86, clamp(heap * 0.8 + 0.25 * steps, 0.0, 1.0));
	} else if (IS_GREEN || IS_LOOSE) {
		cover *= mix(1.0, smoothstep(0.75, 0.35, high), smoothstep(0.9, 0.3, uSnow));
	} else {
		float shelter = max(smoothstep(0.3, 0.05, wall), smoothstep(0.16, 0.03, kerb));
		
		float prints = steps * 0.62 + swell(at * 17.0) * 0.24 + (1.0 - high) * 0.14;
		float trod = (1.0 - shelter) * mix(smoothstep(0.44, 0.56, prints), 0.68, smoothstep(0.03, 0.45, px));
		cover *= 1.0 - 0.62 * trod;
		tone = mix(white, slush * 1.5, trod * 0.75);
	}
	g.colour = mix(g.colour * (1.0 - 0.35 * fall), tone * (0.92 + 0.12 * steps), cover);
	g.rough = mix(mix(g.rough, 0.3, fall * 0.7), 0.92, cover);
	g.slope = mix(g.slope, (vec2(steps, swell(at.yx * 5.0)) - 0.5) * 0.35, cover);
	g.metal *= 1.0 - cover;
	g.snow = cover;
}
`,yt=`
void water(inout Ground g, int kind, vec2 at, vec2 uv, float shore, float px) {
	float t = uTime;
	float calm = smoothstep(0.6, 0.05, px);
	vec2 slope = vec2(0);
	float froth = 0.0;
	if (IS_RIVER) {
		
		
		float speed = IS_FOAM ? 2.6 : 1.2;
		for (int i = 0; i < 2; i++) {
			float beat = t / 3.0 + 0.5 * float(i);
			float age = fract(beat), share_ = 1.0 - abs(2.0 * age - 1.0);
			vec2 p = at - vPaved.yz * speed * 3.0 * (age - 0.5) + floor(beat) * 7.3 + float(i) * 31.7;
			vec3 broad = wave(p * 0.55), fine = wave(p * 2.1 + broad.yz), curl = wave(p * 6.7 + t * 0.4);
			vec2 shiver = wave(p * 17.0 + curl.yz * 0.6).yz;
			slope += share_ * (broad.yz * 0.06 + (fine.yz * 0.08 + curl.yz * 0.06 + shiver * 0.045) * calm);
			froth += share_ * (fine.x * 0.5 + curl.x * 0.3 + swell(p * 13.0) * 0.2);
		}
	} else {
		vec2 breeze = at + uWind * t * 0.12;
		slope += wave(breeze * 1.6 + t * 0.35).yz * 0.05;
		slope += wave(breeze.yx * 3.7 - t * 0.5).zy * 0.045 * calm;
		slope += wave(breeze * 9.0 + t).yz * 0.02 * calm;
		if (IS_BASIN) slope += wave(at * 5.0 - vec2(t * 1.3, t)).yz * 0.05 * calm;
	}
	float bed = swell(at * 0.35) * 0.6 + swell(at * 1.3) * 0.4;
	float shallow = smoothstep(0.75, 0.1, shore) * 0.8 + 0.3 * smoothstep(0.55, 0.8, bed);
	vec3 pale = IS_BASIN ? vec3(0.3, 0.33, 0.31) : vec3(0.2, 0.235, 0.16);
	g.colour = mix(g.colour, pale, clamp(shallow, 0.0, 1.0) * 0.7);
	if (IS_BASIN) {
		
		float net = abs(swell(at * 3.1 + vec2(t * 0.5, 0.0)) - swell(at.yx * 3.7 - vec2(0.0, t * 0.6)));
		g.colour *= 0.9 + 0.5 * smoothstep(0.09, 0.0, net) * calm;
	}
	float white = 0.0;
	if (IS_FOAM) white = 0.08 + 0.8 * smoothstep(0.44, 0.66, froth);
	else if (IS_RIVER) white = smoothstep(0.7, 0.82, froth) * 0.35 * smoothstep(0.35, 0.05, shore);
	g.colour = mix(g.colour, vec3(0.78, 0.83, 0.82), white);
	g.rough = mix(0.1 + 0.08 * (1.0 - calm), 0.8, white);
	g.slope = slope * (1.0 - 0.5 * white);
	g.pool = 1.0 - white;
}
`,bt=`
#define CITY_X ${a.minX.toFixed(1)}
#define CITY_Z ${a.minZ.toFixed(1)}
#define CITY_SPAN ${(l.size*l.step).toFixed(1)}
`,xt=`
	int kind = int(vPaved.x + 0.5);
	bool upright = vPaved.w > 0.5;
	vec2 at = vCity.xz;
	vec2 grainWay = normalize(vPaved.yz);
	vec2 uv = vec2(dot(at, grainWay), dot(at, vec2(-grainWay.y, grainWay.x)));
	if (upright) uv.y = vCity.y;
	vec2 wide = fwidth(uv);
	float px = max(wide.x, wide.y);
	vec4 near = fieldAt(at);
	vec4 worn = wearAt(at);
	float lane = laneAt(near.r, px);
	bool mixed = !(IS_SETT || upright) && px < 0.6;
	vec4 pic = picture(uv / vPicture.y, vPicture.x, mixed);
	Ground g;
	g.colour = vTone.rgb * pic.b * 2.0;
	g.rough = vTone.a;
	g.metal = 0.0;
	g.slope = (pic.rg * 2.0 - 1.0) * vPicture.z;
	g.wet = uWet;
	g.pool = 0.0;
	g.snow = 0.0;
	if (IS_WATER && !upright) {
		water(g, kind, at, uv, near.b, px);
	} else {
		if (IS_TAR) {
			if (IS_PAINT) {
				
				float gone = smoothstep(0.5, 0.9, pic.a * 0.5 + worn.g * 0.55 + 0.25 * swell(at * 3.0)
					- 0.12 + 0.12 * exp(-pow((lane - 0.25) / 0.09, 2.0)));
				g.colour = mix(g.colour, vec3(0.09, 0.09, 0.095) * pic.b * 2.0, gone * 0.75);
			}
			tar(g, kind, at, uv, worn, lane, px, pic.a);
			if (kind == ${o.findIndex(e=>e.name===`road`)} && !upright) manhole(g, at, max(px, 0.002));
		} else if (IS_SLAB || IS_PLATE || IS_STONE || IS_RIBBED) 
			stones(g, kind, at, uv, grainWay, wide, worn, px);
		else if (IS_GREEN) lawn(g, at, worn, px, pic.a);
		else g.colour *= 0.8 + 0.4 * worn.b;
		if (IS_SETT && !upright) g.colour *= mix(vec3(1.0), vec3(0.93, 0.98, 0.86), smoothstep(0.5, 0.2, pic.a) * worn.g);
		if (IS_STEEL) { g.metal = 0.55; g.rough = 0.3 + 0.25 * worn.g; g.colour *= 0.6 + 0.6 * worn.b; }
		if (IS_GROOVE) g.colour *= 0.6;
		
		float corner = smoothstep(0.0, 0.32, near.a);
		g.colour *= mix(0.62, 1.0, corner);
		if (IS_DRIVEN) g.colour *= mix(0.8, 1.0, smoothstep(0.0, 0.2, near.b));
		if (upright) g.colour *= 0.86;
		if (g.wet > 0.0) rain(g, kind, at, worn, lane, near.b, pic.a);
		snow(g, kind, at, lane, near.b, near.a, pic.a, px);
	}
	float raining = smoothstep(0.93, 1.0, uWet);
	if (raining > 0.0 && px < 0.06 && g.pool > 0.05)
		g.slope += rings(at) * raining * 0.35 * smoothstep(0.06, 0.01, px) * g.pool;
	diffuseColor.rgb = g.colour;
`,St=`
	#include <normal_fragment_maps>
	{
		vec3 up = normalize(vUpward);
		vec3 along = upright ? vec3(grainWay.x, 0.0, grainWay.y) : normalize(vec3(grainWay.x, 0.0, grainWay.y) - up * dot(up, vec3(grainWay.x, 0.0, grainWay.y)));
		vec3 beside = upright ? vec3(0.0, 1.0, 0.0) : cross(along, up);
		if (IS_WATER && !upright) { along = vec3(-1.0, 0.0, 0.0); beside = vec3(0.0, 0.0, -1.0); }
		normal = normalize((viewMatrix * vec4(up + along * g.slope.x + beside * g.slope.y, 0.0)).xyz);
	}
`,Ct=`
	#ifndef USE_ENVMAP
	{
		vec3 seen = normalize(cameraPosition - vCity);
		vec3 up = inverseTransformDirection(normal, viewMatrix);
		float graze = pow(1.0 - clamp(dot(seen, up), 0.0, 1.0), 5.0);
		float mirror = (0.02 + 0.98 * graze) * smoothstep(0.5, 0.05, g.rough) * (1.0 - g.metal);
		vec3 sky = vec3(0.4);
		#if NUM_HEMI_LIGHTS > 0
			sky = hemisphereLights[0].skyColor * 0.4;
		#endif
		#ifdef USE_FOG
			sky = mix(fogColor, sky, clamp(reflect(-seen, up).y * 1.6, 0.0, 1.0));
		#endif
		totalEmissiveRadiance += sky * mirror;
	}
	#endif
`,wt=o.length;function Tt(){let t=new i,n=o.map(e=>(t.set(e.colour),new r(t.r,t.g,t.b,e.rough))),a=o.map(t=>new e(t.layer,t.tile,t.bump));return{uTones:{value:n},uPictures:{value:a}}}function Et(e,t){let r=ae(new n({roughness:1}),{soak:0,film:.5,snow:!1,head:`${Be}${Ae}${Je}${Re}${Te}${bt}${_t}${vt}${yt}`,colour:`if (inWater(vCity.xz) || atWiesn(vCity.xz, 0.3) || atStadium(vCity.xz) || (uLakeThere > 0.5 && atLake(vCity.xz))
			|| (vPaved.w < 0.5 && walkBrings(int(vPaved.x + 0.5), vCity.xz))) discard;\n${xt}`,glow:Ct}),i=r.onBeforeCompile,a={...Tt(),uPaving:{value:e},uField:{value:t}};return r.onBeforeCompile=(e,t)=>{i.call(r,e,t),Object.assign(e.uniforms,Ke,Fe,a,ze,ke,we),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
				attribute vec4 paved;
				uniform vec4 uTones[${wt}];
				uniform vec3 uPictures[${wt}];
				varying vec4 vPaved;
				varying vec4 vTone;
				varying vec3 vPicture;`).replace(`#include <project_vertex>`,`#include <project_vertex>
				float way = paved.y * ${(Math.PI*2/256).toFixed(9)};
				vPaved = vec4(paved.x, cos(way), sin(way), paved.z);
				vTone = uTones[int(paved.x + 0.5)];
				vPicture = uPictures[int(paved.x + 0.5)];`),e.fragmentShader=e.fragmentShader.replace(`#include <normal_fragment_maps>`,St).replace(`#include <metalnessmap_fragment>`,`#include <metalnessmap_fragment>
				roughnessFactor = clamp(g.rough, 0.03, 1.0);
				metalnessFactor = g.metal;`)},r}export{T as A,he as B,Me as C,E as D,je as E,be as F,ge as H,ve as I,_e as L,de as M,ue as N,Se as O,A as P,D as R,Ne as S,Oe as T,we as U,me as V,ze as _,U as a,Pe as b,Je as c,qe as d,He as f,Be as g,Ke as h,_t as i,fe as j,pe as k,V as l,Ue as m,yt as n,pt as o,Qe as p,vt as r,mt as s,Et as t,Xe as u,Fe as v,ke as w,P as x,F as y,ye as z};