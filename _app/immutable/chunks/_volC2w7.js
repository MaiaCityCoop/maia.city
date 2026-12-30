var e=48,t=512,n=1024,r=class{who=new Int32Array(t);far=new Float32Array(t);how=new Float64Array(t*12);count=0;find(e){for(let t=0;t<this.count;t++)if(this.who[t]===e)return t;return-1}},[i,a]=[new r,new r],o=[],s={value:new Int32Array(e).fill(-1)},c=0,l=0,u=new WeakMap,d=class{kind;uniforms;constructor(e=!0){this.kind=e?1+c++%1023:l,this.uniforms={uMovers:s,uKind:{value:this.kind}}}drawnBy(e,t,n){u.set(e,{who:t,uniforms:this.uniforms,where:n})}wants(e){return y.on&&e<50}tell(e,r,a,o=0){if(!this.wants(r)||i.count===t)return;let s=i.count++;i.who[s]=(e*16+o)*n+this.kind,i.far[s]=r;for(let e=0;e<12;e++)i.how[s*12+e]=a[e+Math.floor(e/3)]}},f=new WeakSet,p=16e3,m=[];function h(e,t){let n=new d;n.drawnBy(t,``),m.push({thing:new WeakRef(e),movers:n})}function g(e,t){new d(!1).drawnBy(e,`mover = -2;`,t)}var _=.0025;function v(e,t,n){new d(!1).drawnBy(e,`mover = ${t} > ${n} * ${_} ? -2 : 0;`)}var y={on:!1},b=`mover = int(getIndirectIndex(gl_DrawID)) * 16;`,x=`
uniform int uMovers[${e}];
uniform int uKind;
flat varying float vMover;
 
float placeOf(int mover) {
	if (mover < 0) return mover < -1 ? 49.0 : 50.0;
	int own = mover * ${n} + uKind, whole = mover / 16 * ${16*n} + uKind;
	float found = 0.0;
	for (int i = 0; i < ${e}; i++) {
		if (uMovers[i] == own) return float(i + 1);
		if (uMovers[i] == whole) found = float(i + 1);
	}
	return found;
}
`;function S(t){for(let e=m.length-1;e>=0;e--){let{thing:t,movers:n}=m[e],r=t.deref();r?r.visible&&n.tell(0,1,r.matrixWorld.elements):m.splice(e,1)}s.value.fill(-1),o.length=0;for(let e=0;e<i.count;e++)o.push(e);o.sort((e,t)=>i.far[e]-i.far[t]);let n=0;for(let r of o){if(n===e)break;let o=a.find(i.who[r]);if(o<0)continue;let[c,l]=[w(i,r),w(a,o)];c.every((e,t)=>e===l[t])||(s.value[n++]=i.who[r],t(n,l,c))}[i,a]=[a,i],i.count=0}function C(){y.on=!1,i.count=a.count=0,s.value.fill(-1)}var w=({how:e},t)=>e.subarray(t*12,(t+1)*12);export{u as a,f as c,v as d,C as f,d as i,S as l,p as n,g as o,x as r,h as s,b as t,y as u};