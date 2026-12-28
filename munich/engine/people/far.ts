// Everyone further off: one flat picture each, turned to the viewer, all of them in one call. The
// graphics card finds the people by itself, so ten thousand cost no more work here than one. Under
// every pair of feet, near or far, lies a soft shadow that ties it to the ground.
import {
	Box3,
	DoubleSide,
	Frustum,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	type IUniform,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	type OrthographicCamera,
	ShaderMaterial,
	type WebGLRenderTarget
} from 'three';
import type { Frame } from '../part';
import { Movers } from '../render/gather/movers';
import { shared, weathered } from '../surface';
import { HEAVIER, MEAN_WEIGHT, MEASURED } from './build';
import { graft, shadowOf } from './graft';
import { clip } from './motion/clips';
import { BODIES, SHADOWS } from './near';
import { WHERE } from './people-glsl';
import { PICTURE_GLSL } from './pictures';
import { SHEEN } from './skin';
import { type People, THINNED } from './table';

const COLOUR_OF = /* glsl */ `
vec3 colourOf(float packedColour) {
	int c = int(packedColour);
	return pow(vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0, vec3(2.2));
}`;

const HEAD = /* glsl */ `
in float aNumber;
${WHERE}
${PICTURE_GLSL}
${COLOUR_OF}
varying vec2 vPicture;
varying vec3 vSkin, vHair, vTop, vBottom, vAccentColour;
varying vec3 vRightward, vUpright, vToward;
`;
/** `eye` differs between the picture and the shadow pass, the rest is the same. */
const BODY = (eye: string, near: string) => /* glsl */ `
	int id = int(aNumber);
	Person p = personAt(id, uTime);
	vec3 view = ${eye};
	float flatView = max(length(view.xz), 0.0001);
	float down = atan(-view.y, flatView);
	float yaw = atan(view.x, -view.z);
	bool above = down > LOOKDOWN;
	int kinds = int(p.looks.w);
	int kind = p.umbrella ? (kinds / 64) % 64 : kinds % 64;
	bool mirrored;
	vec2 cell = cellOf(kind, p.heading - yaw, p.phase, above, mirrored);
	vec2 corner = vec2(float(gl_VertexID % 2), float(gl_VertexID / 2));
	vRightward = vec3(cos(yaw), 0.0, sin(yaw));
	vToward = -normalize(view);
	vUpright = cross(vToward, vRightward);
	vec3 middle = p.at + vec3(sin(p.heading), 0.0, -cos(p.heading)) * aheadOf(kind) * p.scale;
	middle.y += MIDDLE * p.scale;
	float size = p.here && !(${near}) ? p.scale : 0.0;
	// Pictures are of people of mean weight.
	float whole = floor(p.looks.y / 2.0), weight = (p.looks.y - 2.0 * whole - 1.0) / ${HEAVIER};
	float broad = whole >= ${MEASURED}.0 ? 1.0 + 0.045 * (weight - ${MEAN_WEIGHT}) : 1.0;
	placeNow = middle + (vRightward * (corner.x - 0.5) * PICTURE.x * broad + vUpright * (corner.y - 0.5) * PICTURE.y) * size;
	normalNow = vToward;
	vPicture = (cell + vec2(mirrored ? 1.0 - corner.x : corner.x, corner.y)) / PICTURES;
	if (mirrored) vRightward = -vRightward;
	vec4 first = row(id, 3), second = row(id, 4);
	vSkin = colourOf(first.x);
	vHair = colourOf(first.y);
	// The pictures all have hair: where it is gone or thin, it has the colour of skin or nearly so.
	int thin = (kinds / ${THINNED}) % 8;
	vHair = mix(vHair, vSkin, thin == 3 ? 0.88 : thin == 1 ? 0.6 : thin == 2 ? 0.3 : thin == 4 ? 0.2 : 0.0);
	vTop = colourOf(first.z);
	vBottom = colourOf(first.w);
	vAccentColour = colourOf(second.w);
`;

const READ = /* glsl */ `
uniform sampler2D uCloth;
uniform sampler2D uFacing;
varying vec2 vPicture;
`;

