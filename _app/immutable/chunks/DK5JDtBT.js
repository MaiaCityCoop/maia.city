function e(e,t,n,r){let i=Math.imul(e,374761393)^Math.imul(t,668265263)^Math.imul(n,0x7fffffc5);return i=Math.imul(i^i>>>13^Math.imul(r,0x4bf19f61),0x4bf19f61),i=Math.imul(i^i>>>16,0x85ebca77),(i^i>>>13)>>>0}var t=(e,t)=>(e%t+t)%t,n=e=>e*e*e*(e*(e*6-15)+10),r=(e,t,n)=>e+(t-e)*n;function i(e,t,n,r){let i=e%12,a=i<8?t:n,o=i<4?n:i===8||i===11?t:r;return(e&16?a:-a)+(e&32?o:-o)}var a=class{n;at;constructor(t,n){this.n=t,this.at=new Uint8Array(t*t*t);for(let r=0,i=0;r<t;r++)for(let a=0;a<t;a++)for(let o=0;o<t;o++)this.at[i++]=e(o,a,r,n)}noise(e,a,o){let{n:s,at:c}=this,l=e*s,u=a*s,d=o*s,f=Math.floor(l),p=Math.floor(u),m=Math.floor(d),h=l-f,g=u-p,_=d-m,v=n(h),y=n(g),b=t(f,s),x=b+1===s?0:b+1,S=t(p,s)*s,C=S+s===s*s?0:S+s,w=t(m,s)*s*s,T=w+s*s===s*s*s?0:w+s*s;return r(r(r(i(c[w+S+b],h,g,_),i(c[w+S+x],h-1,g,_),v),r(i(c[w+C+b],h,g-1,_),i(c[w+C+x],h-1,g-1,_),v),y),r(r(i(c[T+S+b],h,g,_-1),i(c[T+S+x],h-1,g,_-1),v),r(i(c[T+C+b],h,g-1,_-1),i(c[T+C+x],h-1,g-1,_-1),v),y),n(_))}},o=class{n;flat;at;constructor(t,n,r){this.n=t,this.flat=n;let i=n?1:t;this.at=new Float32Array(t*t*i*3);for(let n=0,a=0;n<i;n++)for(let i=0;i<t;i++)for(let o=0;o<t;o++)for(let t=0;t<3;t++)this.at[a++]=e(o,i,n,r+t*17)/4294967296}billow(e,n,r){let{n:i,at:a,flat:o}=this,s=e*i,c=n*i,l=r*i,u=Math.floor(s),d=Math.floor(c),f=o?0:Math.floor(l),p=+!o,m=1;for(let e=-p;e<=p;e++){let n=o?0:t(f+e,i)*i;for(let r=-1;r<=1;r++){let p=(n+t(d+r,i))*i;for(let n=-1;n<=1;n++){let h=(p+t(u+n,i))*3,g=u+n+a[h]-s,_=d+r+a[h+1]-c,v=o?0:f+e+a[h+2]-l,y=g*g+_*_+v*v;y<m&&(m=y)}}}return 1-Math.sqrt(m)}},s=12e3,c=1e3,l=520,u={least:-700,span:1600},d=[.857,.515],f=(e,t,n)=>e+(t-e)*n,p=e=>Math.min(Math.max(e,0),1),m=(e,t,n)=>{let r=p((n-e)/(t-e));return r*r*(3-2*r)},h=(t,n)=>e(t,n,7,91)/4294967296,g=e=>e-Math.round(e/s)*s,_=e=>c*(1+e/5)**-.62;function v(){let e=new a(4,61),t=(t,n)=>{let[r,i]=[t/s,n/s];return Math.cos((-2*r+3*i+e.noise(r,i,.2)*.45)*2*Math.PI)*.5+e.noise(r,i,.7)*1.1},n=[];for(let e=0;e<680;e++){let r=_(e)*f(.85,1.15,h(e,1)),i=e>7&&h(e,2)<.62,[a,o,c]=[-1/0,0,0];for(let l=0;l<12;l++){let[u,p]=[h(e,10+l*2)*s,h(e,11+l*2)*s];if(i){let t=n[Math.floor(h(e,40+l)**1.6*Math.min(e,46))],[i,a]=[h(e,60+l)*2*Math.PI,t.r*f(.8,1.7,h(e,80+l))+r],[o,s]=[Math.cos(i)*a*1.25,Math.sin(i)*a*.85];u=t.x+o*d[0]-s*d[1],p=t.y+o*d[1]+s*d[0]}let m=1;for(let e of n.slice(0,60)){let t=Math.hypot(g(e.x-u),g(e.y-p))/(e.r+r);m=Math.min(m,t)}let _=t(u,p)+Math.min(m,1)*2;_>a&&([a,o,c]=[_,u,p])}let u=e<l?r:-260*h(e,3);n.push({x:o,y:c,r:u,age:p(h(e,4)*1.15-.15+(r<160?.3:0))})}return n}var y=45;function b({deep:e,age:t},n,r,i,a,o){let c=s/n,l=Math.ceil((o-u.least)/c),[m,h]=[Math.round(i/c),Math.round(a/c)];for(let s=h-l;s<=h+l;s++)for(let u=m-l;u<=m+l;u++){let l=o-Math.hypot(u*c-i,s*c-a),m=(s%n+n)%n*n+(u%n+n)%n,h=e[m];if(l<h-y)continue;let g=((u*c-r.x)*d[0]+(s*c-r.y)*d[1])/Math.max(r.r,60),_=p(.5+(l-h)/90);e[m]=f(h,l,_)+y*_*(1-_),t[m]=f(t[m],p(r.age*.75+.18+g*.4),_)}}function x(e=512){let t={deep:new Float32Array(e*e),age:new Float32Array(e*e)};return t.deep.fill(u.least),t.age.fill(.8),v().forEach((n,r)=>{if(n.r<45)return b(t,e,n,n.x,n.y,n.r);let i=Math.round(Math.min(3+n.r/60,20));for(let a=0;a<i;a++){let[i,o]=[h(r,200+a)*2*Math.PI,Math.sqrt(h(r,230+a))*n.r],[s,c]=[Math.cos(i)*o*.85,Math.sin(i)*o*.55],l=n.r*f(.28,.62,h(r,260+a)**1.5),u=n.x+s*d[0]-c*d[1],p=n.y+s*d[1]+c*d[0];b(t,e,n,u,p,l)}}),t}function S(e){let t=new Uint32Array(8192),[n,r]=[1/0,-1/0];for(let t of e)n=Math.min(n,t),r=Math.max(r,t);let i=e=>Math.min(Math.floor((e-n)/(r-n)*8191),8191);for(let n of e)t[i(n)]++;for(let e=1;e<t.length;e++)t[e]+=t[e-1];return e.map(n=>t[i(n)]/e.length)}function C(e,t,n,r){let[i,a]=[n*t,r*t],[o,s]=[Math.floor(i),Math.floor(a)],c=(n,r)=>e[((s+r)%t+t)%t*t+((o+n)%t+t)%t];return f(f(c(0,0),c(1,0),i-o),f(c(0,1),c(1,1),i-o),a-s)}function w(e=512){let t=e/2,{deep:n,age:r}=x(t),[i,o,s]=[0,0,0].map(()=>new Float32Array(e*e)),c=new Float32Array(e*e),[l,d]=[new a(26,31),new a(26,32)],[f,h]=[new a(70,33),new a(70,34)],g=new a(56,24),_=[4,9,20,44].map(e=>new a(e,21+e)),[v,y]=[new a(5,29),new a(17,30)];for(let a=0,b=0;a<e;a++)for(let x=0;x<e;x++,b++){let[S,w]=[x/e,a/e],T=S+l.noise(S,w,.3)*.0085+f.noise(S,w,.3)*.0036,E=w+d.noise(S,w,.3)*.0085+h.noise(S,w,.3)*.0036,D=C(n,t,T,E)+26*g.noise(S,w,.4);i[b]=p((D-u.least)/u.span),o[b]=_[0].noise(S,w,.4)*.6+_[1].noise(S,w,.4)*.32+_[2].noise(S,w,.4)*.16+_[3].noise(S,w,.4)*.07,s[b]=v.noise(S,w,.4)*.45+y.noise(S,w,.4)*.55,c[b]=m(.12,.88,C(r,t,T,E))}let b=[i,S(o),S(s),c],w=new Uint8Array(e*e*4);for(let t=0;t<e*e;t++)for(let e=0;e<4;e++)w[t*4+e]=Math.round(b[e][t]*255);return w}var T=12e3,E=3e3,D=(e,t,n)=>e+(t-e)*n,O=e=>Math.min(Math.max(e,0),1),k=(e,t,n)=>{let r=O((n-e)/(t-e));return r*r*(3-2*r)};function A(e,t={}){let n=k(.55,.92,e.cover),r=k(.7,1,e.rain),i=k(.15,.5,e.cover);t.broad=n*(1-.45*r),t.base=D(D(1250,900,n),720,r);let a=k(.15,.6,e.rain);return t.top=D(D(D(2350,2800,i),1900+900*a,n),3300,r),t.soft=D(u.span,1200,n),t.cover=D(1-(-73-1060*e.cover+900*(1-k(0,.12,e.cover))-u.least)/u.span,e.cover+.265+.12*(1-r),n),t.dense=D(D(.045,.035,n),.065,r),t.bite=D(1,.8,n),t.cell=r,t.skin=22,t}var j=`
const float SKIN = ${100 .toFixed(1)};
uniform sampler2D uCloudMap;
uniform highp sampler3D uCloudBlock;
 
uniform vec4 uSlab;
 
uniform vec4 uStuff;
uniform vec2 uDrift;
 
uniform float uRise;
 
uniform float uCell, uSkin;
 
uniform vec4 uLane;
 
uniform float uLaneHigh;

 
float laneAt(vec3 p) {
	if (uLaneHigh <= 0.0) return 1.0;
	
	float into = max(uLaneHigh - uSlab.y, 0.0), out_ = max(uLaneHigh - uSlab.x, into + 1.0);
	vec2 from = uLane.xy + uLane.zw * into, run = uLane.zw * (out_ - into);
	float along = clamp(dot(p.xz - from, run) / max(dot(run, run), 1.0), 0.0, 1.0);
	float ragged = textureLod(uCloudMap, (p.xz - uDrift) / 2400.0, 1.0).b - 0.5;
	float wide = (320.0 + mix(into, out_, along) * 0.42) * (1.0 + 0.7 * ragged);
	float free = smoothstep(wide * 0.8, wide * 2.0, distance(p.xz, from + run * along));
	return free > 0.0 ? 0.55 + 0.45 * free : 0.0;
}
float cloudAt(vec3 p, float lod, bool curls, float part) {
	float h = p.y - uSlab.x, high = uSlab.y - uSlab.x;
	if (h <= 0.0 || h >= high) return 0.0;
	vec2 at = p.xz - uDrift;
	vec4 map = textureLod(uCloudMap, at / ${T.toFixed(1)}, max(lod - 0.5, 0.0));
	float cell = 0.0;
	if (uCell > 0.0) {
		
		vec2 off = at - ${T.toFixed(1)} * floor(at / ${T.toFixed(1)} + 0.5) - vec2(2600.0, 1500.0);
		float ragged = textureLod(uCloudMap, at * 5.0 / ${T.toFixed(1)}, lod).b - 0.5;
		cell = 1.0 - smoothstep(2700.0, 4300.0, length(off) + 1800.0 * (map.b - 0.5) + 1500.0 * ragged);
		h -= 420.0 * uCell * (1.0 - cell);
		if (h <= 0.0) return 0.0;
	}
	
	float side = (mix(map.r, map.g, uSlab.w) - 1.0 + uSlab.z * part) * uStuff.x;
	if (side <= -SKIN) return 0.0;
	float rim = max(side, 30.0);
	
	
	float old = map.a * (1.0 - uSlab.w);
	float dome = min(15.0 * pow(rim, 0.55), 1.3 * rim) * (0.6 + 0.8 * map.b) * (1.0 - 0.4 * old);
	float tall = mix(dome, high * (0.3 + 0.7 * map.b), uSlab.w);
	tall = min(mix(tall, mix(tall * 0.6, high, cell), uCell), high * 0.9) * part * part * part * part;
	if (h >= tall + SKIN * 1.2 || part <= 0.0) return 0.0;
	
	float steep = 0.55 * tall / rim;
	float deep = (tall - h) / sqrt(1.0 + steep * steep) + min(side - 30.0, 0.0);
	
	float torn = max(smoothstep(0.35, 0.9, old), 0.7 - 0.7 * smoothstep(0.0, 60.0, h));
	vec4 big = textureLod(uCloudBlock, vec3(at.x, p.y, at.y) / ${E.toFixed(1)}, lod);
	
	h -= 170.0 * uSlab.w * (1.0 - big.r);
	float dent = 190.0 - 190.0 * mix(big.r, big.b, torn), bump = mix(210.0, 150.0, max(torn, uSlab.w));
	if (curls) {
		vec3 fine = vec3(at.x, p.y - uRise, at.y) / ${800 .toFixed(1)};
		vec4 small = textureLod(uCloudBlock, fine, lod + 1.9);
		dent += bump - bump * mix(small.g, small.b, torn);
		
		float last = 0.5;
		if (lod < 0.8 && uSlab.w < 0.9) {
			vec4 tiny = textureLod(uCloudBlock, fine * 4.4, lod + 4.0);
			last = mix(tiny.g, tiny.b, torn);
		}
		dent += 80.0 - 80.0 * last;
	} else dent += 0.5 * bump + 40.0;
	float d = deep + SKIN - dent * uStuff.z * (1.0 + 0.35 * old);
	
	float wide = mix(mix(uSkin, 170.0, torn), 160.0, uSlab.w);
	return clamp(d / wide, 0.0, 1.0) * smoothstep(0.0, 40.0 + 60.0 * uSlab.w, h)
		* (0.45 + 0.55 * smoothstep(0.0, 300.0, h));
}
`;export{o as a,w as i,T as n,a as o,A as r,j as t};