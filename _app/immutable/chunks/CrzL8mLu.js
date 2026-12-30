import{$n as e,En as t,Qn as n,T as r,c as i,d as a,er as o,ft as s,h as c,jn as l,kn as u,o as d,ot as f,pt as p,s as m}from"./BEgaXznR.js";import{n as h}from"./DIAsGSzT.js";import{n as g}from"./CUx_NUg_.js";import{t as _}from"./BUTMoBWE.js";var v=(e,t)=>[e[0]-t[0],e[1]-t[1],e[2]-t[2]],y=(e,t)=>[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]],b=e=>{let t=Math.hypot(...e)||1;return[e[0]/t,e[1]/t,e[2]/t]},x=3e3,S=e=>e.map(e=>e===void 0?0:Math.round(e*2e3)).join(),C=class{corners=[];stuff={colour:[.5,.5,.5],rough:.8};leaf=0;of(e,t=0){return this.stuff=e,this.leaf=t,this}tri(e,t,n,r=[],i){let a=y(v(t,e),v(n,e));if(Math.hypot(...a)<1e-10)return this;let o=b(a);return[e,t,n].forEach((e,t)=>this.corners.push({p:e,uv:r[t]??[0,0],n:i?.[t]??o,stuff:this.stuff,leaf:this.leaf})),this}quad(e,t,n,r,i,a){return this.tri(e,t,n,i&&[i[0],i[1],i[2]],a&&[a[0],a[1],a[2]]),this.tri(e,n,r,i&&[i[0],i[2],i[3]],a&&[a[0],a[2],a[3]])}grid(e,t=!1,n){let r=(t,n)=>{let r=e[t];return b(y(v(r[Math.min(n+1,r.length-1)],r[Math.max(n-1,0)]),v(e[Math.min(t+1,e.length-1)][n],e[Math.max(t-1,0)][n])))};for(let i=0;i+1<e.length;i++)for(let a=0;a+1<e[i].length;a++){if(n&&!n(i,a))continue;let[o,s]=[e[i],e[i+1]],c=t?[r(i,a),r(i,a+1),r(i+1,a+1),r(i+1,a)]:void 0;this.quad(o[a],o[a+1],s[a+1],s[a],void 0,c)}return this}box([e,t,n],[r,i,a]){let o=(o,s,c)=>[o?r:e,s?i:t,c?a:n];return this.quad(o(0,0,1),o(1,0,1),o(1,1,1),o(0,1,1)).quad(o(1,0,0),o(0,0,0),o(0,1,0),o(1,1,0)).quad(o(1,0,1),o(1,0,0),o(1,1,0),o(1,1,1)).quad(o(0,0,0),o(0,0,1),o(0,1,1),o(0,1,0)).quad(o(0,1,1),o(1,1,1),o(1,1,0),o(0,1,0)).quad(o(0,0,0),o(1,0,0),o(1,0,1),o(0,0,1))}bar(e,t,n=6){let r=e.map((t,n)=>b(v(e[Math.min(n+1,e.length-1)],e[Math.max(n-1,0)]))),i=[[0,1,0],[1,0,0],[0,0,1]],a=i.map((e,t)=>Math.max(...r.map(e=>Math.abs(e[[1,0,2][t]])))),o=i[a.indexOf(Math.min(...a))],s=e.map((e,i)=>{let a=r[i],s=b(y(a,o)),c=y(s,a);return Array.from({length:n+1},(r,i)=>{let a=i/n*Math.PI*2,[o,l]=[Math.cos(a)*t,Math.sin(a)*t];return[e[0]+s[0]*o+c[0]*l,e[1]+s[1]*o+c[1]*l,e[2]+s[2]*o+c[2]*l]})});return this.grid(s,!0)}add(e,t,n=e=>e,r=!1){return g(this.adding(e.corners,t,n,r)),this}*adding(e,t,n,r){for(let i=0;i<e.length;i+=3){i%x===2997&&(yield);let a=e.slice(i,i+3).map(e=>({...e,p:t(e.p),n:n(e.n)}));r&&a.reverse(),this.corners.push(...a)}}mirror(){return g(this.mirroring()),this}*mirroring(){let e=([e,t,n])=>[-e,t,n];yield*this.adding(this.corners.slice(),e,e,!0)}get triangles(){return this.corners.length/3}build(){return g(this.building())}*building(){let e=new Map,t=new Map,n=e=>{let n=t.get(e)??S([...e.colour,e.rough,e.metal,e.glow,e.inside,e.grain]);return t.set(e,n),n},r=[],a=[];for(let[t,i]of this.corners.entries()){t%x===2999&&(yield);let o=`${S([...i.p,...i.n,...i.uv,i.leaf])},${n(i.stuff)}`,s=e.get(o);s===void 0&&(s=r.push(i)-1,e.set(o,s)),a.push(s)}yield;let o=new i,s=(e,t,n)=>o.setAttribute(e,new m(new Float32Array(r.flatMap(n)),t));return s(`position`,3,e=>e.p),s(`normal`,3,e=>e.n),yield,s(`uv`,2,e=>e.uv),s(`aColour`,3,e=>e.stuff.colour),s(`aStuff`,4,({stuff:e})=>[e.rough,e.metal??0,e.glow??0,e.grain??0]),s(`aHow`,2,e=>[e.stuff.inside??0,e.leaf]),o.setIndex(a),o}},ee=[[.4,.37,0,1],[.45,.385,-.7,.7],[.465,.42,-1,0],[.44,.455,-.6,-.8],[.3,.45,0,-1],[.12,.432,0,-1],[.045,.45,-.7,-.7],[.03,.56,-1,0],[0,.85,-1,0],[-.03,1.08,-1,0],[-.045,1.13,-.7,-.7],[-.075,1.145,0,-1],[-.105,1.12,.8,-.6],[-.095,.85,1,0],[-.06,.38,1,0],[.05,.37,0,1]],w=[[0,.022],[.022,0]];function T(e,t,n){let r=new C().of(t),i=[...w,...w.map(([t,n])=>[e-t,n]).reverse()],a=ee.map(([e,t,n,r])=>i.map(([i,a])=>[i,t+r*a,e+n*a]));r.grid([...a,a[0]],!0);for(let e of[0,i.length-1]){let t=a.map(t=>t[e]);for(let[n,i]of[[0,7],[7,14]])for(let a=0;a<3;a++){let[o,s,c,l]=[t[n+a],t[n+a+1],t[i-a-1],t[i-a]];e?r.quad(o,l,c,s):r.quad(o,s,c,l)}}return r.of(n).box([.05,.3,.03],[e-.05,.372,.36]),r}var te={colour:[1,.97,.9],rough:.4,glow:1,inside:1},E={colour:[.05,.05,.052],rough:.7,inside:1},D={colour:[.8,.8,.77],rough:.4,inside:1,glow:6},ne={colour:[.2,.205,.215],rough:.55,inside:1},re={colour:[.03,.03,.033],rough:.5,inside:1},ie={colour:[.01,.01,.01],rough:.15,glow:4},ae=1.34;function oe(e,t){let n=-e.long/2,r=e.long/2-e.cab;se(e,t,n,r),ce(e,t,n,r),ue(e,t,r),e.cab&&t.of(e.inner).quad([-1.34,e.floor,r],[ae,e.floor,r],[ae,e.ceiling,r],[-1.34,e.ceiling,r]),de(e,t,r),fe(e,t,r)}function se(e,t,n,r){let i=(e,n,r,i,a)=>t.quad([n,r,i],[e,r,i],[e,r,a],[n,r,a]);t.of(e.ground),i(-1.34,ae,e.floor,n,r);for(let n of e.doors)for(let r of[-1,1]){let[a,o]=[r*1.16,r*1.22].sort((e,t)=>e-t);t.of({colour:[.62,.42,.03],rough:.7,inside:1}),i(a,o,e.floor+.003,n-e.wide/2,n+e.wide/2)}}function ce(e,t,n,r){let i=e.ceiling,a=(e,i,a,o)=>t.quad([e,i,n],[a,o,n],[a,o,r],[e,i,r]);t.of(e.inner),a(-.62,i,-.2,i),a(.2,i,.62,i),a(-.17,i-.012,.17,i-.012),t.of(E),a(-.2,i+.004,-.17,i+.004),a(.17,i+.004,.2,i+.004);for(let o of[-1,1]){let s=(e,t,n,r)=>o>0?a(e,t,n,r):a(-n,r,-e,t);t.of(e.inner),s(.76,i,1.24,i-.24),t.of(te),s(.62,i+.01,.76,i);let c=e.pole,l=i-.24;t.of(c).bar([[o*.6,l,n+.4],[o*.6,l,r-.3]],.017);for(let e=n+.9;e<r-.4;e+=2.3){t.of(c).bar([[o*.6,l,e],[o*.6,i,e]],.011,4);for(let n of[.45,.85,1.25])e+n<r-.4&&le(t,o*.6,l,e+n)}}}function le(e,t,n,r){e.of(re).box([t-.014,n-.19,r-.003],[t+.014,n+.02,r+.003]);let i=[0,1,2,3,4,5,6].map(e=>{let i=e/6*Math.PI*2;return[t+Math.sin(i)*.052,n-.24+Math.cos(i)*.052,r]});e.bar(i,.009,4)}function ue(e,t,n){let[r,i]=e.glass;for(let{from:a,to:o,kind:s}of A(e)){if(a>=n)continue;let c=(n,r,i,s=.09)=>{for(let c of[-1,1]){let l=t=>c*(k(e.profile,t)-s),[u,d]=c>0?[a,o]:[o,a];t.of(i).quad([l(n),n,u],[l(n),n,d],[l(r),r,d],[l(r),r,u])}};c(e.floor+.24,r,e.inner),c(e.floor,e.floor+.24,ne,.1),c(i,e.ceiling-.2,e.inner),s===`wall`&&c(r,i,e.inner)}}function de(e,t,n){let r=T(.45,e.seat,ne);for(let{from:i,to:a,kind:o}of A(e)){if(o!==`window`||a>n||a-i<1.1)continue;let s=(i+a)/2,c=Math.min((a-i)/2+.1,1.02);for(let n of[-1,1])for(let i of[-1,1]){let a=s+i*c;for(let o of[.36,.83]){let s=n>0?o:-o-.45;i>0?t.add(r,([t,n,r])=>[s+.45-t,e.floor+n,a-r],([e,t,n])=>[-e,t,-n]):t.add(r,([t,n,r])=>[s+t,e.floor+n,a+r])}let o=e.floor,l=a+i*.05;t.of(e.pole),i>0?t.bar([[n*.345,o+.42,l],[n*.345,e.ceiling,l]],.017):t.bar([[n*.36,o+.86,l],[n*.325,o+.98,l],[n*.325,o+1.16,l],[n*.42,o+1.2,l]],.014)}}}function fe(e,t,n){for(let r of e.doors){for(let i of[-1,1]){for(let a of[-1,1]){let o=r+a*(e.wide/2+.12);o>n||t.of(e.pole).bar([[i*.98,e.floor,o],[i*.94,e.ceiling-.05,o]],.018)}pe(e,t,r,i)}if(r>n-.5)continue;let[i,a]=[e.ceiling-.2,e.ceiling-.075];t.of(ne).box([-.52,i-.02,r-.03],[.52,a+.02,r+.03]),t.of(ie);let o=[[0,0],[1,0],[1,1],[0,1]],s=(e,t,n)=>[e,t,n],c=r+.032;t.quad(s(-.5,i,c),s(.5,i,c),s(.5,a,c),s(-.5,a,c),o);let l=r-.032;t.quad(s(.5,i,l),s(-.5,i,l),s(-.5,a,l),s(.5,a,l),o)}}function pe(e,t,n,r){let i=e.ceiling,a=(e,t,n)=>[r*(1.24-.48*t-n*.45),i-.24+.24*t-n*.9,e];t.of(D),((e,n,i,o,s)=>{let[c,l]=r>0?[e,n]:[n,e];t.quad(a(c,i,s),a(l,i,s),a(l,o,s),a(c,o,s),[[0,0],[1,0],[1,1],[0,1]])})(n-.68,n+.68,.1,.8,.004)}var O={colour:[.012,.012,.013],rough:.7},me={colour:[.035,.033,.031],rough:.75},he={colour:[.02,.02,.022],rough:.04},ge={colour:[.01,.01,.01],rough:.15,glow:4};function k(e,t){for(let n=1;n<e.length;n++){let[r,i]=[e[n-1],e[n]];if(t<=i[1])return r[0]+(i[0]-r[0])*(t-r[1])/(i[1]-r[1]||1)}return 0}function _e(e,t,n=1){if(!e.cab)return e.long/2;let r=Math.max((t-1.1)/2.4,0);return e.long/2-e.sweep*Math.abs(n)**2.6-e.lean*r**1.5}function A(e){let t=e.wide/2,n=[...e.doors].sort((e,t)=>e-t),r=[-e.long/2,...n.flatMap(e=>[e-t,e+t]),e.long/2-e.cab],i=[];for(let e=0;e<r.length;e+=2){let[t,n]=[r[e],r[e+1]],a=Math.max(1,Math.round((n-t)/2.3)),[o,s]=[t+.24,n-.24],c=(s-o-(a-1)*.12)/a,l=t;for(let e=0;e<a;e++){let t=o+e*(c+.12);i.push({from:l,to:t,kind:`wall`},{from:t,to:t+c,kind:`window`}),l=t+c}i.push({from:l,to:n,kind:`wall`})}return e.cab&&i.push({from:e.long/2-e.cab,to:e.long/2,kind:`wall`}),i}var j=({profile:e,glass:t})=>[...new Set([...e.map(e=>e[1]),...t])].sort((e,t)=>e-t),ve=(e,t)=>t<e.glass[0]?e.low:t<e.glass[1]?e.band:e.high;function ye(e,t,n){let r=j(e),i=(t,n,r=0)=>[k(e.profile,t)-r,t,Math.min(n,_e(e,t))];for(let{from:a,to:o,kind:s}of A(e))for(let c=1;c<r.length;c++){let[l,u]=[r[c-1],r[c]];s===`window`&&l>=e.glass[0]-.01&&u<=e.glass[1]+.01?n.of(he).quad(i(l,o,.012),i(l,a,.012),i(u,a,.012),i(u,o,.012)):t.of(ve(e,(l+u)/2)).quad(i(l,o),i(l,a),i(u,a),i(u,o))}let[a,o]=e.glass;for(let{from:n,to:r,kind:s}of A(e)){if(s!==`window`)continue;t.of(O);let e=.03,c=(e,n,r,a)=>t.quad(i(e,a,-.002),i(e,r,-.002),i(n,r,-.002),i(n,a,-.002));c(a-e,a+e,n-e,r+e),c(o-e,o+e,n-e,r+e),c(a,o,n-e,n+e),c(a,o,r-e,r+e)}}function be(e,t,n){let[r,i]=[e.floor-.06,e.glass[1]+.22],a=[r,1.2,1.32,e.glass[0],2.62,i].filter((e,t,n)=>!t||e>n[t-1]),o=(t,n,r)=>[k(e.profile,t)-r,t,n],s=j(e).filter(e=>e>i);for(let c of e.doors){for(let s of[-1,1]){let[l,u]=[c+s*e.wide/2,c].sort((e,t)=>e-t),d=[l+.11,u-.11];for(let r=1;r<a.length;r++){let[i,c]=[a[r-1],a[r]],f=i>=1.3&&c<=2.63,p=(e,t,n,r,a)=>n.of(r,s).quad(o(i,t,a),o(i,e,a),o(c,e,a),o(c,t,a));p(l,f?d[0]:u,t,e.leaf,.012),p(l,f?d[0]:u,t,e.inner,.05),f&&(p(d[1],u,t,e.leaf,.012),p(d[1],u,t,e.inner,.05),p(...d,n,he,.016))}let f=c+s*.012;t.of(O,s).quad(...xe(o,r,i,c,f)),t.of({colour:[.12,.75,.2],rough:.4,glow:1},s).quad(...xe(o,1.42,1.47,c+s*.06,c+s*.1))}let l=e.wide/2;t.of({colour:[.5,.5,.48],rough:.4,metal:1}).box([1.2,e.floor-.07,c-l],[k(e.profile,e.floor)-.005,e.floor+.002,c+l]);let u=[i,...s];for(let n=1;n<u.length;n++){let[r,i]=[u[n-1],u[n]];t.of(e.high).quad(o(r,c+l,0),o(r,c-l,0),o(i,c-l,0),o(i,c+l,0))}for(let[n,i]of[[e.profile[0][1],.62],[.62,r]])t.of(e.low).quad(o(n,c+l,0),o(n,c-l,0),o(i,c-l,0),o(i,c+l,0));for(let n of[-1,1]){let a=c+n*l;t.of(e.inner).quad(o(r,a,.1),o(r,a,.013),o(i,a,.013),o(i,a,.1))}}}var xe=(e,t,n,r,i)=>{let[a,o]=r<i?[r,i]:[i,r];return[e(t,o,.006),e(t,a,.006),e(n,a,.006),e(n,o,.006)]};function Se(e,t){let n=-e.long/2,r=e.long/2;t.of(me);for(let n of e.cab?[-e.long/2+3.4,e.long/2-4]:[-6.2,6.2]){t.box([-1.1,.28,n-1.5],[1.1,.62,n+1.5]);for(let e of[n-1.05,n+1.05])for(let n of[-.7535,.7535])t.bar([[n-.065,.425,e],[n+.065,.425,e]],.425,18)}t.box([-1.25,.34,-3.2],[1.25,.98,2.8]);let i=e.profile[0];t.quad([-i[0],i[1],n],[i[0],i[1],n],[i[0],i[1],r-.7],[-i[0],i[1],r-.7]);let a=n=>{let[r,i]=[1.3,3.35],[a,o]=[.82,3];t.of(O),t.quad([a,e.floor-.1,n],[r,e.floor-.4,n],[r,i,n],[a,o,n]),t.quad([-r,e.floor-.4,n],[-a,e.floor-.1,n],[-a,o,n],[-r,i,n]),t.quad([a,o,n],[r,i,n],[-r,i,n],[-a,o,n]),t.of({...O,inside:1});let s=Math.sign(n)*.12;t.quad([a,e.floor-.1,n],[a,o,n],[a,o,n+s],[a,e.floor-.1,n+s]),t.quad([-a,e.floor-.1,n],[-a,o,n],[-a,o,n+s],[-a,e.floor-.1,n+s]),t.quad([-a,o,n],[a,o,n],[a,o,n+s],[-a,o,n+s])};a(n),e.cab||a(r)}function Ce(e,t){let n=[...new Set([...j(e),1.12,1.38,1.7,2.96,3.02,3.24])].sort((e,t)=>e-t),r=[-1,-.92,-.78,-.56,-.44,-.22,0,.22,.44,.56,.78,.92,1],i=(t,n,r=0)=>[t*k(e.profile,n),n,_e(e,n,t)+r],a=(e,n,r,a,o,s=!1)=>{let[c,l]=[Math.min(n,r),Math.max(n,r)];t.of(e),t.quad(i(l,a,.012),i(c,a,.012),i(c,o,.012),i(l,o,.012),s?[[0,0],[1,0],[1,1],[0,1]]:void 0)};for(let a=1;a<n.length;a++)for(let o=1;o<r.length;o++){let[s,c,l,u]=[n[a-1],n[a],r[o-1],r[o]],d=s>=1.69&&s<3.3&&Math.max(Math.abs(l),Math.abs(u))<.97;t.of(d?e.mask:s>3.3?e.high:e.face),t.quad(i(u,s),i(l,s),i(l,c),i(u,c))}let o=(n,r,a,o,s)=>{let c=k(e.profile,a);t.of(n);let l=e=>{let t=e/12*Math.PI*2;return i(r+Math.cos(t)*o/c,a+Math.sin(t)*o,s)};for(let e=0;e<12;e++)t.tri(i(r,a,s),l(e),l(e+1))};for(let n of[-1,1])a(e.mask,n*.52,n*.93,1.13,1.36),o({colour:[.8,.8,.78],rough:.1,glow:2},n*.6,1.245,.07,.02),o({colour:[.8,.8,.78],rough:.1,glow:2},n*.725,1.245,.07,.02),o({colour:[.25,.02,.02],rough:.15,glow:3},n*.85,1.245,.065,.02),t.of(O).bar([i(n*.08,1.76,.03),i(n*.5,1.84,.035)],.012,4),t.of(e.pole).bar([i(n*.7,1.46,0),i(n*.7,1.46,.05),i(n*.88,1.46,.05),i(n*.88,1.46,0)],.012,4);a(ge,-.5,.5,3.02,3.23,!0),t.of(me).box([-.2,.62,e.long/2-.5],[.2,.92,e.long/2+.28]),t.of(e.face).box([-1.2,.28,e.long/2-.75],[1.2,.5,e.long/2-.35])}function we(e,t){let n=(e.doors[0]+e.doors[1])/2,[r,i]=[e.glass[1]-.24,e.glass[1]-.02],a=t=>k(e.profile,t)+.003,o=A(e).filter(e=>e.kind===`window`).sort((e,t)=>Math.abs(e.from+e.to-2*n)-Math.abs(t.from+t.to-2*n))[0],s=Math.min(.72,(o.to-o.from)/2-.05),[c,l]=[(o.from+o.to)/2-s,(o.from+o.to)/2+s],u=[[0,0],[1,0],[1,1],[0,1]];t.of(ge),t.quad([a(r),r,l],[a(r),r,c],[a(i),i,c],[a(i),i,l],u),t.quad([-a(r),r,c],[-a(r),r,l],[-a(i),i,l],[-a(i),i,c],u)}function*Te(e){let[t,n]=[new C,new C];return ye(e,t,n),yield,be(e,t,n),yield*t.mirroring(),Se(e,t),yield,oe(e,t),yield,we(e,t),e.cab&&Ce(e,t),yield*n.mirroring(),{body:yield*t.building(),panes:yield*n.building()}}var Ee=e=>g(Te(e)),M=()=>({x:0,y:0,z:0,dx:0,dy:0,dz:-1,lean:0}),De=class{data;length;last;constructor(e){this.data=e,this.last=e.length/4-1,this.length=this.last*4}read(e,t){let{data:n,last:r}=this,i=Math.min(Math.max(e,0),this.length-.001),a=i/4,o=Math.min(Math.floor(a),r-1),s=a-o,c=Math.max(o-1,0)*4,l=o*4,u=l+4,d=Math.min(o+2,r)*4,f=s*s,p=f*s,m=-.5*p+f-.5*s,h=1.5*p-2.5*f+1,g=-1.5*p+2*f+.5*s,_=.5*p-.5*f,v=-1.5*f+2*s-.5,y=4.5*f-5*s,b=-4.5*f+4*s+.5,x=1.5*f-s,S=n[c]*m+n[l]*h+n[u]*g+n[d]*_,C=n[c+1]*m+n[l+1]*h+n[u+1]*g+n[d+1]*_,ee=n[c+2]*m+n[l+2]*h+n[u+2]*g+n[d+2]*_,w=n[c]*v+n[l]*y+n[u]*b+n[d]*x,T=n[c+1]*v+n[l+1]*y+n[u+1]*b+n[d+1]*x,te=n[c+2]*v+n[l+2]*y+n[u+2]*b+n[d+2]*x,E=Math.hypot(w,T,te)||1,D=e-i;return t.dx=w/E,t.dy=T/E,t.dz=te/E,t.x=S+t.dx*D,t.y=C+t.dy*D,t.z=ee+t.dz*D,t.lean=n[l+3]*(1-s)+n[u+3]*s,t}nearest(e,t){let{data:n,last:r}=this,i={at:0,off:1/0,right:!0};for(let a=0;a<r;a++){let[r,o,s,c]=[n[a*4],n[a*4+2],n[a*4+4],n[a*4+6]],[l,u]=[s-r,c-o],d=Math.min(Math.max(((e-r)*l+(t-o)*u)/(l*l+u*u||1),0),1),[f,p]=[e-r-l*d,t-o-u*d],m=Math.hypot(f,p);m<i.off&&(i={at:(a+d)*4,off:m,right:f*-u+p*l>0})}return i}},Oe=19.1,ke=18.2,Ae=15.5;function N(e){let t=t=>({look:`s-head`,at:e+t*24.6,long:18.11,front:t>0?ke/2-4.2:ke/2,back:t>0?-9.1:-4.8999999999999995,turned:t<0}),n=t=>({look:`s-middle`,at:e+t*Ae/2,long:15.41,front:Ae/2,back:-7.75,turned:t<0});return[t(1),n(1),n(-1),t(-1)]}var je=Array.from({length:6},(e,t)=>({look:t===0||t===5?`u-head`:`u-middle`,at:(2.5-t)*19.19,long:Oe,front:6.2,back:-6.2,turned:t>2})),Me=67.4,Ne=[...N(Me),...N(0),...N(-67.4)],Pe=[...N(Me/2),...N(-33.7)],Fe=e=>e<120?je:e>150?Ne:Pe,[P,F]=[M(),M()];function Ie(e,t,n,r){e.read(t+n.at+n.front,P),e.read(t+n.at+n.back,F);let i=n.front-n.back,a=-n.back/i,[o,s,c]=[P.x-F.x,P.y-F.y,P.z-F.z],l=Math.hypot(o,s,c);return r.x=F.x+o*a,r.y=F.y+s*a,r.z=F.z+c*a,r.fx=o/l,r.fy=s/l,r.fz=c/l,r.steer=0,r.lean=-(P.lean+F.lean)/2,r}var Le=e=>[16,8,0].map(t=>{let n=(e>>t&255)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4}),I=(e,t=.28)=>({colour:Le(e),rough:t}),L=(e,t=.5,n={})=>({colour:Le(e),rough:t,inside:1,...n}),Re={profile:[[1.36,.42],[1.44,.62],[1.45,1.2],[1.45,1.78],[1.41,2.62],[1.35,2.95],[1.2,3.22],[.85,3.44],[0,3.55]],floor:1.04,ceiling:3.12,glass:[1.78,2.72],doors:[6.2,0,-6.2],wide:1.4,lean:.55,sweep:.34,low:I(2774152),band:I(0xced2d5),high:I(0xced2d5),leaf:I(2774152),face:I(2774152),mask:I(723982,.08),inner:L(0xd8d6cf,.55),seat:L(3430540,.92,{grain:4}),ground:L(5988454,.6,{grain:3}),pole:L(0xc9ccce,.25,{metal:1})},ze={profile:[[1.4,.42],[1.5,.6],[1.51,1.15],[1.51,1.86],[1.47,2.72],[1.41,3.02],[1.22,3.36],[.8,3.62],[0,3.74]],floor:1,ceiling:3.16,glass:[1.86,2.84],wide:1.3,lean:.62,sweep:.42,low:I(0xb3110f),band:I(0xb3110f),high:I(0xb3110f),leaf:I(0xd2d5d4),face:I(0xb3110f),mask:I(723982,.08),inner:L(0xd5d7d6,.55),seat:L(3822468,.92,{grain:4}),ground:L(6448746,.6,{grain:3}),pole:L(0xc9ccce,.25,{metal:1})},Be={"u-head":{...Re,long:Oe,cab:1.9,doors:[5.2,0,-6.2]},"u-middle":{...Re,long:Oe,cab:0},"s-head":{...ze,long:ke-.09,cab:2.1,doors:[4.6,-.6,-5.9]},"s-middle":{...ze,long:Ae-.09,cab:0,doors:[4.9,0,-4.9]}},R={value:new e(1,1,1)},z={value:0},B=`
uniform vec3 uRoofTint;
uniform float uStreet;
vec3 roofBack(float y, float up) {
	float deep = (uToRoom * vec4(0.0, uStreet, 0.0, 1.0)).y - y;
	float steep = max(0.5, (deep - 0.6 * up) / 3.2), angle = atan(steep);
	float upright = 1.0 - (angle + 0.5 * sin(2.0 * angle)) / 1.5708;
	float open = mix(upright, 1.0 / (1.0 + steep * steep), max(up, 0.0)) * smoothstep(-0.9, -0.2, up);
	return 1.0 / mix(1.0 / (uRoofed * uRoofTint), vec3(1.0), open);
}
`,Ve=`float roofed = 1.0 / mix(1.0 / uRoofed, 1.0, roomDown);`;function He(e){let{fragmentShader:t}=e;if(!t.includes(Ve))throw Error(`the rooms have changed their roof`);Object.assign(e.uniforms,{uRoofTint:R,uStreet:z}),e.fragmentShader=t.replace(`void main() {`,`${B}\nvoid main() {`).replace(Ve,`vec3 roofed = 1.0 / mix(1.0 / roofBack(vRoom.y, roomNormal.y), vec3(1.0), roomDown);`)}function Ue(e,{r:t,g:n,b:r},i=0){let a=.21*t+.72*n+.07*r,o=t=>e?a/Math.max(t,a*.2):1;return R.value.set(o(t),o(n),o(r)),z.value=i,e?1/Math.max(a,.3):1}var We=`
varying vec3 vRoom;
uniform mat4 uToRoom;
uniform mat3 uTurnRoom;
uniform vec3 uRoomEye, uGridMin, uGridSize, uMirrorAt, uRoomLow, uRoomHigh;
uniform highp sampler3D tRoomLight;
uniform float uCell, uRoofed, uMirrorKey, uMirrored;

void gridAt(vec3 at, out vec4 r, out vec4 g, out vec4 b) {
	vec3 c = clamp((at - uGridMin) / uCell, vec3(0.5), uGridSize - 0.5);
	vec3 size = vec3(uGridSize.xy, uGridSize.z * 3.0);
	r = textureLod(tRoomLight, c / size, 0.0);
	g = textureLod(tRoomLight, (c + vec3(0.0, 0.0, uGridSize.z)) / size, 0.0);
	b = textureLod(tRoomLight, (c + vec3(0.0, 0.0, uGridSize.z * 2.0)) / size, 0.0);
}
 
float leaning(vec4 v, vec3 n) {
	float size = length(v.yzw);
	if (size < 1e-7) return v.x;
	float share = min(size / max(v.x, 1e-7), 0.99);
	float q = 0.5 + 0.5 * dot(v.yzw / size, n);
	float p = 1.0 + 2.0 * share, a = (1.0 - share) / (1.0 + share);
	return v.x * (a + (1.0 - a) * (p + 1.0) * pow(max(q, 1e-4), p));
}
 
vec3 lightAt(vec3 at, vec3 n) {
	vec4 r, g, b;
	
	gridAt(at + n * uCell * 0.55, r, g, b);
	return vec3(leaning(r, n), leaning(g, n), leaning(b, n));
}
 
vec3 boxed(vec3 at, vec3 way) {
	vec3 w = mix(vec3(1e-4), way, step(1e-4, abs(way)));
	vec3 far3 = max((uRoomLow - at) / w, (uRoomHigh - at) / w);
	return at + way * max(min(far3.x, min(far3.y, far3.z)), 0.0) - uMirrorAt;
}
`,Ge=`
#if defined( RE_IndirectDiffuse )
	vec3 roomNormal = normalize(uTurnRoom * (vec4(geometryNormal, 0.0) * viewMatrix).xyz);
	vec3 roomLit = lightAt(vRoom, roomNormal);
	
	
	vec3 roomFlat = cross(dFdx(vRoom), dFdy(vRoom));
	roomFlat *= sign(dot(roomFlat, roomNormal)) * inversesqrt(max(dot(roomFlat, roomFlat), 1e-20));
	float roomDown = smoothstep(0.985, 0.997, -roomFlat.y);
	
	float roofed = 1.0 / mix(1.0 / uRoofed, 1.0, roomDown);
	
	irradiance = roomLit * PI * roofed;
#endif
#if defined( RE_IndirectSpecular )
	{
		vec3 roomWay = normalize(uTurnRoom * (vec4(reflect(-geometryViewDir, geometryNormal), 0.0) * viewMatrix).xyz);
		vec3 seenLight = lightAt(vRoom, roomWay);
		#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
			
			float here = dot(roomLit, vec3(0.21, 0.72, 0.07));
			float scale = clamp(sqrt(here / max(uMirrorKey, 1e-6)), 0.35, 1.6);
			vec3 way = boxed(vRoom, roomWay);
			radiance = mix(seenLight, textureLod(envMap, way, roughnessToMip(material.roughness)).rgb * scale,
				uMirrored) * roofed;
			#ifdef USE_CLEARCOAT
				vec3 coatWay = normalize(uTurnRoom * (vec4(reflect(-geometryViewDir, geometryClearcoatNormal), 0.0) * viewMatrix).xyz);
				clearcoatRadiance = mix(seenLight, textureLod(envMap, boxed(vRoom, coatWay),
					roughnessToMip(material.clearcoatRoughness)).rgb * scale, uMirrored) * roofed;
			#endif
		#else
			radiance = seenLight * roofed;
			#ifdef USE_CLEARCOAT
				clearcoatRadiance = seenLight * roofed;
			#endif
		#endif
	}
#endif
`,Ke=`
uniform vec3 uOutSky, uOutLand;
vec3 outside(vec3 way) {
	vec3 low = mix(uOutLand, uOutLand * 1.5, smoothstep(-0.25, 0.0, way.y));
	return mix(low, uOutSky * (1.0 - 0.25 * max(way.y, 0.0)), smoothstep(0.0, 0.22, way.y));
}
`,qe=class{points;from;length;per;constructor(e,t,n,r=100){this.points=e,this.from=t,this.length=n,this.per=r}pairs(){let{points:e,from:t,per:n}=this;return Array.from({length:this.length},(r,i)=>[e[(t+i)*2]/n,e[(t+i)*2+1]/n])}hold(e,t){let{points:n,per:r}=this,i=this.from*2,a=i+this.length*2,o=!1,s=a-2,c=n[s+1]/r;for(let l=i;l<a;l+=2){let i=n[l+1]/r;if(i>t!=c>t){let a=n[l]/r;e<(n[s]/r-a)*(t-i)/(c-i)+a&&(o=!o)}c=i,s=l}return o}},Je=class{i;base;bottom;top;corners;holes;walls;kept;rests=!1;constructor(e,t,n,r,i){this.i=e,this.base=t,this.bottom=n,this.top=r,this.corners=i}get ring(){if(this.kept)return this.kept;let e=this.corners.pairs();return this.rests||(this.kept=e),e}set ring(e){this.corners=new qe(Float64Array.from(e.flat()),0,e.length,1),this.kept=this.rests?void 0:e}rest(){this.rests=!0,this.kept=void 0}has(e,t){return this.corners.hold(e,t)}};function Ye(e){for(let t of e)t instanceof Je&&t.rest()}var Xe=(e,t,n)=>e instanceof Je?e.has(t,n):V(e.ring,t,n),Ze=new WeakMap,Qe=e=>Ze.get(e),$e=new WeakMap;function et(e){let t=$e.get(e);return t||$e.set(e,t=[]),t}function tt(e){let{info:t,rings:n,points:r}=e,i=[],a=0;for(let e=0;e<n.length;){let o=n[e],[s,...c]=n.subarray(e+2,e+2+n[e+1]),[l,u,,d]=t.subarray(o*6,o*6+4),f=new Je(o,l,u,d,new qe(r,a,s));a+=s,c.length&&(f.holes=c.map(e=>new qe(r,(a+=e)-e,e).pairs())),i.push(f),e+=3+c.length}return Ze.set(i,e),i}function V(e,t,n){let r=!1;for(let i=0,a=e.length-1;i<e.length;a=i++){let[o,s]=e[i],[c,l]=e[a];s>n!=l>n&&t<(c-o)*(n-s)/(l-s)+o&&(r=!r)}return r}var H=32,nt=(e,t)=>(e+32768)*65536+t+32768,U=e=>e.bottom<2,rt=class{list;cells=new Map;hung;known=0;constructor(e){this.list=e,this.hung=et(e),this.put(e)}put(e){for(let t of e){let[e,n,r,i]=[1/0,-1/0,1/0,-1/0];for(let[a,o]of t.ring)e=Math.min(e,a),n=Math.max(n,a),r=Math.min(r,o),i=Math.max(i,o);let a={o:t,west:e,east:n,north:r,south:i};for(let t=Math.floor(e/H);t<=Math.floor(n/H);t++)for(let e=Math.floor(r/H);e<=Math.floor(i/H);e++){let n=nt(t,e),r=this.cells.get(n);r?r.push(a):this.cells.set(n,[a])}}}at(e,t){let n=[];return this.each(e,t,e=>void n.push(e)),n}each(e,t,n){this.known<this.hung.length&&(this.put(this.hung.slice(this.known)),this.known=this.hung.length);let r=this.cells.get(nt(Math.floor(e/H),Math.floor(t/H)));if(!r)return!1;for(let{o:i,west:a,east:o,north:s,south:c}of r)if(e>=a&&e<=o&&t>=s&&t<=c&&Xe(i,e,t)&&n(i))return!0;return!1}roof(e,t){let n=this.at(e,t);return n.length?Math.max(...n.map(e=>e.base+e.top)):null}blocks(e,t,n=.35){return this.each(e,t,U)||this.each(e+n,t,U)||this.each(e-n,t,U)||this.each(e,t+n,U)||this.each(e,t-n,U)}},it=`
 
float insideOf(vec2 at, vec2 size, float head) {
	float side = size.x * 0.5 - abs(at.x);
	if (head < 0.5) return min(side, min(at.y, size.y - at.y));
	float spring = head < 1.5 ? size.y - size.x * 0.5 : size.y - size.x * 0.866;
	float arch = head < 1.5
		? size.x * 0.5 - length(vec2(at.x, at.y - spring))
		: size.x - length(vec2(abs(at.x) + size.x * 0.5, at.y - spring));
	return min(at.y > spring ? arch : side, at.y);
}
float glassHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
 
float between(float at, float every, float thick, float blur) {
	float d = abs(fract(at / every + 0.5) - 0.5) * every;
	float w = thick * 0.5, soft = max(blur, 1e-4);
	return mix(smoothstep(w - soft * 0.5, w + soft * 0.5, d), 1.0 - thick / every,
		smoothstep(every * 0.3, every, blur));
}
`,at=`
vec3 glassOf(vec2 at, vec2 size, float kind, float id, float blur) {
	#ifdef ROOM_GLASS
	return roomGlass(at, size, id, blur);
	#else
	if (kind < 0.5) {
		vec2 pane = vec2(0.24, 0.32);
		float tone = 0.88 + 0.24 * glassHash(floor(at / pane) + id * 7.0);
		tone = mix(tone, 1.0, smoothstep(0.1, 0.4, blur));
		return vec3(tone * between(at.x, pane.x, 0.012, blur) * between(at.y, pane.y, 0.012, blur) * 1.09);
	}
	if (kind < 1.5) {
		const float D = 0.12;
		vec2 p = at / D;
		p.x += mod(floor(p.y), 2.0) * 0.5;
		float d = length(fract(p) - 0.5);
		float ring = 0.75 + 0.5 * smoothstep(0.12, 0.42, d) - 0.45 * smoothstep(0.45, 0.5, d);
		float tone = 0.85 + 0.3 * glassHash(floor(p) + id);
		return vec3(mix(ring * tone, 1.0, smoothstep(0.05, 0.16, blur)) * between(at.y, 0.72, 0.03, blur) * 1.04);
	}
	vec2 cell = vec2(0.13, 0.17);
	vec2 p = at / cell;
	p.x += 0.35 * sin(p.y * 1.7 + id);
	float pick = glassHash(floor(p) + id * 13.0);
	vec3 tone = pick < 0.3 ? vec3(0.35, 0.7, 2.6) : pick < 0.55 ? vec3(2.5, 0.35, 0.3)
		: pick < 0.75 ? vec3(1.6, 1.3, 0.35) : pick < 0.88 ? vec3(0.4, 1.7, 0.7) : vec3(1.5, 1.5, 1.3);
	tone *= 0.8 + 0.4 * glassHash(floor(p) - id);
	float lead = between(p.x * cell.x + cell.x * 0.5, cell.x, 0.014, blur)
		* between(p.y * cell.y + cell.y * 0.5, cell.y, 0.014, blur);
	return mix(tone * lead, vec3(0.92), smoothstep(0.06, 0.3, blur));
	#endif
}
 
float mullions(float x, float wide, float lights, float blur) {
	if (lights < 1.5) return 1.0;
	float every = wide / lights;
	return abs(x) > wide * 0.5 - every * 0.5 ? 1.0
		: between(x + wide * 0.5, every, 0.13, blur);
}
`,ot=`
uniform int uSunCount, uPillarCount;
 
uniform vec4 uSunWindow[112];
uniform vec4 uPillar[40];
uniform vec3 uSunWay, uSunLight;
uniform float uDust;
 
vec3 crossing(vec3 at, vec4 a, vec4 b) {
	vec3 out3 = vec3(b.x, 0.0, b.y);
	float far = dot(a.xyz - at, out3) / dot(uSunWay, out3);
	vec3 q = at + uSunWay * far - a.xyz;
	return vec3(q.x * b.y - q.z * b.x, q.y, far);
}
 
vec3 sunIn(vec3 at) {
	vec3 sum = vec3(0.0);
	for (int i = 0; i < uSunCount; i++) {
		vec4 a = uSunWindow[i * 4], b = uSunWindow[i * 4 + 1];
		vec4 c = uSunWindow[i * 4 + 2], d = uSunWindow[i * 4 + 3];
		vec3 q = crossing(at, a, b);
		if (q.z < 0.0) continue;
		
		float soft = q.z * 0.0047 + 0.003;
		float open = smoothstep(-soft, soft, insideOf(q.xy, vec2(b.z, c.w), a.w));
		if (open <= 0.0) continue;
		sum += open * c.rgb * (1.0 - d.w) * mullions(q.x, b.z, d.z, soft * 2.0)
			
			* glassOf(q.xy, vec2(b.z, c.w), d.x, d.y, soft * 2.0 + q.z * 0.014);
	}
	if (dot(sum, vec3(1.0)) <= 0.0) return sum;
	for (int i = 0; i < uPillarCount; i++) {
		vec4 p = uPillar[i];
		vec2 way = uSunWay.xz, to = p.xy - at.xz;
		float along = dot(to, way) / dot(way, way);
		if (along <= 0.0 || at.y + uSunWay.y * along > p.w) continue;
		float past = length(to - way * along) - p.z;
		
		if (length(to) < p.z + 0.12) continue;
		float soft = along * 0.0047 + 0.003;
		sum *= smoothstep(-soft, soft, past);
	}
	return sum;
}
 
vec3 shafts(vec3 eye, vec3 to) {
	vec3 sum = vec3(0.0);
	float far = distance(eye, to);
	for (int i = 0; i < uSunCount; i++) {
		vec4 a = uSunWindow[i * 4], b = uSunWindow[i * 4 + 1], c = uSunWindow[i * 4 + 2];
		vec3 p = crossing(eye, a, b), q = crossing(to, a, b);
		vec3 step3 = q - p;
		step3 = mix(vec3(1e-5), step3, step(1e-5, abs(step3)));
		vec3 low = (vec3(-b.z * 0.5, 0.0, 0.0) - p) / step3;
		vec3 high = (vec3(b.z * 0.5, c.w, 1e4) - p) / step3;
		vec3 near3 = min(low, high), far3 = max(low, high);
		float from = max(max(near3.x, near3.y), max(near3.z, 0.0));
		float until = min(min(far3.x, far3.y), min(far3.z, 1.0));
		if (until > from) sum += (until - from) * far * c.rgb;
	}
	float facing = dot((to - eye) / max(far, 1e-3), uSunWay);
	
	float phase = 0.0796 * 0.64 / pow(1.36 - 1.2 * facing, 1.5) + 0.03;
	return sum * uSunLight * uDust * phase;
}
`,st=()=>({uToRoom:{value:new p},uTurnRoom:{value:new s},uRoomEye:{value:new e},uGridMin:{value:new e},uGridSize:{value:new e(1,1,1)},uRoomLow:{value:new e},uRoomHigh:{value:new e},uMirrorAt:{value:new e},uMirrorKey:{value:1},uMirrored:{value:0},tRoomLight:{value:null},uCell:{value:1},uRoofed:{value:1},uSunCount:{value:0},uSunWindow:{value:Array.from({length:112},()=>new o)},uPillarCount:{value:0},uPillar:{value:Array.from({length:40},()=>new o)},uSunWay:{value:new e(0,1,0)},uSunLight:{value:new c},uDust:{value:.0035},uOutSky:{value:new c},uOutLand:{value:new c},uLamps:{value:0},uCandles:{value:0}}),ct={flat:0,round:1,point:2},lt={clear:0,crown:1,stained:2},ut=()=>({sky:new c,land:new c,sun:new c,dir:new e(0,1,0),lux:1e-4}),dt=e=>1e-4*160**Math.min(Math.max(e,0),1);function ft(e,t,n){let r=e.lid;n.sky.copy(h.uFill.value).lerp(h.uGrey.value,r);let i=t.flash*1.6;return n.sky.r+=i*.72,n.sky.g+=i*.84,n.sky.b+=i,n.land.copy(h.uBounce.value),n.sun.copy(e.sun.color).multiplyScalar(e.sun.intensity),n.dir.copy(e.dir),n.lux=dt(t.night),n}var W=new e,G=new Float64Array(29),K=new Int32Array(29);function pt(e,t,n,r){W.copy(r.dir).transformDirection(t.toRoom),e.uSunWay.value.copy(W),e.uSunLight.value.copy(r.sun),e.uOutSky.value.copy(r.sky),e.uOutLand.value.copy(r.land);let i=0;if(W.y>.01&&r.sun.r+r.sun.g>.002)for(let e=0;e<n.length;e++){let{out:t,w:r,h:a}=n[e],o=t[0]*W.x+t[1]*W.z;if(o<=.03)continue;let s=o*r*a,c=Math.min(i,28);for(;c>0&&G[c-1]<s;)G[c]=G[c-1],K[c]=K[c-1],c--;G[c]=s,K[c]=e,i=Math.min(i+1,28)}e.uSunCount.value=i;for(let t=0;t<i;t++){let r=K[t],i=n[r],a=e.uSunWindow.value;a[t*4].set(...i.at,ct[i.head]),a[t*4+1].set(i.out[0],i.out[1],i.w,0),a[t*4+2].set(...i.tint,i.h),a[t*4+3].set(lt[i.glass??`clear`],r,i.lights??1,i.veil??.1)}}function mt({w:e,h:t,head:n},r=10){let i=e/2;if(n===`flat`)return[[-i,0],[i,0],[i,t],[-i,t]];let a=[],o=n===`round`?t-i:t-e*.866;for(let t=0;t<=r;t++){let s=t/r*(n===`round`?Math.PI/2:Math.PI/3);n===`round`?a.push([Math.cos(s)*i,o+Math.sin(s)*i]):a.push([Math.cos(s)*e-i,o+Math.sin(s)*e])}let s=a.slice(0,-1).reverse();return[[-i,0],[i,0],...a,...s.map(([e,t])=>[-e,t])]}var ht=e=>`tint`in e?e.tint:[1,1,1];function gt(e,t=0){let r=[],a=[],o=[],s=[],c=[],u=[],d=[];e.forEach((e,i)=>{let f=r.length/3,p=mt(e),m=`tint`in e?[lt[e.glass??`clear`],i,e.lights??1,e.veil??.1]:[-1,i,1,0];for(let[n,i]of p)r.push(e.at[0]+e.out[1]*n+e.out[0]*t,e.at[1]+i,e.at[2]-e.out[0]*n+e.out[1]*t),a.push(n,i),o.push(e.w,e.h,ct[e.head],0),s.push(...m),c.push(...ht(e)),u.push(e.out[0],0,e.out[1]);for(let[e,t,r]of l.triangulateShape(p.map(e=>new n(...e)),[]))d.push(f+e,f+r,f+t)});let f=new i,p=(e,t,n)=>f.setAttribute(e,new m(new Float32Array(t),n));return p(`position`,r,3),p(`aPane`,a,2),p(`aSize`,o,4),p(`aKind`,s,4),p(`aTint`,c,3),p(`aOut`,u,3),f.setIndex(d),f}var _t=class{pos=[];uv=[];index=[];face(e,t,n){let r=this.pos.length/3;for(let t of e)this.pos.push(...t);for(let e of t)this.uv.push(...e);if(n)for(let[e,t,i]of n)this.index.push(r+e,r+t,r+i);else for(let t=2;t<e.length;t++)this.index.push(r,r+t-1,r+t);return this}geometry(){let e=new i;return e.setAttribute(`position`,new m(new Float32Array(this.pos),3)),e.setAttribute(`uv`,new m(new Float32Array(this.uv),2)),e.setIndex(this.index),e.computeVertexNormals(),e}},vt=([e,t,n],[r,i,a])=>new d(r,i,a).translate(e,t+i/2,n);function yt(e){let t=e.map(e=>e.index?e.toNonIndexed():e),n=_(t);if(!n)throw Error(`the pieces have different attributes`);for(let n of[...e,...t])n.dispose();return n}function bt(e,t){let[n,r]=[Math.sin(t*Math.PI/180),Math.cos(t*Math.PI/180)],i=([e,t])=>[e*r+t*n,t*r-e*n];return{way:i,at:([t,n])=>i([t-e[0],n-e[1]]),back:([t,i])=>[e[0]+t*r-i*n,e[1]+t*n+i*r]}}var xt=e=>e.map(e=>new n(...e));function St(e,t,n,r,i=!0){for(let{ring:a,holes:o}of t){let t=[a,...o].map(e=>e.map(n.at)),s=l.triangulateShape(xt(t[0]),t.slice(1).map(xt)),c=t.flat(),u=s.map(([e,t,n])=>{let[r,a,o]=[c[e],c[t],c[n]];return(a[0]-r[0])*(o[1]-r[1])-(a[1]-r[1])*(o[0]-r[0])<0===i?[e,t,n]:[e,n,t]});e.face(c.map(([e,t])=>[e,r,t]),c.map(([e,t])=>[e,-t]),u)}return e}function q(e,t,n,r,i,a=0){let o=a+Math.hypot(n[0]-t[0],n[1]-t[1]);e.face([[t[0],r[0],t[1]],[n[0],r[1],n[1]],[n[0],i[1],n[1]],[t[0],i[0],t[1]]],[[a,r[0]],[o,r[1]],[o,i[1]],[a,i[0]]])}var Ct=e=>l.area(xt(e));function wt(e,t,n){let r=[];for(let i of[e.area.ring,...e.area.holes]){let a=i.map(n.at),o=i===e.area.ring;Ct(a)>0!==o&&a.reverse();let s=0;a.forEach((i,o)=>{let c=a[(o+1)%a.length],l=Math.hypot(c[0]-i[0],c[1]-i[1]),u=Math.max(1,Math.round(l));for(let a=0;a<u;a++){let o=e=>[i[0]+(c[0]-i[0])*e,i[1]+(c[1]-i[1])*e],[d,f,p]=[o(a/u),o((a+1)/u),o((a+.5)/u)],m=[p[0]+(c[1]-i[1])/l*.12,p[1]-(c[0]-i[0])/l*.12],h=n.back(m),g=t.find(e=>V(e.area.ring,...h)&&!e.area.holes.some(e=>V(e,...h)));g&&g.high>=e.high-.02||r.push({a:d,b:f,along:s+a*l/u,low:g?.high??0,high:e.high})}s+=l})}return r}function J(e,t,n){let[r,i]=[t.at([e.low[0],e.low[2]]),t.at([e.high[0],e.high[2]])],a=Math.hypot(i[0]-r[0],i[1]-r[1]),o=[(i[0]-r[0])/a,(i[1]-r[1])/a];return{at:(e,t)=>[r[0]+o[0]*e-o[1]*t,r[1]+o[1]*e+o[0]*t],up:o,run:a,slope:(e.high[1]-e.low[1])/a,low:e.low[1]-n,high:e.high[1]-n}}function Tt(e,t,n,r){let i=[e];for(let e of t){let{at:t,up:a}=J(e,n,r),o=t(0,0),s=([e,t])=>{let[n,r]=[e-o[0],t-o[1]];return[n*a[0]+r*a[1],r*a[0]-n*a[1]]},c=e.wide/2-.02;i=i.flatMap(t=>{let[n,r]=[s(t.a),s(t.b)],[i,a]=[0,1];for(let[o,s,l]of[[0,-.3,e.closes+.05],[1,-c,c]]){let e=r[o]-n[o];if(Math.abs(e)<1e-6){if(n[o]<=s||n[o]>=l)return[t];continue}let[c,u]=[(s-n[o])/e,(l-n[o])/e];[i,a]=[Math.max(i,Math.min(c,u)),Math.min(a,Math.max(c,u))]}if(a-i<1e-4)return[t];let[o,l]=[t.b[0]-t.a[0],t.b[1]-t.a[1]],u=Math.hypot(o,l),d=e=>[t.a[0]+o*e,t.a[1]+l*e],f=[];return i>.01&&f.push({...t,b:d(i)}),a<.99&&f.push({...t,a:d(a),along:t.along+u*a}),f})}return i}var Et=2.35,Dt=.7;function Ot(e,t,n,r,i,[a,o]){let[s,c]=[i+.012,o+Dt],l=(t,n,r)=>q(e,t,n,[r,r],[c,c]);l(t(n-.012,-s),t(r+.02,-s),o-.03),l(t(r+.02,s),t(n-.012,s),o-.03),l(t(n-.012,s),t(n-.012,-s),a)}function kt(e,t,n,r,i){let{at:a,slope:o,low:s}=t,c=Math.max(1,Math.round(n.closes/.4)),l=e=>Math.max(s+o*e-.3,s-.02),u=s+r+.01;for(let t of[-1,1])for(let r=0;r<c;r++){let[o,s]=[n.closes*r/c,n.closes*(r+1)/c],d=t*n.wide/2;i(a((o+s)/2,d+t*.15))||(t<0?q(e,a(o,d),a(s,d),[l(o),l(s)],[u,u],o):q(e,a(s,d),a(o,d),[l(s),l(o)],[u,u],o))}}function At(e,t,n,r,i=()=>!0){let a=J(e,t,n),{at:o,run:s,slope:c,low:l,high:u}=a,d=new _t;kt(d,a,e,r,i);let f=e.wide/2,p=e=>l+c*e,m=e=>Math.min(p(e)+Et,u),h=(t,n)=>t>e.hole-.01?u:m(n),g=[...new Set([e.opens,e.closes,e.hole,s])].sort((e,t)=>e-t);for(let t=1;t<g.length;t++){let[n,i]=[g[t-1],g[t]];if(i-n<.01)continue;let a=e=>Math.max(p(e)-.3,l+r-.01);if(h(n,i)>a(i)+.01){let[e,t,r]=[a(n),a(i),Math.max(h(n,n),a(n))];q(d,o(n,-f),o(i,-f),[e,t],[r,h(n,i)],n),q(d,o(i,f),o(n,f),[t,e],[h(n,i),r],n)}if(n>=e.hole-.01)continue;let[s,c,u,_]=[o(n,-f),o(i,-f),o(i,f),o(n,f)],[v,y]=[Math.max(m(n),l+r),Math.max(m(i),l+r)];d.face([[s[0],v,s[1]],[c[0],y,c[1]],[u[0],y,u[1]],[_[0],v,_[1]]],[[-f,n],[-f,i],[f,i],[f,n]])}let _=m(e.hole)-.02;e.to===`street`?Ot(d,o,e.hole,s,f,[_,u]):q(d,o(e.hole,f),o(e.hole,-f),[_,_],[u,u]),q(d,o(s,-f),o(s,f),[u-.32,u-.32],[u,u]);let v=e=>Math.max(p(e)-.3,l+.004),y=Math.min(.3/c,s);for(let[e,t]of[[0,y],[y,s]]){let[n,r,i,a]=[o(e,-f),o(e,f),o(t,f),o(t,-f)];d.face([[n[0],v(e),n[1]],[r[0],v(e),r[1]],[i[0],v(t),i[1]],[a[0],v(t),a[1]]],[[-f,e],[f,e],[f,t],[-f,t]])}return d.geometry()}function jt({wells:e,turn:t,floor:n}){return e.up.filter(e=>e.to===`street`).map(e=>{let{at:r,up:i,run:a,slope:o,low:s,high:c}=J(e,t,n.y);return{foot:r(0,0),up:i,run:a,high:c,slope:o,hole:Math.min(e.hole,a-1.5),half:e.wide/2,tall:s+e.closes*o,roof:s+Et}})}var Y=e=>e.toFixed(3),Mt=e=>`
float openSky(vec3 at) {
	vec3 way = uSunWay;
	if (way.y < 0.03) return 0.0;
	float sum = 0.0;
	${e.map(e=>`{
		vec2 up = vec2(${Y(e.up[0])}, ${Y(e.up[1])}), left = vec2(-up.y, up.x);
		vec2 from = at.xz - vec2(${Y(e.foot[0])}, ${Y(e.foot[1])});
		float far = max(${Y(e.high)} - at.y, 0.0) / way.y;
		vec2 top = from + way.xz * far, mid = from + way.xz * max(${Y(e.tall)} - at.y, 0.0) / way.y;
		// The sun is a disc: the further up the edge, the softer its shadow.
		float soft = 0.004 + far * 0.0047;
		float along = dot(top, up), aside = max(abs(dot(top, left)), abs(dot(mid, left)));
		sum += smoothstep(-soft, soft, along - ${Y(e.hole)}) * smoothstep(-soft, soft, ${Y(e.run+.4)} - along)
			* smoothstep(-soft, soft, ${Y(e.half)} - aside);
	}`).join(`