/** Metres around the camera in which people behind it count too, because their shadows show. */
const AROUND = 125;
/** From the street nobody sees who walks this far off: houses stand between, and they are dots. */
const BEYOND = 750;
/** The spread of a stride and an umbrella, on top of where a block's people can be. */
const EDGE = 2;

/** Who is worth a picture right now: whole blocks of people in view, without asking for each one. */
export class Shown {
	readonly geometry = new InstancedBufferGeometry();
	private readonly numbers: Float32Array;
	private readonly attribute: InstancedBufferAttribute;
	private readonly range = { start: 0, count: 0 };
	private readonly view = new Frustum();
	private readonly lens = new Matrix4();
	private readonly box = new Box3();
	count = 0;

	constructor(private people: People) {
		this.numbers = new Float32Array(people.list.length);
		this.attribute = new InstancedBufferAttribute(this.numbers, 1);
		this.attribute.setUsage(35048);
		this.geometry.setAttribute('aNumber', this.attribute);
		this.geometry.setIndex([0, 1, 3, 0, 3, 2]);
		this.geometry.setDrawRange(0, 6);
	}

	update({ camera, above }: Frame, crowd: Float32Array): void {
		const { people, box } = this;
		const { x, y, z } = camera.position;
		this.lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		this.view.setFromProjectionMatrix(this.lens);
		const near = above < AROUND ? AROUND : 0;
		const most = above < 30 ? BEYOND : Number.POSITIVE_INFINITY;
		this.count = 0;
		for (const b of people.blocks) {
			box.min.set(b.minX - EDGE, y - above - 60, b.minZ - EDGE);
			box.max.set(b.maxX + EDGE, y - above + 60, b.maxZ + EDGE);
			const dx = Math.max(box.min.x - x, x - box.max.x, 0);
			const dz = Math.max(box.min.z - z, z - box.max.z, 0);
			const far = Math.hypot(dx, dz);
			if (far > most || (far > near && !this.view.intersectsBox(box))) continue;
			for (let i = b.from; i < b.to; i++)
				if (people.rank(i) < crowd[people.scene[i]!]!) this.numbers[this.count++] = i;
		}
		this.geometry.instanceCount = this.count;
		this.range.count = this.count;
		this.attribute.updateRanges.length = 0;
		this.attribute.updateRanges.push(this.range);
		this.attribute.needsUpdate = this.count > 0;
	}
}

