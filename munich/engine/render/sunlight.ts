// How every lit material finds out whether the sun reaches it. three.js looks a shadow up in one
// map; here the same call goes to the smallest of four maps that holds the point, searches what
// stands in the sun's way, and softens the edge by how far away that is, as the real sun does.
//
// It is patched into three's own shader pieces, so it works in every lit material, whatever else
// has been changed in it. The materials also write into the picture's alpha channel how much of
// their light is direct: the ambient occlusion darkens only the rest.
import { Material, Matrix3, Matrix4, ShaderChunk, type Texture, Vector4 } from 'three';
import { shared } from '../surface';
import { CASCADES } from './cascades';
import { refine, refinedAs } from './gather/finer';

/** Pixels of a map that one pixel of the blockers' map stands for, along each side. */
export const COARSE = 4;

export const sunlight = {
	uCascade: { value: Array.from({ length: CASCADES }, () => new Matrix4()) },
	/** Per map: metres of a pixel, metres of depth, pixels along a side. */
	uCascadeSize: { value: Array.from({ length: CASCADES }, () => new Vector4(1, 1, 1, 0)) },
	/** Turns a direction of the city into the sun's frame. */
	uSunFrame: { value: new Matrix3() },
	/** The nearest thing to the sun, a sixteenth of the shadow maps' size. */
	tBlockers: { value: null as Texture | null },
	/** How much wider a shadow's edge gets per metre to what throws it. */
	uSunWide: { value: 0.012 },
	/** Look-ups for the search and for the edge. No search means one width for every edge. */
	uSunSearch: { value: 8 },
	uSunTaps: { value: 12 }
};

const LOOKUP = /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )

uniform mat4 uCascade[ ${CASCADES} ];
uniform vec4 uCascadeSize[ ${CASCADES} ];
uniform mat3 uSunFrame;
uniform sampler2D tBlockers;
uniform float uSunWide;
uniform int uSunSearch, uSunTaps;

vec2 sunTile( vec2 at, int i ) {
	return ( clamp( at, 0.0015, 0.9985 ) + vec2( i & 1, i >> 1 ) ) * 0.5;
}

/** Light through one map at a point of it. slope: metres of depth per metre sideways. */
float sunThrough( sampler2DShadow map, int i, vec3 at, vec2 slope, float turn ) {
	float texel = uCascadeSize[ i ].x, deep = uCascadeSize[ i ].y;
	float perMetre = 1.0 / ( texel * uCascadeSize[ i ].z );
	float steep = abs( slope.x ) + abs( slope.y );
	float widest = max( uSunWide * 60.0, texel * 1.5 );
	float wide = texel * 1.5;
	// The golden angle spreads the look-ups evenly over a disc, turned differently in each pixel.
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

/** 1 where the sun reaches a point of the city, 0 in full shadow. */
float sunReaches( sampler2DShadow map, vec3 at ) {
	// Measured from the eye, where the numbers are small enough to be exact.
	vec3 flatNormal = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) );
	float size = dot( flatNormal, flatNormal );
	vec3 facing = size > 1e-24
		? uSunFrame * ( vec4( flatNormal * inversesqrt( size ), 0.0 ) * viewMatrix ).xyz
		: vec3( 0, 0, 1 );
	// The surface itself is a plane in the map: knowing its slope keeps it from shading itself
	// without lifting its shadow off the ground.
	vec2 slope = clamp( facing.xy / max( abs( facing.z ), 0.08 ) * sign( facing.z ), -6.0, 6.0 );
	float noise = interleavedGradientNoise( gl_FragCoord.xy );
	for ( int i = 0; i < ${CASCADES}; i ++ ) {
		vec3 there = ( uCascade[ i ] * vec4( at, 1.0 ) ).xyz;
		vec2 off = abs( there.xy - 0.5 );
		float edge = max( off.x, off.y );
		// Near its border a map hands over to the next one bit by bit.
		if ( edge < 0.485 - noise * 0.05 && there.z < 1.0 )
			return sunThrough( map, i, vec3( there.xy, max( there.z, 0.0 ) ), slope, noise * PI2 );
	}
	return 1.0;
}
#endif
`;

const DIRECT_SHARE = /* glsl */ `
#if defined( OPAQUE ) && ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) )
	// The picture's alpha says how much of the light is not ambient, for the ambient occlusion.
	const vec3 asSeen = vec3( 0.2126, 0.7152, 0.0722 );
	float ambientLight = dot( reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular, asSeen );
	gl_FragColor.a = 1.0 - clamp( ambientLight / max( dot( outgoingLight, asSeen ), 1e-5 ), 0.0, 1.0 );
#endif
`;

const FOG_SHARE = /* glsl */ `
#if defined( USE_FOG ) && defined( OPAQUE )
	gl_FragColor.a = mix( gl_FragColor.a, 1.0, fogFactor );
#endif
`;

type Compile = Material['onBeforeCompile'];
let installed = false;

/** Changes three's shader pieces for the whole page, once. */
export function installSunlight(): void {
	if (installed) return;
	installed = true;
	ShaderChunk.shadowmap_pars_fragment += LOOKUP;
	const call = /getShadow\( directionalShadowMap\[ i \][^;]*?vDirectionalShadowCoord\[ i \] \)/;
	if (!call.test(ShaderChunk.lights_fragment_begin))
		throw new Error('three.js looks up its shadows differently now');
	ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace(
		call,
		'sunReaches( directionalShadowMap[ i ], vDirectionalShadowCoord[ i ].xyz )'
	);
	ShaderChunk.opaque_fragment += DIRECT_SHARE;
	ShaderChunk.fog_fragment += FOG_SHARE;
	Object.assign(shared, sunlight);
	bringAlong();
}

/** Hands the uniforms above to every material, also to those that change their own shader. */
function bringAlong(): void {
	const own = new WeakMap<Material, Compile>();
	const none: Compile = () => {};
	// A surface changed in layers comes by here once for each, the inmost first: what the gathering
	// writes into it wraps the whole shader, so it waits for the last.
	const open = new Set<Material>();
	Object.defineProperty(Material.prototype, 'onBeforeCompile', {
		configurable: true,
		get(this: Material): Compile {
			const inner = own.get(this) ?? none;
			const outer: Compile = (shader, renderer) => {
				const last = !open.has(this);
				open.add(this);
				try {
					inner.call(this, shader, renderer);
				} finally {
					if (last) open.delete(this);
				}
				Object.assign(shader.uniforms, sunlight);
				if (last) refine(this, shader);
			};
			// three tells programs apart by this text; the wrapper's own would be the same for all.
			outer.toString = () => inner.toString() + refinedAs(this);
			return outer;
		},
		set(this: Material, compile: Compile) {
			own.set(this, compile);
		}
	});
}
