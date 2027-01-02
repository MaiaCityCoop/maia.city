import{V as e,bt as t,c as n,mt as r,s as i}from"./BEgaXznR.js";import{n as a,t as o}from"./CxxN66qe.js";import{t as s}from"./DnaDdgS1.js";import{a as c,c as l,i as u,l as d,n as f,o as p,r as m,s as h,u as g}from"./Cz2vZaRo.js";import{A as _,C as v,D as y,y as b}from"./4o_8oKS6.js";import{r as x}from"./D_lzQuKz.js";var[S,C]=[.02,.75],[w,T]=[6,9.75],E=100,D=`
	vec2 own = vBare.xy;
	float puddle = 0.0;
	if (vBare.z > 50.0) {
	float seed = vBare.z * 7.3, px = length(fwidth(own));
	float big = cityNoise(own * 2.1 + seed), mid_ = cityNoise(own * 7.0 + seed), fine_ = cityNoise(own * 33.0 + seed);
	float near_ = smoothstep(0.004, 0.0012, px);
	float grit = (cityHash(floor(own * 260.0) + seed) - 0.5) * near_;
	vec2 rim = vec2(1.36, 0.755) - abs(own);
	float edge = smoothstep(0.2, 0.0, min(rim.x, rim.y) + 0.12 * (mid_ - 0.5));
	float foot = smoothstep(0.13, 0.0, abs(own.x) + 0.07 * (fine_ - 0.5));
	float grime = 0.5 * edge + 0.55 * foot + 0.5 * smoothstep(0.5, 0.78, 0.55 * big + 0.45 * mid_);
	float rubbed = exp(-pow((abs(own.x) - 0.95) / 0.42, 2.0) - pow(own.y / 0.5, 2.0)) * (0.5 + mid_);
	float chip = step(min(rim.x, rim.y), 0.035 * smoothstep(0.7, 0.86, cityNoise(own * 9.0 + seed * 3.0)));
	vec3 dirt = mix(vec3(0.085, 0.078, 0.06), vec3(0.12, 0.135, 0.065), smoothstep(0.35, 0.8, big));
	diffuseColor.rgb = mix(dirt, vec3(0.5, 0.49, 0.45), clamp(rubbed * 0.8 - grime + 0.25 * step(0.0, grit), 0.0, 1.0));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.4, 0.36), chip);
	diffuseColor.a = clamp(0.62 * grime * (0.7 + 0.6 * fine_) + 0.16 * rubbed + 0.5 * abs(grit), 0.0, 0.8);
	diffuseColor.a = max(diffuseColor.a, chip);
	puddle = uWet * smoothstep(0.45, 0.6, big);
	diffuseColor.a = max(diffuseColor.a, 0.4 * puddle);
	} else {
	float big = cityNoise(vCity.xz * 0.5), mid_ = cityNoise(vCity.xz * 1.9 + 7.0), fine_ = cityNoise(vCity.xz * 11.0);
	float px = length(fwidth(vCity.xz));
	vec2 bent = mat2(0.79, 0.61, -0.61, 0.79) * vCity.xz + vec2(0.014 * fine_, 0.02 * mid_);
	float coarse = cityNoise(bent * 29.0);
	vec2 again = mat2(0.42, 0.91, -0.91, 0.42) * bent + 0.005 * coarse;
	// Each fades before a pixel is as large as its grains, or it would weave a pattern far away.
	float powder = mix(cityNoise(bent * 163.0), 0.5, smoothstep(0.001, 0.003, px));
	float dust = mix(0.55 * cityNoise(again * 71.0) + 0.45 * powder, 0.5, smoothstep(0.002, 0.007, px));
	float grain = mix(0.3 * coarse + 0.7 * dust, 0.5, smoothstep(0.006, 0.02, px));
	vec2 spot = floor(bent * 30.0);
	vec2 lies = 0.3 + 0.4 * vec2(cityHash(spot + vec2(17.0, 0.0)), cityHash(spot + vec2(41.0, 0.0)));
	float wide_ = 0.08 + 0.2 * cityHash(spot);
	float pebble = smoothstep(wide_, 0.6 * wide_, distance(fract(bent * 30.0), lies))
		* (cityHash(spot + vec2(5.0, 9.0)) - 0.42) * smoothstep(0.008, 0.003, px);
	// Shoes have scuffed it: short smears, heel marks, and small stones that lie loose on top.
	float scuff = cityNoise(vec2(dot(bent, vec2(0.8, 0.6)) * 3.1, dot(bent, vec2(-0.6, 0.8)) * 9.0) + 3.0 * mid_);
	vec2 heap = floor(bent * 9.0);
	vec2 rests = 0.25 + 0.5 * vec2(cityHash(heap + vec2(3.0, 8.0)), cityHash(heap + vec2(29.0, 2.0)));
	float big_ = 0.04 + 0.12 * cityHash(heap + vec2(7.0, 7.0)) * cityHash(heap + vec2(6.0, 1.0));
	float stone = smoothstep(big_, 0.72 * big_, distance(fract(bent * 9.0), rests)) * step(0.8, cityHash(heap));
	// Where one stands to strike: a hollow at both ends of each table.
	float row = abs(fract(own.y / 3.0 + 0.5) - 0.5) * 3.0;
	float hollow = exp(-pow((abs(own.x) - 2.1) / 0.62, 2.0) - pow(row / 0.8, 2.0)) * step(abs(own.y), 7.5);
	vec3 soil = mix(vec3(0.19, 0.145, 0.096), vec3(0.4, 0.325, 0.225), 0.3 * big + 0.4 * mid_ + 0.3 * fine_);
	// Dry dust is pale where shoes have ground it, darker crumbs lie under the tables.
	soil = mix(soil, vec3(0.45, 0.385, 0.285), 0.45 * hollow + 0.18 * smoothstep(0.3, -0.8, vBare.z));
	float under = smoothstep(1.35, 1.0, abs(own.x)) * smoothstep(0.75, 0.5, row) * step(abs(own.y), 7.0);
	soil *= (1.0 - 0.2 * under) * (0.8 + 0.8 * (grain - 0.5) + 0.8 * pebble + 0.12 * fine_ + 0.16 * scuff);
	soil = mix(soil, vec3(0.36, 0.33, 0.28) * (0.5 + 0.6 * cityHash(heap + vec2(11.0, 4.0))), 0.7 * stone);
	diffuseColor.rgb = soil;
	puddle = uWet * smoothstep(0.62, 0.8, hollow * 0.9 + 0.3 * mid_);
	diffuseColor.rgb *= 1.0 - 0.45 * puddle;
	float frayed = vBare.z + 0.75 * (0.5 * mid_ + 0.34 * fine_ + 0.16 * coarse - 0.5);
	diffuseColor.a = 1.0 - smoothstep(-0.12, 0.34, frayed);

	}
	if (diffuseColor.a < 0.02) discard;`;function O(){let e=x(new t({roughness:.96,transparent:!0}),{soak:.42,film:.5,head:`varying vec3 vBare;`,colour:D,rough:`roughnessFactor = mix(roughnessFactor, 0.06, puddle);`});Object.assign(e,{depthWrite:!1,polygonOffset:!0}),Object.assign(e,{polygonOffsetFactor:-1,polygonOffsetUnits:-4});let n=e.onBeforeCompile;return e.onBeforeCompile=(t,r)=>{n.call(e,t,r),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec3 aBare;
varying vec3 vBare;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vBare = aBare;`)},e.customProgramCacheKey=()=>`bare ground round the stone tables`,e}function k({at:e,bare:t,index:n},r){let[i,a]=[c.long/2-.012,c.wide/2-.012];p.forEach((o,s)=>{let l=e.length/3;for(let[n,l]of[[-i,-a],[-i,a],[i,a],[i,-a]])e.push(n,r(0,o)+c.high+.0025,o+l),t.push(n,l,E+s);n.push(l,l+1,l+2,l,l+2,l+3)})}function A(e,t){let[a,o]=[Math.round(w*2/C),Math.round(T*2/C)],s={at:[],bare:[],index:[]},{at:c,bare:d,index:f}=s;for(let n=0;n<=o;n++)for(let r=0;r<=a;r++){let[i,o]=[-w+.6+r*C,-T+n*C],s=v(u,i,o);if(c.push(i,e(s.x,s.z)-t+S,o),d.push(i,o,l(i,o)),!r||!n)continue;let p=n*(a+1)+r,m=[p-a-2,p-a-1,p-1,p];m.every(e=>d[e*3+2]>.9)||f.push(m[0],m[2],m[1],m[1],m[2],m[3])}k(s,h(e));let p=new n;p.setAttribute(`position`,new i(new Float32Array(c),3)),p.setAttribute(`aBare`,new i(new Float32Array(d),3)),p.setIndex(f),p.computeVertexNormals();let m=new r(p,O());return m.name=`bare ground round the stone tables`,m.receiveShadow=!0,m}var j=e=>()=>(e=Math.imul(e,1664525)+0x3c6ef35f>>>0,e/2**32),M=[[0,.02],[.22,.3],[.5,.42],[.78,.24],[1,0]],N=[0xb9812a,0xa8641f,8210974,0xc79a35,9387292,6965798,0xb5922f];function P(e){let t=j(77),n=[];for(let r of p){let i=e(0,r)+c.high+.005;for(let e=0;e<26;e++){let e=(t()<.55?.03+.16*t()**2:.1+1.2*t())*(t()<.62?-1:1);n.push({x:e,y:i+.012*t(),z:r+(t()-.5)*1.45,lean:.35})}}for(let r of m)for(let i=0;i<9;i++){let[i,a]=[r.x-.07+(t()-.5)*.3,r.z+(t()-.5)*f.long];n.push({x:i,y:e(r.x,r.z)+f.seat,z:a,lean:.25})}for(;n.length<900;){let[r,i]=[(t()-.45)*12,(t()-.5)*19],a=Math.abs(r)<1.2&&p.some(e=>Math.abs(i-e)<.7),o=l(r,i);o>1.4||t()>(a?.75:o>-.5?.8:.22)||n.push({x:r,y:e(r,i)+.03+.012*t(),z:i,lean:.3})}return n}function F(e){let a=j(5),[o,s]=[[],[]];for(let{x:t,y:n,z:r,lean:i}of P(h(e))){let[e,c]=[.055+.05*a(),a()*Math.PI*2],[l,u,d,f]=[Math.cos(c),Math.sin(c),i*a(),(a()-.3)*i],p=N[Math.floor(a()*N.length)],m=.6+.5*a(),h=[16,8,0].map(e=>((p>>e&255)/255)**2.2*m),g=(i,a)=>{let[c,p]=[(i-.5)*e,a*e];o.push(t+c*l-p*u,n+Math.abs(p)*d+c*f*.5+.02*f,r+c*u+p*l),s.push(...h)};for(let e=1;e<M.length;e++){let[[t,n],[r,i]]=[M[e-1],M[e]];for(let e of[-1,1])for(let[a,o]of[[t,0],[t,n*e],[r,i*e],[t,0],[r,i*e],[r,0]])g(a,o)}}let c=new n;c.setAttribute(`position`,new i(new Float32Array(o),3)),c.setAttribute(`color`,new i(new Float32Array(s),3)),c.computeVertexNormals();let l=new t({roughness:.8,vertexColors:!0,side:2}),u=new r(c,x(l,{snow:!1}));return u.name=`leaves on the stone tables`,u.receiveShadow=!0,u}var I=Math.PI/2,[L,R,z]=[5001037,9409683,0xc9c8bf],[B,V]=[9146762,0x9c988d];function H(e){return Float64Array.from([0,e.length,...e.flatMap(e=>{let{at:t=[0,0,0],turn:n=[0,0,0],list:r=[],round:i=0,colour:a=-1}=e;return[_.indexOf(e.kind),y.indexOf(e.material),a,i,...e.size,...t,...n,r.length,...r]})])}var U=(e,t,n,r,i={})=>({kind:`box`,size:e,at:t,material:n,colour:r,...i});function W(){let{long:e,wide:t,high:n,net:r}=c,[i,a]=[.07,.014],o=n-i/2,s=[U([e-.02,i,t-.02],[0,o,0],`granite`,B,{round:.004})];for(let r of[-1,1]){let[c,l]=[r*(e/2-a/2),r*(t/2-a/2)];s.push(U([e,i-.012,a],[0,o-.004,l],`paint`,L,{round:.004})),s.push(U([a,i-.012,t],[c,o-.004,0],`paint`,L,{round:.004})),s.push(U([e-.06,.004,.018],[0,n,l-r*.022],`chalk`,z)),s.push(U([.018,.004,t-.06],[c-r*.022,n,0],`chalk`,z)),s.push(U([e/2-.05,.003,.006],[r*e/4,n,0],`chalk`,z)),s.push(U([.13,.62,1.02],[r*.82,.4,0],`plaster`,V,{round:.02})),s.push(U([.3,.4,1.16],[r*.82,-.09,0],`plaster`,V,{round:.03})),s.push(U([.42,.05,1.24],[r*.82,n-i-.024,0],`plaster`,V))}let l=t/2,u=[0,n,-l,0,n+r,-l,0,n+r,l,0,n,l];s.push({kind:`tube`,size:[.016,0,0],list:u,material:`steel`,colour:R},{kind:`net`,size:[t,r,0],at:[0,n+r/2,0],turn:[I,0,0],material:`steel`,colour:R,list:[.026,.0115]});for(let e of[-.62,0,.62])s.push(U([.07,.012,.09],[0,n+.006,e],`steel`,R,{round:.003}));return s}function G(){let{long:e,wide:t,high:n}=c,r=r=>[U([e/2-.05,.075,t-.05],[r*(e/4+.005),n+.03,0],`chalk`,0xf1f4f8,{round:.034}),U([e/2-.3,.05,t-.3],[r*(e/4+.02),n+.055,.03*r],`chalk`,0xf4f6fa,{round:.024})];return[...r(-1),...r(1)]}function K(){let{long:e,seat:t}=f,n=(e,t,n)=>U(e,t,`chalk`,0xf1f4f8,{round:n});return[n([.4,.07,e-.03],[-.07,t+.012,0],.032),n([.07,.045,e-.04],[.262,t+.405,0],.02),n([.05,.03,e-.04],[.215,t+.26,0],.013)]}function q(){let{long:e,seat:t}=f,n=(t,n,r,i)=>U([.115,.04,e],[t,n,0],`plastic`,i,{turn:[0,0,r],round:.008}),r=[n(-.2,t-.026,.05,5522490),n(-.07,t-.03,.03,5917246),n(.06,t-.034,.03,5259061),n(.2,t+.19,1.36,5719609),n(.235,t+.34,1.36,5193783)];for(let n of[-1,1]){let i=n*(e/2-.28);r.push(U([.4,t-.05,.09],[-.07,(t-.05)/2-.03,i],`plaster`,V,{round:.015}));let a=[.02,t-.05,i,.16,t,i,.275,t+.42,i];r.push({kind:`tube`,size:[.035,0,0],list:a,material:`paint`,colour:L})}return r}var J=()=>[{kind:`ball`,size:[.04,.04,.04],material:`plastic`,colour:0xe9822b}],Y=150,X=-60,Z=()=>!1,Q={table:0,bench:5,snow:7,ball:12,seats:13},$=class{object=new e;things=new s(o);ground;fallen;plane;lies={snow:-1,ball:!1};constructor({height:e}){let t=b(u,e);this.plane=h(e),this.object.position.set(u.at[0],t,u.at[1]),this.object.rotation.y=-u.turn,[W(),q(),G(),J(),K()].forEach((e,t)=>this.things.shape({id:t,data:a(H(e))})),p.forEach((e,t)=>this.stands(Q.table+t,0,0,this.plane(0,e),e)),m.forEach(({x:e,z:t},n)=>this.stands(Q.bench+n,1,e,this.plane(e,t),t)),p.forEach((e,t)=>this.stands(Q.snow+t,2,0,X,e)),this.stands(Q.ball,3,0,X,0),m.forEach(({x:e,z:t},n)=>this.stands(Q.seats+n,4,e,X,t)),this.ground=A(e,t),this.fallen=F(e),this.object.add(this.things.object,this.ground,this.fallen),this.object.updateMatrixWorld(!0),this.settle()}stands(e,t,n,r,i){this.things.add(Float64Array.of(e,t,-1)),this.things.move(Float64Array.of(e,n,r,i,0,0,0,1))}settle(){this.things.stepped(),this.things.draw(1,Z)}get triangles(){let e=this.fallen.geometry.getAttribute(`position`).count/3;return this.things.triangles+e+this.ground.geometry.getIndex().count/3}update({air:e},t){if(this.object.visible=t<Y,!this.object.visible)return;this.fallen.visible=e.season===`autumn`&&e.snow<.3;let n=Math.round(Math.min(Math.max(e.snow-.12,0)/.5,1)*20)/20,r=!d(g,e);if(n===this.lies.snow&&r===this.lies.ball)return;this.lies={snow:n,ball:r};let i=(e,t,r)=>{let i=n?this.plane(t,r)-.075*(1-n):X;this.things.move(Float64Array.of(e,t,i,r,0,0,0,1))};p.forEach((e,t)=>i(Q.snow+t,0,e)),m.forEach(({x:e,z:t},n)=>i(Q.seats+n,e,t));let a=this.plane(0,0)+c.high+.02+.055*n;this.things.move(Float64Array.of(Q.ball,.14,r?a:X,.36,0,0,0,1)),this.settle()}dispose(){this.things.dispose();for(let{geometry:e,material:t}of[this.ground,this.fallen])e.dispose(),t.dispose()}};export{$ as Tables};