`)}
	return min(sum, 1.0);
}
`,Nt=`vec3 roomSun = uSunCount > 0 ? sunIn(vRoom + roomNormal * 0.01) : vec3(0.0);`;function Pt(e,t){let n=e.onBeforeCompile,r=e.customProgramCacheKey();return e.onBeforeCompile=(r,i)=>{if(n.call(e,r,i),!r.fragmentShader.includes(Nt))throw Error(`the rooms have changed their sun`);r.fragmentShader=r.fragmentShader.replace(`void main() {`,`${t}\nvoid main() {`).replace(Nt,`vec3 roomSun = vec3(openSky(vRoom + roomNormal * 0.01));`),He(r)},e.customProgramCacheKey=()=>`${r} roof ${t}`,e}var Ft=`vec3 roomLit = lightAt(vRoom, roomNormal);`,It=`vec3 seenLight = lightAt(vRoom, roomWay);`,Lt=`
uniform float uCandles;
vec3 inShaft(vec3 lit, float up) {
	float over = smoothstep(-0.7, 0.4, vRoom.y - uGridMin.y - uGridSize.y * uCell);
	return mix(lit, vec3(uCandles * ${36 .toFixed(1)} * max(1.0 + 0.75 * up, 0.35)), over);
}
`;function Rt(e){let t=e.onBeforeCompile,n=e.customProgramCacheKey();return e.onBeforeCompile=(n,r)=>{t.call(e,n,r);let{fragmentShader:i}=n;if(!i.includes(Ft))throw Error(`the rooms have changed their light`);let a=i.includes(`uniform float uCandles;`)?Lt.replace(`uniform float uCandles;`,``):Lt;n.fragmentShader=i.replace(`void main() {`,`${a}\nvoid main() {`).replace(Ft,`${Ft} roomLit = inShaft(roomLit, roomNormal.y);`).replace(It,`${It} seenLight = inShaft(seenLight, roomWay.y);`),He(n)},e.customProgramCacheKey=()=>`${n} roof shaft`,e}function zt(e,t){if(e.baking)return e;if(!t.length)return{...e,surface:t=>Rt(e.surface(t))};let n=Mt(t);return{...e,surface:t=>Pt(e.surface(t),n)}}var Bt={soft:92,tubes:84},Vt=`
varying vec3 vNormalAt, vSeen, vColour, vTrack, vAhead;
varying vec4 vStuff;
varying vec2 vUv, vHow;
 
flat varying vec3 vPorts;
`,Ht=`
${We}
${Vt}
uniform float uLux, uKey, uRoom, uTime, uOwn, uOpenAir;
 
uniform vec4 uTrain[6];
 
vec3 toTrack(vec3 v) {
	vec2 a = normalize(vAhead.xz);
	return vec3(v.z * a.x - v.x * a.y, v.y, v.x * a.x + v.z * a.y);
}
float hash1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
 
float inStation(float s) { return max(step(s, vPorts.x), step(vPorts.y, s)); }
 
const vec3 LAMP = vec3(0.95, 1.0, 0.86);
void lampsAt(vec3 p, vec3 n, vec3 seen, float rough, out vec3 soft, out vec3 shine) {
	soft = shine = vec3(0.0);
	float first = floor(p.z / ${24 .toFixed(1)} - 0.5);
	for (int i = 0; i < 3; i++) {
		float k = first + float(i);
		float at = (k + 0.5) * ${24 .toFixed(1)};
		if (at < vPorts.x + 3.0 || at > vPorts.y - 3.0) continue;
		vec3 to = vec3(2.35, 2.5, at) - p;
		float d2 = dot(to, to) + 0.04;
		vec3 way = to / sqrt(d2);
		
		float strong = 90.0 * step(0.05, hash1(k + vPorts.z * 37.0));
		float facing = max(dot(n, way), 0.0);
		soft += LAMP * strong * facing / d2;
		vec3 h = normalize(way + seen);
		float a = max(rough * rough, 0.03), nh = max(dot(n, h), 0.0);
		float q = nh * nh * (a * a - 1.0) + 1.0;
		shine += LAMP * strong * facing / d2 * min(a * a / (3.1416 * q * q), 60.0);
	}
}
 
vec3 portAt(vec3 p, vec3 n, float port) {
	vec3 to = vec3(0.0, 2.6, port) - p;
	float d2 = dot(to, to);
	float d = sqrt(d2);
	float open = 22.0 * abs(to.z) / max(d, 0.1);
	return vec3(uKey) * max(dot(n, to / max(d, 0.1)) + 0.05, 0.0) * open / (d2 + 9.0);
}
 
vec3 trainsAt(vec3 p, vec3 n) {
	vec3 sum = vec3(0.0);
	for (int i = 0; i < 6; i++) {
		vec4 t = uTrain[i];
		if (t.x < 0.0 || abs(t.x - vPorts.z) > 0.1) continue;
		float beside = smoothstep(t.y - 2.0, t.y + 1.0, p.z) * smoothstep(t.z + 2.0, t.z - 1.0, p.z);
		
		float height = exp(-pow((p.y - 1.9) * 0.62, 2.0));
		float bands = 0.72 + 0.28 * sin(p.z * 2.1 - (t.w > 0.0 ? t.z : t.y) * 2.1);
		sum += vec3(1.0, 0.96, 0.88) * beside * height * bands * 26.0 * max(0.25 - 0.75 * n.x * sign(p.x), 0.0);
		vec3 from = vec3(0.0, 1.0, t.w > 0.0 ? t.z : t.y);
		vec3 to = from - p;
		float ahead = -to.z * t.w;
		if (ahead > 0.0) {
			float d2 = dot(to, to) + 1.0, d = sqrt(d2);
			float cone = smoothstep(0.72, 0.985, ahead / d);
			sum += vec3(1.0, 0.95, 0.84) * (700.0 + 9000.0 * cone) * max(dot(n, to / d), 0.0) / d2 * uOwn;
		}
	}
	return sum;
}
 
vec3 darkAt(vec3 n, vec3 trackN, vec3 seen, float rough, out vec3 shine) {
	float in01 = inStation(vTrack.z) * uRoom;
	vec3 sum = vec3(0.0);
	shine = vec3(0.0);
	
	vec3 off = max(uRoomLow - vRoom, vRoom - uRoomHigh);
	bool here = uRoom > 0.5 && max(off.x, max(off.y, off.z)) < 4.0;
	if (here && in01 > 0.0) {
		
		vec3 at = vRoom;
		#ifdef CAR
			
			if (vHow.x < 0.5 && vPorts.z > -1.0) {
				vec3 out3 = uTurnRoom * n;
				at += vec3(out3.x, 0.0, out3.z) * 0.6;
				at.y = max(at.y, 0.75);
			}
		#endif
		float high = at.y - uGridMin.y, top = uGridSize.y * uCell;
		float past = max(smoothstep(-0.7, 0.4, high - top) * (1.0 - uOpenAir), smoothstep(-0.2, -1.2, high));
		sum += mix(lightAt(at, uTurnRoom * n), vec3(uLux * ${36 .toFixed(1)} * max(1.0 + 0.75 * n.y, 0.35)), past) * in01;
	}
	else sum += vec3(uKey) * (0.7 + 0.3 * n.y) * inStation(vTrack.z);
	vec3 lux = trainsAt(vTrack, trackN);
	if (inStation(vTrack.z) < 1.0) {
		vec3 soft, spark;
		lampsAt(vTrack, trackN, seen, rough, soft, spark);
		lux += soft + vec3(0.25, 0.27, 0.26);
		shine = spark * uLux * (1.0 - in01);
		sum += (portAt(vTrack, trackN, vPorts.x) + portAt(vTrack, trackN, vPorts.y)) * (1.0 - in01);
	}
	return sum + lux * uLux / 3.1416;
}
`,Ut=`
 
vec4 figure(vec2 on, float soft, vec3 skin, vec3 hair, vec3 coat) {
	float aside = abs(on.x), blur = 0.06 * soft + 0.002;
	float wide = on.y > 0.0 ? 0.079 : mix(0.079, 0.048, smoothstep(0.0, -0.115, on.y));
	float head = smoothstep(1.0 + soft, 1.0 - soft, length(on / vec2(wide, 0.123)));
	float neck = smoothstep(0.05 + blur, 0.05 - blur, aside) * step(-0.22, on.y) * step(on.y, 0.0);
	float slope = -0.15 - 0.06 * smoothstep(0.05, 0.19, aside) - 0.2 * smoothstep(0.17, 0.25, aside);
	float body = smoothstep(-blur, blur, slope - on.y) * smoothstep(0.24 + blur, 0.24 - blur, aside);
	
	float lit = (0.62 + 0.55 * smoothstep(-0.1, 0.06, on.y)) * (1.0 - 0.45 * smoothstep(0.35, 1.0, aside / wide)) * (1.0 - 1.6 * on.x);
	lit *= 1.0 - 0.6 * smoothstep(1.4, 0.3, length(vec2(aside - 0.031, on.y - 0.002) / vec2(0.021, 0.014)));
	lit *= 1.0 - 0.35 * smoothstep(1.5, 0.3, length(vec2(on.x, on.y + 0.069) / vec2(0.028, 0.009)));
	float crop = smoothstep(0.045 - blur, 0.072 + blur, on.y + 0.3 * aside + 0.004 * sin(on.x * 170.0) + 0.12 * on.x);
	crop = max(crop, smoothstep(0.058 - blur, 0.066 + blur, aside) * smoothstep(-0.05 - blur, -0.03 + blur, on.y));
	vec3 seen = mix(skin * lit, hair * (0.5 + 5.0 * max(on.y, 0.0)), crop);
	
	seen = mix(skin * mix(0.16, 0.34, smoothstep(-0.12, -0.19, on.y)), seen, head);
	float shoulder = 0.55 + 0.75 * smoothstep(0.09, 0.0, slope - on.y);
	seen = mix(seen, coat * shoulder, body * (1.0 - head));
	return vec4(seen, max(max(head, neck), body));
}
`,Wt=`
 
uniform float uBench[16];
 
uniform vec4 uFolk[14];
 
uniform vec2 uGlassed;
${Ut}
 
vec3 cabinSeen(vec3 at, vec3 way, vec3 me) {
	vec3 w = mix(vec3(1e-4), way, step(1e-4, abs(way)));
	vec3 white = vec3(1.0, 0.965, 0.9) * uLux * 100.0;
	float side = sign(at.x);
	float tx = (-side * 1.34 - at.x) / w.x, ty = ((w.y > 0.0 ? 3.1 : 1.04) - at.y) / w.y;
	if (tx < 0.0) tx = 1e3;
	vec3 hit = at + w * min(min(tx, ty), 40.0);
	
	float post = abs(fract(hit.z / 2.24) - 0.5);
	float glass = smoothstep(1.76, 1.8, hit.y) * smoothstep(2.74, 2.7, hit.y) * smoothstep(0.47, 0.455, post);
	vec3 seen = white * mix(0.85, 0.15 + 0.12 * smoothstep(1.7, 2.7, hit.y), glass);
	if (ty < tx) {
		float strip = smoothstep(0.11, 0.06, abs(abs(hit.x) - 0.69));
		seen = w.y < 0.0 ? white * 0.14 : mix(white, vec3(1.0, 0.97, 0.9) * uLux * 1900.0, strip);
	}
	float far = min(tx, ty);
	
	for (int i = 0; i < 16; i++) {
		vec2 z = (vec2(-0.07, 0.07) + uBench[i] - at.z) / w.z;
		float t = max(min(z.x, z.y), 0.0), last = max(z.x, z.y);
		for (int k = 0; k < 2; k++) {
			float s = k == 0 ? 1.0 : -1.0;
			vec2 x = (s * vec2(0.36, 1.28) - at.x) / w.x;
			float in_ = max(t, min(x.x, x.y)), out_ = min(last, max(x.x, x.y));
			float high = at.y + w.y * in_;
			if (in_ >= out_ || in_ >= far || high < 1.42 || high > 2.13) continue;
			far = in_;
			seen = uLux * vec3(17.0, 24.0, 46.0) * (0.4 + 0.6 * smoothstep(1.4, 2.1, high));
		}
	}
	
	float flat_ = dot(w.xz, w.xz);
	for (int i = 0; i < 14; i++) {
		vec4 who = uFolk[i];
		vec2 to = who.xz - at.xz;
		float t = dot(to, w.xz) / flat_;
		float off = (to.x * w.z - to.y * w.x) / sqrt(flat_);
		if (who.y <= 0.0 || t < 0.1 || t > far + 0.3 || abs(off) > 0.3) continue;
		vec3 skin = mix(vec3(0.34, 0.23, 0.17), vec3(0.12, 0.075, 0.05), step(0.72, fract(who.w * 53.0)));
		vec3 hair = mix(vec3(0.045, 0.032, 0.025), vec3(0.2, 0.14, 0.08), step(0.6, fract(who.w * 31.0)));
		vec3 coat = mix(vec3(0.05, 0.055, 0.075), vec3(0.24, 0.22, 0.2), step(0.6, fract(who.w * 71.0)));
		vec4 one = figure(vec2(off, at.y + w.y * t - who.y), 0.2, skin, hair, coat);
		seen = mix(seen, white * 1.15 * one.rgb, one.a);
	}
	
	float near = dot(me, way);
	if (near > 0.15 && abs(at.x + me.x) < 1.4) {
		vec3 past = way * near - me;
		vec2 on = vec2(length(past.xz) * sign(past.z + 1e-4), past.y);
		vec4 own = figure(on, 0.2, vec3(0.36, 0.24, 0.175), vec3(0.045, 0.034, 0.026), vec3(0.06, 0.065, 0.08));
		seen = mix(seen, white * 1.1 * own.rgb, own.a);
	}
	
	return seen * smoothstep(uGlassed.x - 0.02, uGlassed.x + 0.12, at.y) * smoothstep(uGlassed.y + 0.02, uGlassed.y - 0.07, at.y);
}
`,Gt=()=>({uToRoom:{value:new p},uTurnRoom:{value:new s},uGridMin:{value:new e},uGridSize:{value:new e(1,1,1)},uRoomLow:{value:new e},uRoomHigh:{value:new e},uRoomEye:{value:new e},uMirrorAt:{value:new e},uCell:{value:1},uRoofed:{value:1},uRoofTint:R,uStreet:z,uMirrorKey:{value:1},uMirrored:{value:0},tRoomLight:{value:null},uLux:{value:1e-4},uKey:{value:.01},uRoom:{value:0},uOpenAir:{value:0},uTime:{value:0},uOwn:{value:1},uTrain:{value:Array.from({length:6},()=>new o(-1,0,0,1))},uCeiling:{value:4.4},tSheet:{value:null},uSheet:{value:32},tPlans:{value:null},uPlans:{value:1},uPlanOf:{value:new Float32Array(80)},uBench:{value:new Float32Array(16).fill(99)},uFolk:{value:Array.from({length:14},()=>new o)},uGlassed:{value:new n(1.78,2.72)}});function Kt(e,t,n){if(e.uRoom.value=+!!t?.light,!t?.light)return;let r=t.uniforms;e.uToRoom.value.copy(r.uToRoom.value),e.uTurnRoom.value.copy(r.uTurnRoom.value),e.uGridMin.value.copy(r.uGridMin.value),e.uGridSize.value.copy(r.uGridSize.value),e.uRoomLow.value.copy(r.uRoomLow.value),e.uRoomHigh.value.copy(r.uRoomHigh.value),e.uCell.value=r.uCell.value,e.tRoomLight.value=r.tRoomLight.value,e.uCeiling.value=n,e.uRoofed.value=r.uRoofed.value,e.uLux.value=r.uCandles.value,e.uKey.value=t.light.key,e.uOpenAir.value=+!!t.light.meta.sets.some(e=>e.name===`sky`&&e.key>0)}var qt=`
${Vt}
attribute vec3 aColour;
attribute vec4 aStuff;
attribute vec2 aHow;
uniform mat4 uToRoom;
varying vec3 vRoom;
#ifdef CAR
	 
	attribute vec4 aCar;
	 
	attribute vec3 aDoors;
	attribute vec2 aPorts;
	flat varying vec2 vCab;
	varying vec3 vOwn;
#else
	attribute vec3 aTrack;
	attribute vec2 aAhead;
	attribute vec3 aPorts;
#endif
void main() {
	vec3 at = position;
	vec3 n = normal;
	vUv = uv;
	vHow = aHow;
	vStuff = aStuff;
	vColour = aColour;
	#ifdef CAR
		if (aHow.y != 0.0) {
			float open = at.x > 0.0 ? aDoors.x : aDoors.y;
			at.z += aHow.y * 0.68 * smoothstep(0.12, 1.0, open);
			at.x += sign(at.x) * 0.075 * smoothstep(0.0, 0.2, open);
		}
		vTrack = vec3(-at.x * aCar.y, at.y, aCar.x + at.z * aCar.y);
		vPorts = vec3(aPorts, aCar.z);
		vCab = vec2(aCar.w, aDoors.z);
		vOwn = at;
		vec4 place = modelMatrix * instanceMatrix * vec4(at, 1.0);
		mat3 turn = mat3(modelMatrix) * mat3(instanceMatrix);
		vNormalAt = turn * n;
		vAhead = turn * vec3(0.0, 0.0, aCar.y);
	#else
		vTrack = aTrack;
		vAhead = vec3(aAhead.x, 0.0, aAhead.y);
		vPorts = aPorts;
		vec4 place = modelMatrix * vec4(at, 1.0);
		vNormalAt = mat3(modelMatrix) * n;
	#endif
	vSeen = cameraPosition - place.xyz;
	vRoom = (uToRoom * place).xyz;
	gl_Position = projectionMatrix * viewMatrix * place;
}`,Jt=`
#ifdef CAR
	flat varying vec2 vCab;
	 
	varying vec3 vOwn;
	uniform sampler2D tSheet;
	uniform float uSheet;
	uniform sampler2D tPlans;
	uniform float uPlans, uPlanOf[80];
#endif
uniform float uCeiling;
 
vec3 hallSeen(vec3 way, vec3 trackWay, float rough) {
	vec3 w = uTurnRoom * way;
	
	vec3 from = vec3(vRoom.x, max(vRoom.y, 0.05), vRoom.z);
	vec3 to = boxed(from, w) + uMirrorAt;
	vec3 seen = lightAt(to - w * 0.6, -w) * 0.42;
	if (trackWay.y > 0.02) {
		float t = (uCeiling - vTrack.y) / trackWay.y;
		float x = abs(vTrack.x + trackWay.x * t);
		float blur = 0.03 + rough * t * 0.55;
		float tube = smoothstep(0.09 + blur, max(0.09 - blur, 0.0), abs(x - 2.75)) * min(0.09 / blur, 1.0);
		seen += vec3(1.0, 0.97, 0.9) * uKey * 30.0 * tube * step(t, 60.0);
	}
	return seen;
}
vec3 grained(vec3 colour, float kind, float upward, inout float rough) {
	if (kind < 0.5) return colour;
	if (kind < 1.5) {
		
		vec2 at = upward > 0.6 && vTrack.y < 0.7
			? vTrack.xz : vec2(atan(vTrack.x, vTrack.y - 1.6) * 2.7, vTrack.z);
		
		float seam = smoothstep(0.03, 0.0, abs(fract(at.y / 5.0) - 0.5) * 5.0);
		float cloud = noise2(at * vec2(0.9, 0.35)) * 0.6 + noise2(at * 3.1) * 0.28 + noise2(at * 14.0) * 0.12;
		float drip = smoothstep(0.62, 0.9, noise2(vec2(at.y * 2.3, at.x * 0.18)));
		rough = 0.94 - 0.35 * drip * noise2(vec2(at.y * 0.2, 3.0));
		return colour * (0.62 + 0.72 * cloud) * (1.0 - 0.4 * seam) * (1.0 - 0.38 * drip)
			* mix(0.55, 1.0, smoothstep(0.0, 1.8, vTrack.y + 0.7));
	}
	if (kind < 2.5) {
		
		
		float rust = exp(-pow((abs(vTrack.x) - 0.7175) * 5.0, 2.0));
		vec2 on = vTrack.xz * 19.0, cell = floor(on);
		float near = 1.0 - smoothstep(0.25, 0.9, fwidth(on.x) + fwidth(on.y));
		vec3 stone = vec3(9.0, 9.0, 0.5);
		for (int i = 0; near > 0.0 && i < 9; i++) {
			vec2 c = cell + vec2(i % 3 - 1, i / 3 - 1);
			float d = length(on - c - vec2(hash2(c), hash2(c + 17.3)));
			if (d < stone.x) stone = vec3(d, stone.x, hash2(c + 5.1));
			else stone.y = min(stone.y, d);
		}
		float gap = smoothstep(0.0, 0.32, stone.y - stone.x);
		float dirt = mix(0.72, (0.45 + 0.95 * stone.z) * (0.22 + 0.78 * gap), near)
			* (0.75 + 0.5 * noise2(vTrack.xz * vec2(1.7, 0.6)));
		return mix(colour, vec3(0.085, 0.043, 0.024), 0.7 * rust) * dirt;
	}
	#ifdef CAR
		vec2 on = upward > 0.6 ? vOwn.xz : vOwn.xy;
		float near = 1.0 - smoothstep(0.002, 0.008, fwidth(on.x) + fwidth(on.y));
		if (kind < 3.5) {
			float fleck = hash2(floor(on * 160.0));
			return colour * mix(1.0, fleck > 0.93 ? 2.1 : fleck < 0.08 ? 0.5 : 1.0, near);
		}
		
		vec2 thread = fract(on * 240.0);
		float weave = 0.86 + 0.28 * hash2(floor(on * 240.0)) - 0.12 * step(thread.x, 0.3);
		vec2 dot2 = abs(fract(on * 16.0 + vec2(0.0, 0.5 * step(0.5, fract(on.x * 8.0)))) - 0.5);
		float square = smoothstep(0.17, 0.14, max(dot2.x, dot2.y));
		return colour * mix(1.0, weave, near) * (0.9 + 0.2 * noise2(on * 6.0)) + vec3(0.09, 0.1, 0.11) * square;
	#endif
	return colour;
}
 
vec3 cabinLight(vec3 n) {
	
	float sum = ${Bt.soft.toFixed(1)} * (0.96 + 0.04 * n.y) * mix(0.62, 1.0, smoothstep(1.0, 1.75, vTrack.y));
	for (int i = 0; i < 2; i++) {
		vec2 to = vec2(i == 0 ? 0.69 : -0.69, 3.13) - vTrack.xy;
		float r = max(length(to), 0.35);
		sum += ${Bt.tubes.toFixed(1)} * max(dot(n.xy, to / r) + 0.12 * abs(n.z), 0.0) / r;
	}
	return vec3(1.0, 0.965, 0.9) * uLux * sum;
}
void main() {
	vec3 n = normalize(vNormalAt) * (gl_FrontFacing ? 1.0 : -1.0);
	vec3 tn = toTrack(n);
	vec3 see = normalize(vSeen);
	float rough = clamp(vStuff.x, 0.03, 1.0);
	vec3 colour = grained(vColour, vStuff.w, abs(n.y), rough);
	#ifdef CAR
		if (vStuff.z > 5.5)
			colour = 0.8 * texture2D(tPlans, vec2(vUv.x, (uPlanOf[int(vCab.y + 0.5)] + 1.0 - vUv.y) / uPlans)).rgb;
		if (vHow.x < 0.5 && vStuff.y < 0.5 && vStuff.z < 0.5) {
			
			float cloud = noise2(vOwn.zy * vec2(1.7, 2.3)), streak = noise2(vOwn.zy * vec2(11.0, 0.5));
			float dust = 0.25 * smoothstep(1.35, 0.4, vOwn.y) * (0.4 + cloud)
				+ 0.45 * smoothstep(2.95, 3.5, vOwn.y) + 0.12 * smoothstep(0.5, 0.95, streak) + 0.05 * cloud;
			colour = mix(colour, vec3(0.085, 0.07, 0.056), min(dust, 0.75));
			rough = min(rough + 0.45 * dust, 1.0);
		}
	#endif
	vec3 spark;
	vec3 light = darkAt(n, tn, toTrack(see), rough, spark);
	bool within = vHow.x > 0.5;
	if (within) { light = cabinLight(tn) + light * 0.15; spark = vec3(0.0); }
	vec3 bare = mix(vec3(0.04), colour, vStuff.y);
	float slant = pow(1.0 - max(dot(n, see), 0.0), 5.0);
	vec3 mirrors = bare + (max(vec3(1.0 - rough), bare) - bare) * slant;
	vec3 way = reflect(-see, n);
	float in01 = inStation(vTrack.z) * uRoom;
	vec3 seen = vec3(0.0);
	if (within) seen = vec3(1.0, 0.965, 0.9) * uLux * (64.0 + 380.0 * smoothstep(0.75, 0.98, way.y) * (1.0 - rough));
	else {
		if (in01 > 0.5) seen = hallSeen(way, toTrack(way), rough);
		else seen = light * 0.25;
	}
	vec3 sum = colour * (1.0 - vStuff.y) * light + mirrors * seen + spark * mirrors;
	
	
	float own = max(smoothstep(0.1, 0.85, -n.y), within ? 0.72 : 0.0);
	if (!within && in01 < 0.5) own = max(own, 0.5);
	#ifdef GLOWS
		int glow = int(vStuff.z + 0.5);
		if (glow == 1) { sum = vColour * uLux * 3200.0; own = 1.0; }
		#ifdef CAR
			float front = max(dot(see, n), 0.0);
			if (glow == 2 && vCab.x == 1.0) { sum += vec3(1.0, 0.95, 0.85) * uLux * (5000.0 + 160000.0 * pow(front, 24.0)); own = 1.0; }
			if (glow == 3 && vCab.x == 2.0) { sum += vec3(1.0, 0.035, 0.01) * uLux * 2600.0 * (0.3 + 0.7 * front); own = 1.0; }
			if (glow == 4) {
				vec4 sign4 = texture2D(tSheet, vec2(vUv.x, (vCab.y + 1.0 - vUv.y) / uSheet));
				sum = sign4.rgb * sign4.rgb * uLux * 420.0 + mirrors * seen; own = 0.9;
				
				if (!gl_FrontFacing) sum = vec3(0.035, 0.035, 0.038) * cabinLight(tn);
			}
		#endif
	#endif
	#ifdef GLASS
		
		vec3 pane = mix(vec3(0.045), vec3(1.0), slant * 0.9);
		if (!gl_FrontFacing) {
			float ahead = -sign(vTrack.x * vOwn.x);
			vec3 turned = vec3(-ahead, 1.0, ahead);
			seen = cabinSeen(vOwn, toTrack(way) * turned, toTrack(vSeen) * turned);
			
			
			pane = max(pane, vec3(mix(0.17, 0.06, in01)));
			
			seen += vec3(1.0, 0.98, 0.94) * uLux * 6.0 * (1.0 - in01);
			spark = vec3(0.0);
		}
		gl_FragColor = vec4((pane * seen * 1.6 + spark * pane) * roofBack(vRoom.y, n.y), 0.16 + 0.8 * slant * 0.9);
		return;
	#endif
	
	gl_FragColor = vec4(sum * mix(roofBack(vRoom.y, n.y), vec3(1.0), own), own);
}`;function Yt(e,{car:t,glass:n,glows:r=!0}={}){return new u({uniforms:e,defines:{...t&&{CAR:1},...n&&{GLASS:1},...r&&{GLOWS:1}},vertexShader:qt,fragmentShader:`${Ht}${B}${n?Wt:``}${Jt}`,toneMapped:!1,side:2,...n&&{transparent:!0,depthWrite:!1,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:200,blendDstAlpha:201}})}var Xt={U1:{fill:4423990,ink:0xffffff},U2:{fill:0xc40c37,ink:0xffffff},U3:{fill:0xf36e31,ink:0xffffff},U4:{fill:701325,ink:0xffffff},U5:{fill:0xb8740e,ink:0xffffff},U6:{fill:27827,ink:0xffffff},U7:{fill:4423990,also:0xc40c37,ink:0xffffff},U8:{fill:0xc40c37,also:0xf36e31,ink:0xffffff},S1:{fill:1489639,ink:0xffffff},S2:{fill:7780394,ink:0xffffff},S3:{fill:9771905,ink:0xffffff},S4:{fill:0xe30613,ink:0xffffff},S5:{fill:24194,ink:0xffffff},S6:{fill:38751,ink:0xffffff},S7:{fill:9711910,ink:0xffffff},S8:{fill:1907995,ink:0xffcc00},S20:{fill:0xf05a73,ink:0xffffff}},Zt=e=>Xt[e]??{fill:7041141,ink:0xffffff},Qt=4;function $t({goals:e,anchors:t},n){let r=t.map(e=>({anchor:e,hours:Array.from({length:24},()=>[])}));for(let t=0;t<n.length/Qt;t++){let[i,a,o,s]=n.subarray(t*Qt,(t+1)*Qt);r[Math.floor(i/24)].hours[i%24].push({...e[o],id:t,goal:o,at:a/10,first:s>>4&15,last:s&15,parts:s>255})}return r}var en=e=>Math.floor((e%24+24)%24),tn=3600;function nn({stations:e},t,n){let r=e=>Math.hypot(e.x-t,e.z-n);return e.reduce((e,t)=>r(t)<r(e)?t:e)}var rn=80,[an,X]=[512,48],Z=e=>`#${e.toString(16).padStart(6,`0`)}`,Q=`"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif`;function $(e,t,[n,r,i,a]){let{fill:o,also:s,ink:c}=Zt(t);e.fillStyle=Z(o),e.beginPath(),e.roundRect(n,r,i,a,t[0]===`S`?a/2:0),e.fill(),s!==void 0&&(e.fillStyle=Z(s),e.beginPath(),e.moveTo(n+i,r),e.lineTo(n+i,r+a),e.lineTo(n,r+a),e.fill()),e.fillStyle=Z(c),e.font=`bold ${a*.74}px ${Q}`,e.textAlign=`center`,e.textBaseline=`middle`,e.fillText(t,n+i/2,r+a*.54)}function on(e){if(typeof document>`u`)return new r(new Uint8Array(4),1,1);let n=document.createElement(`canvas`);n.width=an,n.height=X*rn;let i=n.getContext(`2d`);i.fillStyle=`#050505`,i.fillRect(0,0,n.width,n.height),e.slice(0,rn).forEach(({line:e,to:t},n)=>{$(i,e,[10,n*X+7,72,X-14]),i.fillStyle=`#ffb437`,i.textAlign=`left`,i.font=`bold 32px ${Q}`,i.fillText(t,96,n*X+X*.54,an-104)});let o=new a(n);return o.flipY=!1,o.colorSpace=t,o.minFilter=f,o.anisotropy=4,o}var[sn,cn]=[1280,160];function ln(e){if(typeof document>`u`||!e.length){let e=new r(new Uint8Array([240,240,235,255]),1,1);return e.needsUpdate=!0,e}let n=document.createElement(`canvas`);[n.width,n.height]=[sn,cn*e.length];let i=n.getContext(`2d`);i.fillStyle=`#f4f4f0`,i.fillRect(0,0,n.width,n.height),e.forEach(({line:e,stops:t},n)=>{let r=n*cn;$(i,e,[14,r+100,64,36]);let[a,o,s]=[112,sn-92,r+118],c=e=>a+(o-a)*e/Math.max(t.length-1,1);i.fillStyle=Z(Zt(e).fill),i.fillRect(a,s-4,o-a,8);let l=Math.min(15,(o-a)/t.length*.5);t.forEach(({name:e,change:t},n)=>{i.fillStyle=`#ffffff`,i.strokeStyle=`#111111`,i.lineWidth=2.5,i.beginPath(),i.arc(c(n),s,t.length?7:4.5,0,Math.PI*2),i.fill(),i.stroke(),i.fillStyle=`#111111`,i.textAlign=`left`,i.textBaseline=`middle`,i.save(),i.translate(c(n),s-13),i.rotate(-Math.PI/4),i.font=`${t.length?`bold `:``}${l}px ${Q}`,i.fillText(e,0,0,142),i.restore(),t.slice(0,6).forEach((e,t)=>{let r=Math.min(16,(c(1)-c(0))/2-1);$(i,e,[c(n)-r+t%2*(r+1),s+10+Math.floor(t/2)*10,r,9])})})});let o=new a(n);return o.flipY=!1,o.colorSpace=t,o.minFilter=f,o.anisotropy=8,o}export{Ee as $,ft as A,Ye as B,J as C,gt as D,yt as E,rt as F,R as G,Ge as H,Qe as I,Be as J,B as K,Xe as L,at as M,it as N,pt as O,ot as P,M as Q,et as R,q as S,vt as T,We as U,V,Ke as W,Ie as X,Fe as Y,De as Z,St as _,on as a,wt as b,$t as c,Gt as d,Te as et,Kt as f,Et as g,jt as h,ln as i,st as j,ut as k,nn as l,zt as m,rn as n,T as nt,tn as o,Ut as p,Ue as q,$ as r,C as rt,en as s,Q as t,A as tt,Yt as u,Tt as v,_t as w,bt as x,At as y,tt as z};