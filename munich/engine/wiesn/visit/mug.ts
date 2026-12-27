// The walker's own glass as a picture: the same glass, beer and foam as everybody else's in the
// hall (inside/life/glasses.ts), only that it is told where it is by the walker's hand.
import { type BufferGeometry, Group, Matrix4, Mesh, type MeshStandardMaterial } from 'three';
import { frameOf } from '../../guest/body/doing';
import { newPose } from '../../move/ride';
import type { Quality } from '../../part';
import type { HallLight } from '../inside/hall/light';
import { MUG } from '../inside/life/mug';
import { beer, beerShape, shell, shellShape } from '../inside/life/glasses';
import type { Tent } from '../site';
import { tentSeats } from './benches';
import { glassAt, newGlass } from './gesture';
import { tab } from './tab';

const f = (v: number) => v.toFixed(5);
const HEAD = /* glsl */ `
in vec2 aPart;
varying vec3 vMug;
varying vec3 vMugTurn;
varying vec4 vFill;
flat varying float vMugKind;
flat varying float vMugSeed;
/** Where the walker holds it, how full it is, and whether it stands on the boards. */
uniform mat4 uOwnMug;
uniform vec2 uOwnFill;`;
/** The same beer as in inside/life/glass.glsl.ts: level however the glass is tipped. */
const BODY = /* glsl */ `
	mat3 stood = mat3(uOwnMug);
	float level = uOwnFill.x;
	vec3 v = position;
	vec3 out_ = normal;
	vec3 up = vec3(stood[0].y, stood[1].y, stood[2].y);
	float lean_ = -(up.x * v.x + up.z * v.z) / max(up.y, 0.18);
	float full_ = ${f(MUG.foot)} + level * ${f(MUG.line - MUG.foot)};
	float top = clamp(full_ + lean_, ${f(MUG.foot)}, ${f(MUG.high - 0.002)});
	float foam = level < 0.02 ? 0.002 : 0.005 + 0.03 * level * level;
	float crown = clamp(top + foam, 0.0, ${f(MUG.high)});
	if (aPart.x < 0.5) v.y = mix(${f(MUG.foot)}, top, aPart.y);
	else if (aPart.x < 1.5) {
		float round_ = 1.0 - dot(v.xz, v.xz) / ${f(MUG.r ** 2)};
		v.y = mix(top, crown + (level > 0.93 ? 0.014 : 0.002) * round_, aPart.y);
	}
	if (aPart.x == 3.0) v *= uOwnFill.y;
	vMug = v;
	vMugTurn = out_;
	vFill = vec4(top, crown, level, aPart.x);
	vMugKind = 0.0;
	vMugSeed = 0.37;
	placeNow = uOwnMug[3].xyz + stood * v;
	normalNow = stood * out_;`;

const [frame, own] = [new Matrix4(), new Matrix4()];
const pose = newPose();
const glass = newGlass();

/** Where the glass is in the city at a second; false while there is none. */
export function mugAt(time: number, out: Matrix4): boolean {
	const { cup } = tab;
	if (!cup || !glassAt(tab, time, glass)) return false;
	const seat = tentSeats.seatsOf(cup.hall.tent).find((s) => s.place === cup.place);
	if (!seat) return false;
	seat.offer.pose(time, 0, pose);
	const { foot, tip, handle } = glass;
	const [c, s] = [Math.cos(tip), Math.sin(tip)];
	const [hx, , hz] = handle;
	// Up leans towards the face; the handle stays level but for that; the third is square to both.
	const long = Math.hypot(hx, hz * c, hz * s);
	const [ax, ay, az] = [hx / long, (-hz * s * c) / long, (hz * c * c) / long];
	const n = Math.hypot(ax, ay, az);
	const x = [ax / n, ay / n, az / n] as const;
	const y = [0, c, s] as const;
	const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
	own.set(
		...([x[0], y[0], z[0]!, foot[0]] as const),
		...([x[1], y[1], z[1]!, foot[1]] as const),
		...([x[2], y[2], z[2]!, foot[2]] as const),
		...([0, 0, 0, 1] as const)
	);
	out.multiplyMatrices(frameOf(pose, frame), own);
	return true;
}

/** Hangs in the city's own metres. It is only made for the hall in which somebody has ordered. */
export class OwnMug {
	readonly object = new Group();
	private light?: HallLight;
	private readonly uniforms = {
		uOwnMug: { value: new Matrix4() },
		uOwnFill: { value: [1, 1] }
	};
	private shapes?: [BufferGeometry, BufferGeometry];

	constructor() {
		this.object.name = 'own litre';
	}

	private make(light: HallLight): void {
		this.clear();
		this.light = light;
		this.shapes ??= [beerShape(36, 8), shellShape(56)];
		const place = { name: 'own ', head: HEAD, body: BODY };
		const skins = [beer(this.uniforms, light, false, place), shell(this.uniforms, light, place)];
		skins.forEach((skin, i) => {
			const mesh = new Mesh(this.shapes![i], skin);
			mesh.frustumCulled = false;
			mesh.renderOrder = i ? 4 : 0;
			this.object.add(mesh);
		});
	}
	private clear(): void {
		for (const mesh of this.object.children as Mesh[])
			(mesh.material as MeshStandardMaterial).dispose();
		this.object.clear();
		this.light = undefined;
	}

	/** `lit` gives the light of a hall that stands, or nothing. */
	update(time: number, _quality: Quality, lit: (tent: Tent) => HallLight | undefined): void {
		const { cup } = tab;
		const light = cup ? lit(cup.hall.tent) : undefined;
		if (!light) {
			this.object.visible = false;
			if (this.light) this.clear();
			return;
		}
		if (light !== this.light) this.make(light);
		this.object.visible = mugAt(time, this.uniforms.uOwnMug.value);
		this.uniforms.uOwnFill.value[0] = tab.level(time);
		this.uniforms.uOwnFill.value[1] = glass.stands ? 1 : 0;
	}
	dispose(): void {
		this.clear();
		for (const s of this.shapes ?? []) s.dispose();
	}
}
