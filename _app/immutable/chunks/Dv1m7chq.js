import{n as e}from"./QDO6eBvU.js";import{n as t}from"./D_lzQuKz.js";import{$n as n,Et as r,R as i,er as a,ft as o,pt as s,ut as c}from"./BEgaXznR.js";import{a as l,i as u}from"./CKOwggFo.js";var d=115,f=38,p=8,m=1.25;function h(e,t){return t.dir.copy(e).normalize(),t.dir.y>.9999?t.left.set(-1,0,0):t.left.set(0,1,0).cross(t.dir).normalize().negate(),t.up.crossVectors(t.left,t.dir),t}function g(e,t,n){if(e<=f)return p;let r=Math.min(Math.asin(Math.min(Math.max(t,-1),1))+n/2,Math.PI/2),i=(e-f)/Math.sin(Math.max(r,.1));return p*m**Math.floor(Math.log(Math.max(i*.85,p)/p)/Math.log(m))}var _=e=>Math.min(1500*m**Math.floor(Math.log1p(e/250)/Math.log(m)),5500);function v(e,t,n){for(let r=0;r<=4;r++)n[r]=e*(t/e)**(r/4);return n[0]=0,n}function y(e,t,n,r){let i=n*n+r*r,a=Math.min((e+t)/2*(1+i),t);return{ahead:a,radius:Math.hypot(t-a,t*Math.sqrt(i))}}function b(e,t,n,r){let i=Math.max(n,.035),a=r+d,o=t+(a-Math.max(e-t,r))/i,s=t*Math.sqrt(1/i**2-1)+(a-e)/i;return Math.min(Math.max(Math.min(o,s),1),t+3300)}var x=new n,S=new s,C=new s().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),w=class{camera=new r(-1,1,1,-1,0,1);frustum=new i;matrix=new s;centre=new n;frame={left:new n,up:new n,dir:new n};radius=0;texel=0;deep=0;age=-1;stale=!1;constructor(){this.camera.matrixAutoUpdate=!1}covers(e,t,n){let r=this.radius-n+this.texel;return Math.abs(e-this.centre.x)<=r&&Math.abs(t-this.centre.y)<=r}aim(e,t,n,r,i){let{left:a,up:o,dir:s}=this.frame;a.copy(e.left),o.copy(e.up),s.copy(e.dir),this.radius=n,this.texel=2*n/r,this.centre.set(Math.round(t.dot(a)/this.texel)*this.texel,Math.round(t.dot(o)/this.texel)*this.texel,t.dot(s));let c=b(t.y,n,s.y,i);this.deep=c+n;let l=this.camera;l.left=l.bottom=-n,l.right=l.top=n,l.near=0,l.far=this.deep,l.updateProjectionMatrix(),x.set(0,0,0).addScaledVector(a,this.centre.x).addScaledVector(o,this.centre.y).addScaledVector(s,this.centre.z+c),l.matrixWorld.makeBasis(a,o,s).setPosition(x),l.matrixWorldInverse.copy(l.matrixWorld).invert(),S.multiplyMatrices(l.projectionMatrix,l.matrixWorldInverse),this.frustum.setFromProjectionMatrix(S),this.matrix.multiplyMatrices(C,S)}};function T(e){let t=e.projectionMatrixInverse.elements;return[t[0],t[5]]}var E={uCascade:{value:Array.from({length:4},()=>new s)},uCascadeSize:{value:Array.from({length:4},()=>new a(1,1,1,0))},uSunFrame:{value:new o},tBlockers:{value:null},uSunWide:{value:.012},uSunSearch:{value:8},uSunTaps:{value:12}},D=`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )

uniform mat4 uCascade[ 4 ];
uniform vec4 uCascadeSize[ 4 ];
uniform mat3 uSunFrame;
uniform sampler2D tBlockers;
uniform float uSunWide;
uniform int uSunSearch, uSunTaps;

vec2 sunTile( vec2 at, int i ) {
	return ( clamp( at, 0.0015, 0.9985 ) + vec2( i & 1, i >> 1 ) ) * 0.5;
}

 
float sunThrough( sampler2DShadow map, int i, vec3 at, vec2 slope, float turn ) {
	float texel = uCascadeSize[ i ].x, deep = uCascadeSize[ i ].y;
	float perMetre = 1.0 / ( texel * uCascadeSize[ i ].z );
	float steep = abs( slope.x ) + abs( slope.y );
	float widest = max( uSunWide * 60.0, texel * 1.5 );
	float wide = texel * 1.5;
	
	const mat2 golden = mat2( -0.73736888, 0.67549029, -0.67549029, -0.73736888 );
	vec2 spin = vec2( cos( turn ), sin( turn ) );
	if ( uSunSearch > 0 ) {
		float found = 0.0, sum = 0.0;
		float off = texel * ( steep * 2.0 + 1.0 ) + 0.03;
		for ( int k = 0; k < uSunSearch; k ++ ) {
			vec2 o = spin * ( sqrt( ( float( k ) + 0.5 ) / float( uSunSearch ) ) * widest );
			spin = golden * spin;
			float there = textureLod( tBlockers, sunTile( at.xy + o * perMetre, i ), 0.0 ).r;
			if ( there < at.z + ( dot( o, slope ) - off ) / deep ) {
				sum += there;
				found += 1.0;
			}
		}
		if ( found < 0.5 ) return 1.0;
		wide = clamp( ( at.z - sum / found ) * deep * uSunWide, texel * 1.1, widest );
	}
	float off = texel * ( steep * 0.75 + 0.35 ) + 0.003 + deep * 3e-5;
	float lit = 0.0;
	for ( int k = 0; k < uSunTaps; k ++ ) {
		vec2 o = spin * ( sqrt( ( float( k ) + 0.5 ) / float( uSunTaps ) ) * wide );
		spin = golden * spin;
		lit += textureLod( map, vec3( sunTile( at.xy + o * perMetre, i ),
			at.z + ( dot( o, slope ) - off ) / deep ), 0.0 );
	}
	return lit / float( uSunTaps );
}

 
float sunReaches( sampler2DShadow map, vec3 at ) {
	
	vec3 flatNormal = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) );
	float size = dot( flatNormal, flatNormal );
	vec3 facing = size > 1e-24
		? uSunFrame * ( vec4( flatNormal * inversesqrt( size ), 0.0 ) * viewMatrix ).xyz
		: vec3( 0, 0, 1 );
	
	
	vec2 slope = clamp( facing.xy / max( abs( facing.z ), 0.08 ) * sign( facing.z ), -6.0, 6.0 );
	float noise = interleavedGradientNoise( gl_FragCoord.xy );
	for ( int i = 0; i < 4; i ++ ) {
		vec3 there = ( uCascade[ i ] * vec4( at, 1.0 ) ).xyz;
		vec2 off = abs( there.xy - 0.5 );
		float edge = max( off.x, off.y );
		
		if ( edge < 0.485 - noise * 0.05 && there.z < 1.0 )
			return sunThrough( map, i, vec3( there.xy, max( there.z, 0.0 ) ), slope, noise * PI2 );
	}
	return 1.0;
}
#endif
`,O=`
#if defined( OPAQUE ) && ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) )
	
	const vec3 asSeen = vec3( 0.2126, 0.7152, 0.0722 );
	float ambientLight = dot( reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular, asSeen );
	gl_FragColor.a = 1.0 - clamp( ambientLight / max( dot( outgoingLight, asSeen ), 1e-5 ), 0.0, 1.0 );
#endif
`,k=`
#if defined( USE_FOG ) && defined( OPAQUE )
	gl_FragColor.a = mix( gl_FragColor.a, 1.0, fogFactor );
#endif
`,A=!1;function j(){if(A)return;A=!0,e.shadowmap_pars_fragment+=D;let n=/getShadow\( directionalShadowMap\[ i \][^;]*?vDirectionalShadowCoord\[ i \] \)/;if(!n.test(e.lights_fragment_begin))throw Error(`three.js looks up its shadows differently now`);e.lights_fragment_begin=e.lights_fragment_begin.replace(n,`sunReaches( directionalShadowMap[ i ], vDirectionalShadowCoord[ i ].xyz )`),e.opaque_fragment+=O,e.fog_fragment+=k,Object.assign(t,E),M()}function M(){let e=new WeakMap,t=()=>{},n=new Set;Object.defineProperty(c.prototype,"onBeforeCompile",{configurable:!0,get(){let r=e.get(this)??t,i=(e,t)=>{let i=!n.has(this);n.add(this);try{r.call(this,e,t)}finally{i&&n.delete(this)}Object.assign(e.uniforms,E),i&&u(this,e)};return i.toString=()=>r.toString()+l(this),i},set(t){e.set(this,t)}})}export{g as a,v as c,y as i,h as l,E as n,_ as o,w as r,T as s,j as t};