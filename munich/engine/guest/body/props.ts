// What stands on the small stage: a floor, and things for hands and feet.
import {
	BoxGeometry,
	CylinderGeometry,
	Group,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	Object3D,
	PointLight
} from 'three';
import { frameOf, Garage } from '../../move/garage';
import { INKS } from '../../move/paint';
import { newPose } from '../../move/ride';
import { weathered } from '../../surface';
import { clothOf, paintOf } from '../../traffic/look/stuff';
import type { Grasp } from './doing';
import type { Prop } from './scenes';

const stuff = (color: string, roughness: number, metalness = 0) =>
	new MeshStandardMaterial({ color, roughness, metalness });
const STEEL = stuff('#c4c7cb', 0.3, 0.95);
const YELLOW = stuff('#d6a614', 0.4);
const STONE = stuff('#8d8980', 0.88);
const OAK = stuff('#7a5330', 0.45);
const DARK = stuff('#17181a', 0.6);
const WATER = stuff('#1c2b26', 0.08);

const box = (w: number, h: number, d: number, m: MeshStandardMaterial, at: number[], turn = 0) => {
	const mesh = new Mesh(new BoxGeometry(w, h, d), m);
	mesh.position.set(at[0]!, at[1]!, at[2]!);
	mesh.rotation.x = turn;
	return mesh;
};
/** A round bar from one place to another. */
function bar(a: number[], b: number[], r: number, m: MeshStandardMaterial): Mesh {
	const [x, y, z] = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
	const long = Math.hypot(x, y, z);
	const mesh = new Mesh(new CylinderGeometry(r, r, long, 20).rotateX(Math.PI / 2), m);
	mesh.position.set((a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2, (a[2]! + b[2]!) / 2);
	const to = new Object3D();
	to.position.copy(mesh.position);
	to.lookAt(b[0]!, b[1]!, b[2]!);
	mesh.quaternion.copy(to.quaternion);
	return mesh;
}

const MAKE: Record<Prop, () => Object3D[]> = {
	pole: () => [
		bar([0.3, 0, -0.42], [0.3, 2.2, -0.42], 0.017, YELLOW),
		box(2.4, 0.04, 3, stuff('#4b4d50', 0.75), [0, -0.019, -0.8])
	],
	button: () => [
		bar([0.26, 1.24, -0.44], [0.26, 1.24, -0.42], 0.022, stuff('#b11f16', 0.35)),
		box(0.09, 0.16, 0.02, DARK, [0.26, 1.24, -0.446])
	],
	stairs: () =>
		Array.from({ length: 14 }, (_, i) =>
			box(2.4, 0.165, 6, STONE, [0, 0.165 * (i + 0.5), -0.3 * (i + 1) - 3])
		),
	rail: () => [bar([0.42, 0.95 - 0.021, 0], [0.42, 0.95 - 0.021 + 4 * 0.55, -4], 0.021, STEEL)],
	kerb: () => [
		box(0.3, 0.12, 40, STONE, [0.65, -0.05, 0]),
		box(20, 0.02, 40, stuff('#3a3a3b', 0.93), [10.8, 0.002, 0])
	],
	bike: () => [
		bar([0.22, 1.09, -0.36], [0.41, 1.055, -0.295], 0.017, DARK),
		bar([-0.22, 1.09, -0.36], [-0.41, 1.055, -0.295], 0.017, DARK),
		bar([-0.22, 1.09, -0.36], [0.22, 1.09, -0.36], 0.011, STEEL),
		box(0.26, 0.24, 0.52, stuff('#6b1311', 0.25), [0, 0.86, -0.28]),
		box(0.28, 0.1, 0.7, DARK, [0, 0.74, 0.34])
	],
	boat: () => [
		box(1.1, 0.03, 0.3, OAK, [0, 0.305, 0.02]),
		box(0.05, 0.5, 4, OAK, [0.6, 0.25, -0.4]),
		box(0.05, 0.5, 4, OAK, [-0.6, 0.25, -0.4]),
		bar([0.6, 0.485, 2], [0.6, 0.485, -2.4], 0.03, OAK),
		bar([-0.6, 0.485, 2], [-0.6, 0.485, -2.4], 0.03, OAK),
		box(1.2, 0.02, 4, OAK, [0, 0.012, -0.4]),
		box(60, 0.02, 60, WATER, [0, 0.001, 0])
	],
	pane: () => [
		box(4, 3.2, 0.2, stuff('#b7a98c', 0.9), [0, 1.6, -1.22]),
		box(1.8, 1.6, 0.02, stuff('#07090c', 0.06), [0, 1.5, -1.11]),
		box(1.96, 0.08, 0.06, OAK, [0, 0.66, -1.1]),
		box(1.96, 0.08, 0.06, OAK, [0, 2.34, -1.1]),
		box(0.08, 1.76, 0.06, OAK, [0.94, 1.5, -1.1]),
		box(0.08, 1.76, 0.06, OAK, [-0.94, 1.5, -1.1])
	],
	moto: () => {
		const garage = new Garage(2);
		const paint = paintOf(0.3);
		['motorcycle', 'rider'].forEach((model, id) => {
			garage.show(id, model);
			garage.turn(id, 0, 0, 0, 0);
			garage.dress(id, id ? clothOf(0.4) : paint, 0.4);
			garage.write(id, INKS);
			garage.put(id, frameOf({ ...newPose(), fz: -1 }, 0, new Matrix4()));
		});
		garage.send(2.2);
		return [garage.mesh];
	},
	puddle: () => [box(20, 0.01, 20, weathered(stuff('#3a3a3b', 0.75)), [0, 0.0, 0])]
};

export class Props {
	readonly group = new Group();
	private readonly made = new Map<Prop, Group>();
	readonly lamp = new PointLight('#ffe2bd', 0, 9);
	/** Oar handles, which go with the hands. */
	readonly oars = [
		bar([0, 0, -0.1], [0, 0, 0.9], 0.019, OAK),
		bar([0, 0, -0.1], [0, 0, 0.9], 0.019, OAK)
	];

	constructor() {
		this.group.add(box(60, 1, 60, stuff('#77736b', 0.9), [0, -0.5, 0]), ...this.oars, this.lamp);
		this.group.traverse(casts);
	}
	show(props: readonly Prop[], lamp?: readonly [number, number, number]): void {
		this.lamp.intensity = lamp ? 5 : 0;
		if (lamp) this.lamp.position.set(...lamp);
		for (const name of props) {
			if (this.made.has(name)) continue;
			const group = new Group().add(...MAKE[name]());
			group.traverse(casts);
			this.made.set(name, group);
			this.group.add(group);
		}
		for (const [name, group] of this.made) group.visible = props.includes(name);
		for (const oar of this.oars) oar.visible = false;
	}
	/** Lays both oars into the hands that hold them. */
	row(hands: readonly Grasp[], rows: boolean): void {
		hands.forEach(({ at, way }, s) => {
			const oar = this.oars[s]!;
			oar.visible = rows;
			// A bar was made lying along z; the hand's side is its middle.
			oar.position.set(-at[0], at[1], -at[2]);
			oar.lookAt(-at[0] - way[0], at[1] + way[1], -at[2] - way[2]);
			oar.translateZ(0.4);
		});
	}
}
const casts = (o: Object3D) => {
	o.castShadow = true;
	o.receiveShadow = true;
};
