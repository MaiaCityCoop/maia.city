// Everybody further off than the bodies: a small picture each, turned to the viewer, thousands in
// one draw call. Each sways, stands up and lifts its glass by the same poses as the bodies do, so
// that nobody jumps when one comes nearer.
import {
	DoubleSide,
	DynamicDrawUsage,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	type IUniform,
	Mesh,
	MeshStandardMaterial,
	type WebGLRenderTarget
} from 'three';
import { graft } from '../../../people/graft';
import { SHEEN } from '../../../people/skin';
import { weathered } from '../../../surface';
import { type HallLight, inHall } from '../hall/light';
import { WIDTH } from './clips';
import { afterHall } from './glasses';
import { HALL_PERSON } from './person.glsl';
import { PICTURE_GLSL, SIDES } from './pictures';

/** Skin in the light of cloth and bulbs: redder than in the street, and pale skin less bright, or
 * faces under a warm lamp go orange. */
export const FLUSHED = /* glsl */ `
vec3 flushed(vec3 skin) {
	float pale = smoothstep(0.05, 0.36, dot(skin, vec3(0.3, 0.59, 0.11)));
	return skin * mix(vec3(0.95, 0.84, 0.9), vec3(0.74, 0.555, 0.63), pale);
}`;
const HEAD = /* glsl */ `
in float aNumber;
uniform sampler2D uMoments;
${HALL_PERSON}
${PICTURE_GLSL}
vec3 colourOf(float packedColour) {
	int c = int(packedColour);
	return pow(vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0, vec3(2.2));
}
varying vec2 vPicture;
varying vec3 vSkin, vHair, vTop, vBottom, vAccentColour, vShirt;
varying vec3 vRightward, vUpright, vToward;
varying float vLow;
${FLUSHED}
`;
const BODY = /* glsl */ `
	int id = int(aNumber);
	Person p = personAt(id, uTime);
	int moment = int(texelFetch(uMoments, ivec2(int(p.mixed > 0.5 ? p.rowB : p.rowA), 0), 0).r);
	int kind = int(row(id, 2).y);
	vec3 frame = FRAMES[moment / 4];
	vec3 view = p.at + vec3(0.0, frame.z, 0.0) - cameraPosition;
	float yaw = atan(view.x, -view.z);
	int side = int(mod(floor((p.heading - yaw) / 6.28318531 * ${SIDES}.0 + 0.5), ${SIDES}.0));
	vec2 corner = vec2(float(gl_VertexID % 2), float(gl_VertexID / 2));
	vRightward = vec3(cos(yaw), 0.0, sin(yaw));
	vToward = -normalize(vec3(view.x, clamp(view.y, -length(view.xz) * 0.6, length(view.xz) * 0.2), view.z));
	vUpright = cross(vToward, vRightward);
	placeNow = p.at + vec3(0.0, frame.z * p.scale + (1.0 - p.scale) * p.from, 0.0)
		+ (vRightward * (corner.x - 0.5) * frame.x + vUpright * (corner.y - 0.5) * frame.y) * p.scale;
	float high = placeNow.y - p.at.y;
	placeNow += facing(vec3(p.sway * lineOf(p, 49).w * 0.105 * max(high - p.seat, 0.0), 0.0, 0.0), p.heading);
	normalNow = vToward;
	vLow = high;
	vPicture = (cellOf(moment, kind, side) + corner) / PICTURES;
	vec4 first = row(id, 3), second = row(id, 4);
	vSkin = flushed(colourOf(first.x));
	vHair = colourOf(first.y);
	vTop = colourOf(first.z);
	vBottom = colourOf(first.w);
	vShirt = colourOf(second.y);
	vAccentColour = kind == 0 ? colourOf(second.z) : kind == 1 ? mix(colourOf(second.w), vShirt, 0.5) : colourOf(second.w);
`;
export class FarGuests {
	readonly mesh: Mesh;
	private readonly at: InstancedBufferAttribute;
	count = 0;

	constructor(
		most: number,
		pictures: WebGLRenderTarget,
		uniforms: Record<string, IUniform>,
		light: HallLight
	) {
		const g = new InstancedBufferGeometry();
		this.at = new InstancedBufferAttribute(new Float32Array(most), 1);
		this.at.setUsage(DynamicDrawUsage);
		g.setAttribute('aNumber', this.at);
		g.setIndex([0, 1, 3, 0, 3, 2]);
		const all = {
			uGuestCloth: { value: pictures.textures[0]! },
			uGuestFacing: { value: pictures.textures[1]! }
		};
		this.mesh = new Mesh(g, skinOf({ ...uniforms, ...all }, light));
		this.mesh.frustumCulled = false;
		this.mesh.matrixAutoUpdate = false;
	}
	begin(): void {
		this.count = 0;
	}
	put(who: number): void {
		this.at.array[this.count++] = who;
	}
	end(): void {
		(this.mesh.geometry as InstancedBufferGeometry).instanceCount = this.count;
		this.mesh.visible = this.count > 0;
		this.at.clearUpdateRanges();
		this.at.addUpdateRange(0, this.count);
		this.at.needsUpdate = true;
	}
	dispose(): void {
		this.mesh.geometry.dispose();
		(this.mesh.material as MeshStandardMaterial).dispose();
	}
}

function skinOf(uniforms: Record<string, IUniform>, light: HallLight): MeshStandardMaterial {
	const m = weathered(
		new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide, alphaToCoverage: true }),
		{
			...{ soak: 0, film: 0, snow: false },
			head: /* glsl */ `uniform sampler2D uGuestCloth;
uniform sampler2D uGuestFacing;
varying vec2 vPicture;
varying vec3 vSkin, vHair, vTop, vBottom, vAccentColour, vShirt, vRightward, vUpright, vToward;
varying float vLow;`,
			colour: /* glsl */ `
			vec4 cloth = texture2D(uGuestCloth, vPicture);
			if (cloth.a < 0.12) discard;
			vec4 way = texture2D(uGuestFacing, vPicture);
			vec3 part = cloth.rgb / cloth.a;
			float accent = clamp(way.a / cloth.a, 0.0, 1.0);
			float rest = clamp(1.0 - part.r - part.g - part.b - accent, 0.0, 1.0);
			diffuseColor.rgb = vTop * part.r + vBottom * part.g + vSkin * part.b + vAccentColour * accent + vHair * rest;
			diffuseColor.rgb = diffuseColor.rgb * 0.95 + 0.008;
			diffuseColor.a = smoothstep(0.12, 0.7, cloth.a);`
		}
	);
	graft(m, {
		...{ name: 'far guests', uniforms, head: HEAD, body: BODY },
		normal: /* glsl */ `
		vec3 faces = way.xyz / cloth.a * 2.0 - 1.0;
		vec3 inCity = normalize(vRightward * faces.x + vUpright * faces.y + vToward * (faces.z + 0.25));
		normal = normalize((viewMatrix * vec4(inCity, 0.0)).xyz);`,
		light: SHEEN
	});
	inHall(m, light);
	return afterHall(m, 'crowd shade', CROWD_SHADE);
}
/** Between so many people little light gets down to the knees, and dark cloth stays dark: the city
 * lifts it out of the shade of a street (SHEEN), which nothing does in here. */
export const CROWD_SHADE = /* glsl */ `
	reflectedLight.indirectDiffuse *= 0.12 + 0.88 * smoothstep(0.3, 1.3, vLow);
	reflectedLight.indirectDiffuse /= 1.0 + 1.5 * (1.0 - smoothstep(0.02, 0.12, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))));`;
export { WIDTH };
