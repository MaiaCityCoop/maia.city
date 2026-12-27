// Everyone further off: one flat picture each, turned to the eye, all in one drawing. Size, colours
// and light are those of the bodies, so nobody sees where one ends and the other begins. From far
// over the city every third stands for three.
import {
	DoubleSide,
	Frustum,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	type IUniform,
	Box3,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	type PerspectiveCamera
} from 'three';
import { graft } from '../../people/graft';
import { SHEEN } from '../../people/skin';
import { weathered } from '../../surface';
import { FAN, WEARS } from './fan.glsl';
import { standing } from './near';
import { PAINT_OF } from './paint.glsl';
import { COLUMNS, LINES, PICTURE_GLSL, type Pictures } from './pictures';
import type { Table } from './table';

/** Metres from which on only every third is drawn, three times as wide. */
const THIN = 330;

const HEAD = /* glsl */ `
in float aNumber;
uniform vec3 uEye;
uniform float uBodies, uThin;
${FAN}
${PICTURE_GLSL}
${PAINT_OF}
varying vec2 vPicture;
varying vec3 vSkin, vHair, vTop, vBottom, vScarf;
varying vec3 vRightward, vUpright, vToward;
varying vec4 vStand;
varying float vLamp;
`;
const BODY = /* glsl */ `
	int id = int(aNumber);
	Fan p = fanAt(id);
	vec3 view = p.at + vec3(0.0, 0.9, 0.0) - uEye;
	float yaw = atan(view.x, -view.z), down = atan(-view.y, max(length(view.xz), 0.0001));
	bool above = down > 0.42;
	vec2 cell = cellOf(p.most, p.heading - yaw, p.most == p.a ? p.pa : p.pb, above);
	vec2 corner = vec2(float(gl_VertexID % 2), float(gl_VertexID / 2));
	vec3 rightward = vec3(cos(yaw), 0.0, sin(yaw)), toward = -normalize(view), upright = cross(toward, rightward);
	vec4 first = row(id, 0);
	// The same point the list of near ones measures from, so everybody is drawn just once.
	float size = distance(first.xyz + vec3(0.0, 0.9, 0.0), uEye) < uBodies ? 0.0 : p.scale;
	vec3 middle = p.at + vec3(0.0, MIDDLE * p.scale, 0.0);
	placeNow = middle + (rightward * (corner.x - 0.5) * PICTURE.x * uThin + upright * (corner.y - 0.5) * PICTURE.y) * size;
	normalNow = toward;
	vPicture = (cell + corner) / PICTURES;
	mat3 turned = mat3(modelMatrix);
	vRightward = turned * rightward;
	vUpright = turned * upright;
	vToward = turned * toward;
	int wears = int(p.looks.w);
	vSkin = paintOf(id, 0);
	vTop = (wears & ${WEARS.vest}) > 0 ? vec3(0.62, 0.78, 0.03) : paintOf(id, 2);
	vBottom = paintOf(id, 3);
	vec3 accent = paintOf(id, 6);
	vHair = (wears & ${WEARS.hat}) > 0 ? paintOf(id, 7) : (wears & ${WEARS.hood}) > 0 ? vTop : paintOf(id, 1);
	// Bars of white make a scarf pale from far away.
	vScarf = (wears & ${WEARS.scarf}) > 0 || p.most == SCARF ? mix(accent, vec3(0.78), 0.42) : vTop;
	vStand = vec4((corner.y - 0.5) * PICTURE.y * size + MIDDLE * p.scale, p.sky, 0.0, 0.0);
	vLamp = p.most == FILM ? 1.0 : 0.0;
`;
const READ = /* glsl */ `
const vec2 PICTURES = vec2(${COLUMNS}.0, ${LINES}.0);
uniform sampler2D uCloth;
uniform sampler2D uFacing;
uniform float uFlood;
varying vec2 vPicture;
varying vec3 vSkin, vHair, vTop, vBottom, vScarf, vRightward, vUpright, vToward;
varying vec4 vStand;
varying float vLamp;
`;
const COLOUR = /* glsl */ `
	vec4 cloth = texture2D(uCloth, vPicture);
	if (cloth.a < 0.12) discard;
	vec4 way = texture2D(uFacing, vPicture);
	vec3 part = cloth.rgb / cloth.a;
	float scarf = clamp(way.a / cloth.a, 0.0, 1.0);
	float rest = clamp(1.0 - part.r - part.g - part.b - scarf, 0.0, 1.0);
	diffuseColor.rgb = vTop * part.r + vBottom * part.g + vSkin * part.b + vScarf * scarf + vHair * rest;
	diffuseColor.rgb = diffuseColor.rgb * 0.95 + 0.03;
	diffuseColor.a = smoothstep(0.12, 0.7, cloth.a);
`;

