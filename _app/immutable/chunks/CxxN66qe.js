import{s as e}from"./BeB-wuoI.js";import{A as t,D as n}from"./4o_8oKS6.js";import{a as r,o as i,s as a}from"./DnaDdgS1.js";import{a as o,i as s}from"./DeNm2sX7.js";import{n as c}from"./fT_rBTDA.js";var l=8,u=class{data=[];turn=a(0,0,0,new Float64Array(9));at=[0,0,0];ink=-1;stuff=0;piece(e){this.turn=a(e[10],e[11],e[12],new Float64Array(9)),this.at=[e[7],e[8],e[9]],this.ink=e[2],this.stuff=e[1]}corner(t,n,r=0,i=0,a=0){let{turn:o,at:s,data:c}=this,l=e=>[o[0]*e[0]+o[1]*e[1]+o[2]*e[2],o[3]*e[0]+o[4]*e[1]+o[5]*e[2],o[6]*e[0]+o[7]*e[1]+o[8]*e[2]],u=l(t);c.push(u[0]+s[0],u[1]+s[1],u[2]+s[2],e(l(n))),c.push(this.ink,this.stuff+Math.min(Math.max(a,0),.9),r,i)}flat(...e){let[t,n,r]=e,[i,a]=[[n[0]-t[0],n[1]-t[1],n[2]-t[2]],[r[0]-t[0],r[1]-t[1],r[2]-t[2]]],o=[i[1]*a[2]-i[2]*a[1],i[2]*a[0]-i[0]*a[2],i[0]*a[1]-i[1]*a[0]],s=Math.hypot(...o)||1,c=[o[0]/s,o[1]/s,o[2]/s];for(let t=2;t<e.length;t++)for(let n of[e[0],e[t-1],e[t]])this.corner(n,c)}belt(e,t){for(let n=0;n+1<e.length;n++){let r=[e[n],t[n],t[n+1],e[n+1]];for(let e of[0,1,2,0,2,3])this.corner(...r[e])}}turnedBody(e,t,n=1){let r=e.map(([e,r,i])=>{let a=Math.sqrt(Math.max(1-i*i,0));return Array.from({length:t+1},(o,s)=>{let c=s/t*Math.PI*2,[l,u]=[Math.cos(c),Math.sin(c)];return[[l*e,r,u*e*n],[l*a,i,u*a]]})});for(let e=1;e<r.length;e++)this.belt(r[e-1],r[e])}disc(e,t,n,r,i){for(let a=0;a<r;a++){let o=n=>{let a=n/r*Math.PI*2;return[Math.cos(a)*e,t,Math.sin(a)*e*i]},[s,c]=n>0?[o(a+1),o(a)]:[o(a),o(a+1)];for(let e of[[0,t,0],s,c])this.corner(e,[0,n,0])}}};function d(e,t,n,r,i){let a=Math.min(i,t/2,n/2,r/2)*.999,o=[t/2,n/2,r/2],s=(e,t)=>[0,1,2].map(n=>e[n]*(o[n]-(n===t?0:a))),c=[-1,1];for(let t=0;t<3;t++){let[n,r]=[(t+1)%3,(t+2)%3],a=(e,i,a)=>{let o=[0,0,0];return[o[t],o[n],o[r]]=[e,i,a],o};for(let n of c){let r=[a(n,-1,-1),a(n,1,-1),a(n,1,1),a(n,-1,1)];n<0&&r.reverse(),e.flat(...r.map(e=>s(e,t)))}if(i)for(let t of c)for(let i of c){let[o,c]=[a(-1,t,i),a(1,t,i)],l=[s(o,n),s(c,n),s(c,r),s(o,r)];t*i>0&&l.reverse(),e.flat(...l)}}if(i)for(let t of c)for(let n of c)for(let r of c){let i=[t,n,r],a=[s(i,0),s(i,1),s(i,2)];t*n*r<0&&a.reverse(),e.flat(...a)}}function f(e,t,n,r,a){let o=i(Math.max(t,r)/2),[s,c,l]=[t/2,n/2,r/t],u=Math.min(a,s,c)*.999,d=Math.SQRT1_2;e.turnedBody([[s,-c+u,0],[s,c-u,0]],o,l),u>0&&(e.turnedBody([[s-u,-c,-d],[s,-c+u,-d]],o,l),e.turnedBody([[s,c-u,d],[s-u,c,d]],o,l)),e.disc(s-u,c,1,o,l),e.disc(s-u,-c,-1,o,l)}function p(e,t,n,r){let a=i(Math.max(t,r)/2),o=Math.ceil(a/2),s=(e,i)=>{let[s,c]=[i/o*Math.PI,e/a*Math.PI*2],l=[Math.sin(s)*Math.cos(c),-Math.cos(s),Math.sin(s)*Math.sin(c)];return[[l[0]*t/2,l[1]*n/2,l[2]*r/2],l]};for(let t=0;t<o;t++)for(let n=0;n<a;n++){let[r,i,a,c]=[s(n,t),s(n,t+1),s(n+1,t+1),s(n+1,t)];if(t+1<o)for(let t of[r,i,a])e.corner(...t);if(t>0)for(let t of[r,a,c])e.corner(...t)}}function m(e,t,n,r){let a=i(Math.max(t,r)/2),o=n/2,s=e=>Array.from({length:9},(n,i)=>{let[s,c]=[e/a*Math.PI*2,i/8*Math.PI*2],l=[Math.cos(s)*Math.cos(c),Math.sin(c),Math.sin(s)*Math.cos(c)],[u,d]=[Math.cos(s)*(t/2-o),Math.sin(s)*(r/2-o)];return[[u+l[0]*o,l[1]*o,d+l[2]*o],l]});for(let t=0;t<a;t++)e.belt(s(t+1),s(t))}function h(e,t){let n=Array.from({length:t.length>>1},(e,n)=>[t[n*2],t[n*2+1]]),r=Math.max(...n.map(([e])=>e),0),a=(e,t)=>{let[r,i]=[n[t][0]-n[e][0],n[t][1]-n[e][1]],a=Math.hypot(r,i)||1;return[i/a,-r/a]};for(let t=0;t+1<n.length;t++){let o=a(t,t+1),s=(e,t)=>{if(t<0||t>=n.length)return o[1];let r=t<e?a(t,e):a(e,t);if(o[0]*r[0]+o[1]*r[1]<.75)return o[1];let[i,s]=[o[0]+r[0],o[1]+r[1]];return s/(Math.hypot(i,s)||1)},[c,l]=[n[t],n[t+1]],u=[[c[0],c[1],s(t,t-1)],[l[0],l[1],s(t+1,t+2)]];e.turnedBody(u,i(r))}}function g(e,t,n){let r=Math.floor(n.length/3),i=e=>{let t=Math.min(Math.max(e,0),r-1)*3;return[n[t],n[t+1],n[t+2]]},a=Array.from({length:r},(e,n)=>{let[r,a,o]=[i(n),i(n-1),i(n+1)],s=Math.hypot(o[0]-a[0],o[1]-a[1],o[2]-a[2])||1,[c,l,u]=[(o[0]-a[0])/s,(o[1]-a[1])/s,(o[2]-a[2])/s],d=Math.abs(l)>.9?[0,0,1]:[0,1,0],f=[l*d[2]-u*d[1],u*d[0]-c*d[2],c*d[1]-l*d[0]],p=Math.hypot(...f)||1,m=f.map(e=>e/p),h=[m[1]*u-m[2]*l,m[2]*c-m[0]*u,m[0]*l-m[1]*c];return Array.from({length:9},(e,n)=>{let[i,a]=[Math.cos(n/4*Math.PI),Math.sin(n/4*Math.PI)],o=[0,1,2].map(e=>m[e]*i+h[e]*a);return[[0,1,2].map(e=>r[e]+o[e]*t/2),o]})});for(let t=1;t<a.length;t++)e.belt(a[t],a[t-1])}function _(e,t,n,[r=.05,i=.004]){let a=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let o of[1,-1])for(let s of o>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]){let[c,l]=[a[s][0]*t/2,a[s][1]*n/2];e.corner([c,l,0],[0,0,o],c/r,l/r,Math.max(i/r,.01))}}function v(e,t,n,i){let[a,o,s]=r(i),[c,l]=[t/a,n/o];for(let r=s;r<a*o;r++){let[i,o]=[r%a,Math.floor(r/a)];if((i+o)%2!==s)continue;let[u,d]=[i*c-t/2,o*l-n/2];e.flat([u,0,d+l],[u+c,0,d+l],[u+c,0,d],[u,0,d])}}function y(e){let t=e.length/l,n=new Float32Array(Math.ceil(t/96)*96*l);n.set(e);for(let e=t;e*l<n.length;e++)n.copyWithin(e*l,(t-1)*l,t*l);return n}function b(e){let n=new u;for(let r=2,i=0;i<e[1];i++){let i=e.subarray(r,r+14),a=e.subarray(r+14,r+14+i[13]),[,,,o,s,c,l]=i;n.piece(i);let u=t[i[0]];u===`box`?d(n,s,c,l,o):u===`cylinder`?f(n,s,c,l,o):u===`ball`?p(n,s,c,l):u===`ring`?m(n,s,c,l):u===`lathe`?h(n,a):u===`tube`?g(n,s,a):u===`net`?_(n,s,c,[...a]):v(n,s,l,a),r+=14+a.length}return y(n.data)}var x={paint:{colour:0xe8e6df,rough:.5},lacquer:{colour:8003354,rough:.16},steel:{colour:0x9b9ea1,rough:.38,metal:1},chrome:{colour:0xd4d7d9,rough:.1,metal:1},rubber:{colour:2763307,rough:.82},plastic:{colour:0xe9e9e4,rough:.36},cloth:{colour:9407104,rough:.95},leather:{colour:7030320,rough:.55},chalk:{colour:0xe9e7e0,rough:.97},rope:{colour:0xc9b68f,rough:.95},skin:{colour:0xc99a7c,rough:.6},glow:{colour:0xffe2ad,rough:.6}},S=n.indexOf(`paint`),C=e=>n.indexOf(e),w=n.map((e,t)=>{let n=t<S?o(e):void 0,{colour:r,rough:i,metal:a=0}=n??x[e],[c,l,u]=[n?s(e):-1,n?.metres,n?.jump];return{colour:r,rough:i,metal:a,layer:c,metres:l??1,jump:[...u??[1,1]]}}),T=n.length,E=(e,t)=>`${e}[${T}](${w.map(t).join(`, `)})`,D=e=>Number.isInteger(e)?e.toFixed(1):String(e),O=`
uniform highp sampler2D uThings;
const int stuffInk[${T}] = ${E(`int`,e=>String(e.colour))};
flat varying int vStuff;
varying float vCord;
varying vec2 vMesh;
varying vec3 vInk;
varying vec3 vOwnAt;
flat varying vec3 vOwnFace;
vec4 thing(int id, int at) {
	int texel = id * 4 + at;
	return texelFetch(uThings, ivec2(texel % 1024, texel / 1024), 0);
}
vec3 inkOf(int c) {
	return pow(vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0, vec3(2.2));
}
`,k=`
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x);
	mat3x4 where = mat3x4(thing(id, 0), thing(id, 1), thing(id, 2));
	vec3 way = unpackNormal(a.w);
	placeNow = vec4(a.xyz, 1.0) * where;
	normalNow = normalize(vec4(way, 0.0) * where);
	vStuff = int(b.y);
	vCord = fract(b.y);
	vMesh = b.zw;
`,A=`
	int own = int(thing(id, 3).x), ink = own >= 0 ? own : int(b.x);
	vInk = inkOf(ink >= 0 ? ink : stuffInk[vStuff]);
	vOwnAt = a.xyz + fract(float(id) * vec3(0.37, 0.61, 0.83)) * 3.0;
	vOwnFace = way;
`,j=`
	if (vCord > 0.0) {
		vec2 cell = abs(fract(vMesh) - 0.5), wide = fwidth(vMesh);
		float fine = max(wide.x, wide.y), half_ = max(vCord * 0.5, fine * 0.5);
		float cord = max(smoothstep(0.5 - half_ - fine * 0.5, 0.5 - half_ + fine * 0.5, max(cell.x, cell.y)),
			0.0) * min(1.0, vCord * 0.5 / max(half_, 1e-4) * 1.6);
		if (cord < 0.5 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00583))) ) + 0.18) discard;
	}
`,M={head:O,place:k,painted:A,holes:j,surface:`
uniform float uGlow;
flat varying int vStuff;
varying float vCord;
varying vec2 vMesh;
varying vec3 vInk;
varying vec3 vOwnAt;
flat varying vec3 vOwnFace;
${c}
const int stuffLayer[${T}] = ${E(`int`,e=>String(e.layer))};
const vec4 stuffLie[${T}] = ${E(`vec4`,e=>`vec4(${[e.metres,e.jump[0],e.jump[1],e.metal].map(D)})`)};
const float stuffRough[${T}] = ${E(`float`,e=>D(e.rough))};
CityPhoto stuffPhoto;
vec2 stuffAt;
float stuffSheen = 1.0, stuffBump = 0.0;
/** Where on the surface a point lies, in metres: from the shape itself. */
vec2 ownPlace() {
	vec3 n = normalize(vOwnFace);
	vec3 across = abs(n.y) > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(n.z, 0.0, -n.x));
	return vec2(dot(vOwnAt, across), dot(vOwnAt, cross(n, across)));
}
`,colour:`
	${j}
	diffuseColor.rgb = vInk;
	stuffAt = ownPlace();
	float stuffPx = max(length(fwidth(vOwnAt)), 1e-5);
	stuffPhoto = CityPhoto(vec3(1.0), 1.0, vec2(0.0));
	int layer = stuffLayer[vStuff];
	// Every hand leaves something on what it touches, and no coat of paint is even.
	float worn = cityNoise(stuffAt * 7.0) * 0.6 + cityNoise(stuffAt * 31.0) * 0.4;
	if (layer >= 0) {
		stuffPhoto = cityPhoto(layer, stuffAt / stuffLie[vStuff].x, stuffLie[vStuff].yz);
		diffuseColor.rgb *= stuffPhoto.tone;
		stuffSheen = stuffPhoto.rough;
	} else if (vStuff == ${C(`cloth`)}) {
		vec2 weave = sin(stuffAt * 3500.0);
		float seen = 1.0 - smoothstep(0.0002, 0.0009, stuffPx);
		stuffBump = weave.x * weave.y * 0.00008 * seen;
		diffuseColor.rgb *= (0.9 + 0.2 * worn) * (1.0 + 0.16 * weave.x * weave.y * seen);
	} else if (vStuff == ${C(`leather`)} || vStuff == ${C(`skin`)}) {
		float grain = cityNoise(stuffAt * 900.0) * (1.0 - smoothstep(0.0004, 0.002, stuffPx));
		stuffBump = grain * 0.00012;
		diffuseColor.rgb *= 0.84 + 0.2 * worn + 0.12 * grain;
		stuffSheen = 0.85 + 0.3 * worn;
	} else if (vStuff == ${C(`rope`)}) {
		float twist = sin((vOwnAt.x + vOwnAt.y + vOwnAt.z) * 700.0);
		float seen = 1.0 - smoothstep(0.001, 0.004, stuffPx);
		diffuseColor.rgb *= 0.9 + 0.2 * worn + 0.16 * twist * seen;
	} else if (vStuff == ${C(`chalk`)}) diffuseColor.rgb *= 0.8 + 0.25 * worn;
	else {
		diffuseColor.rgb *= 0.95 + 0.08 * worn;
		stuffSheen = 0.88 + 0.3 * worn;
	}
	if (vCord > 0.0) stuffSheen = 1.4;
`,bump:`
	if (stuffLayer[vStuff] >= 0) normal = cityLean(normal, stuffPhoto.lean, stuffAt, -vViewPosition);
	else if (stuffBump != 0.0) {
		vec3 bumpA = cross(dFdy(-vViewPosition), normal), bumpB = cross(normal, dFdx(-vViewPosition));
		float bumpDet = dot(dFdx(-vViewPosition), bumpA);
		normal = normalize(abs(bumpDet) * normal
			- sign(bumpDet) * (dFdx(stuffBump) * bumpA + dFdy(stuffBump) * bumpB));
	}`,glow:`if (vStuff == ${C(`glow`)}) totalEmissiveRadiance += vInk * 2.6;`};export{b as n,M as t};