export function farPeople(
	shown: Shown,
	pictures: WebGLRenderTarget,
	uniforms: Record<string, IUniform>
): Mesh {
	const all = {
		...uniforms,
		uCloth: { value: pictures.textures[0]! },
		uFacing: { value: pictures.textures[1]! }
	};
	const near = `distance(p.at + vec3(0.0, 0.9, 0.0), cameraPosition) < ${BODIES}.0`;
	const material = graft(
		weathered(
			new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide, alphaToCoverage: true }),
			{
				soak: 0.3,
				film: 0.6,
				snow: false,
				head: `${READ}
varying vec3 vSkin, vHair, vTop, vBottom, vAccentColour, vRightward, vUpright, vToward;
float gAccent;`,
				colour: /* glsl */ `
				vec4 cloth = texture2D(uCloth, vPicture);
				if (cloth.a < 0.12) discard;
				vec4 way = texture2D(uFacing, vPicture);
				vec3 part = cloth.rgb / cloth.a;
				gAccent = clamp(way.a / cloth.a, 0.0, 1.0);
				float rest = clamp(1.0 - part.r - part.g - part.b - gAccent, 0.0, 1.0);
				diffuseColor.rgb = vTop * part.r + vBottom * part.g + vSkin * part.b + vAccentColour * gAccent + vHair * rest;
				// As near by: no cloth is so black that it sends back nothing.
				diffuseColor.rgb = diffuseColor.rgb * 0.95 + 0.03;
				diffuseColor.a = smoothstep(0.12, 0.7, cloth.a);`
			}
		),
		{
			name: 'far people',
			uniforms: all,
			head: HEAD,
			body: BODY('p.at + vec3(0.0, 0.9, 0.0) - cameraPosition', near),
			normal: /* glsl */ `
			vec3 turned = way.xyz / cloth.a * 2.0 - 1.0;
			vec3 inCity = normalize(vRightward * turned.x + vUpright * turned.y + vToward * (turned.z + 0.25));
			normal = normalize((viewMatrix * vec4(inCity, 0.0)).xyz);`,
			// As near by, the paving throws light back up.
			light: `reflectedLight.indirectDiffuse *= 1.24;${SHEEN}`
		}
	);
	// Nobody tells of each of them. Whoever stands does not need it.
	new Movers(false).drawnBy(material, 'mover = row(int(aNumber), 1).x > 0.0 ? -1 : 0;');
	const mesh = new Mesh(shown.geometry, material);
	mesh.frustumCulled = false;
	mesh.matrixAutoUpdate = false;
	mesh.receiveShadow = true;
	mesh.castShadow = true;
	// Seen from the sun: its rays run along the shadow camera's own view.
	mesh.customDepthMaterial = shadowOf({
		name: 'far people',
		uniforms: { ...all, uEye: uniforms.uEye! },
		head: `uniform vec3 uEye;\n${HEAD}`,
		body: BODY(
			'-vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])',
			`distance(p.at + vec3(0.0, 0.9, 0.0), uEye) < ${SHADOWS}.0 && uEye.y < ${BODIES + 4}.0 + p.at.y`
		),
		cut: { head: READ, body: 'if (texture2D(uCloth, vPicture).a < 0.5) discard;' }
	});
	// The nearest map belongs to the bodies, and one that covers half the city shows no person.
	mesh.onBeforeShadow = (_r, _o, _c, view) => {
		const { right } = view as OrthographicCamera;
		mesh.geometry.instanceCount = right < 36 || right > 170 ? 0 : shown.count;
	};
	mesh.onAfterShadow = () => {
		mesh.geometry.instanceCount = shown.count;
	};
	return mesh;
}

/** The dark under everybody's feet that no shadow map is fine enough for. */
export function footShadows(shown: Shown, uniforms: Record<string, IUniform>): Mesh {
	const material = new ShaderMaterial({
		uniforms: { ...uniforms, uTime: shared.uTime },
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetFactor: -2,
		polygonOffsetUnits: -4,
		vertexShader: /* glsl */ `
			uniform float uTime;
			in float aNumber;
			out vec2 vAt;
			out float vDark;
			${WHERE}
			void main() {
				Person p = personAt(int(aNumber), uTime);
				vec2 corner = vec2(float(gl_VertexID % 2), float(gl_VertexID / 2)) * 2.0 - 1.0;
				float far = distance(p.at, cameraPosition);
				bool dog = p.clip == ${clip('dogWalk')} || p.clip == ${clip('dogStand')};
				vec2 size = (dog ? vec2(0.22, 0.42) : p.clip > 4 && p.clip < 8 ? vec2(0.42, 0.55) : vec2(0.36, 0.42)) * p.scale;
				if (!p.here || far > 420.0) size = vec2(0.0);
				vec2 flatAt = corner * size;
				float c = cos(p.heading), s = sin(p.heading);
				vec3 at = p.at + vec3(c * flatAt.x - s * flatAt.y, 0.015, s * flatAt.x + c * flatAt.y);
				vAt = corner;
				vDark = 0.5 * smoothstep(420.0, 260.0, far);
				gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
			}`,
		fragmentShader: /* glsl */ `
			in vec2 vAt;
			in float vDark;
			void main() {
				float d = dot(vAt, vAt);
				if (d > 1.0) discard;
				gl_FragColor = vec4(0.0, 0.0, 0.0, vDark * (1.0 - d) * (1.0 - d * 0.4));
			}`
	});
	const mesh = new Mesh(shown.geometry, material);
	mesh.frustumCulled = false;
	mesh.matrixAutoUpdate = false;
	mesh.renderOrder = 2;
	return mesh;
}