export class Far {
	readonly mesh: Mesh<InstancedBufferGeometry, MeshStandardMaterial>;
	private readonly numbers: Float32Array;
	private readonly attribute: InstancedBufferAttribute;
	private readonly view = new Frustum();
	private readonly lens = new Matrix4();
	private readonly box = new Box3();
	private readonly own = { uThin: { value: 1 }, uBodies: { value: 0 } };
	count = 0;

	constructor(
		private readonly table: Table,
		pictures: Pictures,
		uniforms: Record<string, IUniform>,
		clips: { scarf: number; film: number }
	) {
		const geometry = new InstancedBufferGeometry();
		this.numbers = new Float32Array(table.wearer.length);
		this.attribute = new InstancedBufferAttribute(this.numbers, 1);
		this.attribute.setUsage(35048);
		geometry.setAttribute('aNumber', this.attribute);
		geometry.setIndex([0, 1, 3, 0, 3, 2]);
		geometry.setDrawRange(0, 6);
		const [cloth, facing] = pictures.target.textures;
		const own = { uCloth: { value: cloth! }, uFacing: { value: facing! } };
		const material = graft(
			weathered(
				new MeshStandardMaterial({ roughness: 0.92, side: DoubleSide, alphaToCoverage: true }),
				{ soak: 0.2, film: 0.6, snow: false, head: READ, colour: COLOUR }
			),
			{
				name: 'stadium far crowd',
				uniforms: { ...uniforms, ...own, ...this.own },
				head: `const int SCARF = ${clips.scarf}, FILM = ${clips.film};\n${HEAD}`,
				body: BODY,
				normal: /* glsl */ `
				vec3 turned = way.xyz / cloth.a * 2.0 - 1.0;
				vec3 inCity = normalize(vRightward * turned.x + vUpright * turned.y + vToward * (turned.z + 0.25));
				normal = normalize((viewMatrix * vec4(inCity, 0.0)).xyz);`,
				light: /* glsl */ `
				float full_ = mix(0.3, 1.0, smoothstep(0.25, 1.3, vStand.x));
				reflectedLight.indirectDiffuse *= 1.12 * full_;
				reflectedLight.directDiffuse *= mix(1.0, full_, 0.35);
				${SHEEN}
				// The screen of a phone held up at night.
				totalEmissiveRadiance += vec3(0.5, 0.62, 0.8) * vLamp * uFlood
					* smoothstep(0.1, 0.03, length((vPicture * PICTURES - floor(vPicture * PICTURES) - vec2(0.55, 0.68)) * vec2(1.5, 2.25)));`
			}
		);
		this.mesh = new Mesh(geometry, standing(material));
		this.mesh.frustumCulled = false;
		this.mesh.matrixAutoUpdate = false;
		this.mesh.receiveShadow = true;
	}

	update(
		camera: PerspectiveCamera,
		parent: Matrix4,
		far: number,
		bodies: number,
		here: (i: number) => boolean,
		walking: readonly number[]
	): void {
		const { box, numbers } = this;
		this.lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		this.view.setFromProjectionMatrix(this.lens.multiply(parent));
		const step = far > THIN ? 3 : 1;
		this.own.uThin.value = step > 1 ? 2.2 : 1;
		this.own.uBodies.value = bodies;
		let n = 0;
		for (const { from, to, min, max } of this.table.folk.cells) {
			box.min.set(min[0] - 1, min[1] - 1, min[2] - 1);
			box.max.set(max[0] + 1, max[1] + 3, max[2] + 1);
			if (!this.view.intersectsBox(box)) continue;
			for (let i = from; i < to; i++) if (i % step === 0 && here(i)) numbers[n++] = i;
		}
		for (const i of walking) numbers[n++] = i;
		this.count = n;
		this.mesh.geometry.instanceCount = n;
		this.mesh.visible = n > 0;
		if (!n) return;
		this.attribute.clearUpdateRanges();
		this.attribute.addUpdateRange(0, n);
		this.attribute.needsUpdate = true;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}
}
