// Every stop of a tram or bus as it stands in the street. Far off two plain models are enough; near
// the eye there are the fine ones, and what is printed on them can be read.
import {
	type BufferGeometry,
	Group,
	InstancedMesh,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	Vector3
} from 'three';
import { readStands } from '..';
import type { Frame, Part } from '../../part';
import type { Kit } from '../../parts';
import { roads } from '../../render/carry';
import { bareOf, bridged } from '../../riverside/decks';
import { weathered } from '../../surface';
import { live } from '../live';
import { board, panes, post, shelter, type Solid } from './model';
import { Boards, type Placed, Print } from './prints';

/** Metres up to which stops are drawn at all, finely, and with what is printed on them. */
const SEEN = 420;
const FINE = 60;
const READ = 38;
const LAMPS = 90;
/** How many can be near at once: stops far and near, and boards. */
const [MOST, NEAR, SIGNS] = [160, 14, 4];
/** Metres the eye moves before the choice is made again. */
const STEP = 2;

const UP = new Vector3(0, 1, 0);

/** Paint, a little steel, and light from inside for what glows. */
function lacquer(): MeshStandardMaterial {
	const material = weathered(
		new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 }),
		{
			soak: 0.05,
			head: 'varying float vGlowing;',
			glow: 'totalEmissiveRadiance += vColor.rgb * vGlowing * (0.12 + 0.95 * uNight);'
		}
	);
	const before = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		before.call(material, shader, renderer);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute float glowing;\nvarying float vGlowing;'
			)
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlowing = glowing;');
	};
	return material;
}

const glass = () =>
	weathered(
		new MeshStandardMaterial({
			vertexColors: true,
			roughness: 0.05,
			metalness: 0,
			transparent: true,
			opacity: 0.2,
			depthWrite: false
		}),
		{ soak: 0, snow: false }
	);

/** Many copies of one model, set anew whenever others come near. */
class Copies {
	readonly mesh: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
	private static readonly matrix = new Matrix4();
	private static readonly turn = new Quaternion();
	private static readonly spot = new Vector3();
	private static readonly size = new Vector3();

	constructor(name: string, solid: Solid, material: MeshStandardMaterial, most: number) {
		this.mesh = new InstancedMesh(solid.geometry(), material, most);
		this.mesh.name = name;
		this.mesh.count = 0;
		this.mesh.visible = false;
		this.mesh.receiveShadow = true;
	}

	set(list: { at: readonly [number, number]; of: Placed }[]): void {
		const { mesh } = this;
		mesh.count = Math.min(list.length, mesh.instanceMatrix.count);
		mesh.visible = mesh.count > 0;
		for (let i = 0; i < mesh.count; i++) {
			const { at, of } = list[i]!;
			// Where the platform lies on the left, the stop is turned round: the pavement is at +x.
			Copies.turn.setFromAxisAngle(UP, -of.heading + (of.left ? Math.PI : 0));
			Copies.spot.set(at[0], of.y, at[1]);
			Copies.matrix.compose(Copies.spot, Copies.turn, Copies.size.setScalar(1));
			mesh.setMatrixAt(i, Copies.matrix);
		}
		mesh.instanceMatrix.needsUpdate = true;
		if (mesh.count) mesh.computeBoundingSphere();
	}
}

type Shown = { s: Placed; far: number };
const posts = (list: Shown[]) => list.map(({ s }) => ({ at: [s.x, s.z] as const, of: s }));
const shelters = (list: Shown[]) =>
	list.flatMap(({ s }) => (s.shelter ? [{ at: s.shelter, of: s }] : []));
const boards = (list: Shown[]) =>
	list.flatMap(({ s }) => (s.board ? [{ at: s.board, of: s }] : []));

export class Stops implements Part {
	readonly layer = 'people';
	readonly object = new Group();
	readonly stands: Placed[];
	private readonly lacquer = lacquer();
	private readonly glass = glass();
	private readonly posts;
	private readonly shelters;
	private readonly panes;
	private readonly boards;
	private readonly farPosts;
	private readonly farShelters;
	private readonly prints = Array.from({ length: roads.sheets }, () => new Print());
	private readonly lamps = new Boards(SIGNS);
	private readonly eye = new Vector3(Infinity, 0, 0);
	private zoom = 1;
	/** Stops whose sheets still have to be painted; one a frame. */
	private waiting: Placed[] = [];

	constructor({ baked, height }: Pick<Kit, 'baked' | 'height'>) {
		const ground = bridged(bareOf(height));
		const list = baked.lines ? readStands(baked.lines) : [];
		this.stands = list.map((s) => ({ ...s, y: ground(s.x, s.z) }));
		const of = (name: string, solid: Solid, most: number, material = this.lacquer) => {
			const copies = new Copies(name, solid, material, most);
			this.object.add(copies.mesh);
			return copies;
		};
		this.object.name = 'stops';
		this.posts = of('posts', post(true), NEAR);
		this.shelters = of('shelters', shelter(true), NEAR);
		this.panes = of('panes', panes(), NEAR, this.glass);
		this.boards = of('boards', board(true), MOST);
		this.farPosts = of('posts, far', post(false), MOST);
		this.farShelters = of('shelters, far', shelter(false), MOST);
		for (const c of [this.posts, this.shelters]) c.mesh.castShadow = true;
		this.object.add(...this.prints.map((p) => p.mesh), this.lamps.mesh);
	}

	/** Which stops are near, finely drawn and read, from here. */
	private choose(eye: Vector3, zoom: number): void {
		const all = this.stands
			.map((s): Shown => ({ s, far: Math.hypot(s.x - eye.x, s.y + 2 - eye.y, s.z - eye.z) / zoom }))
			.filter((n) => n.far < SEEN)
			.sort((a, b) => a.far - b.far);
		const near = all.filter((n) => n.far < FINE).slice(0, NEAR);
		const rest = all.slice(near.length);
		this.posts.set(posts(near));
		this.shelters.set(shelters(near));
		this.panes.set(shelters(near));
		this.boards.set(boards(all));
		this.farPosts.set(posts(rest));
		this.farShelters.set(shelters(rest));
		const read = near.filter((n) => n.far < READ).slice(0, this.prints.length);
		for (const p of this.prints) if (!read.some(({ s }) => s === p.stand)) p.hide();
		this.waiting = read.map(({ s }) => s).filter((s) => !this.prints.some((p) => p.stand === s));
		const lit = all.filter((n) => n.s.board && n.far < LAMPS).slice(0, SIGNS);
		this.lamps.show(lit.map(({ s }) => s));
	}

	update({ camera, air, time }: Frame): void {
		// A long lens brings things nearer than they are.
		const zoom = Math.max(camera.projectionMatrix.elements[5]! / 2.6, 0.7);
		if (this.eye.distanceTo(camera.position) > STEP || Math.abs(zoom - this.zoom) > 0.1) {
			this.eye.copy(camera.position);
			this.zoom = zoom;
			this.choose(this.eye, zoom);
		}
		const next = this.waiting.shift();
		if (next) this.prints.find((p) => !p.stand)?.show(next);
		// The hour comes from the sky; the seconds within it run as the traffic's do.
		const now = live.now?.() ?? Math.floor(air.hour) * 3600 + (time % 3600);
		this.lamps.tell(now, air.night);
	}

	dispose(): void {
		for (const p of this.prints) p.dispose();
		this.lamps.dispose();
		const all = [this.posts, this.shelters, this.panes, this.boards, this.farPosts];
		for (const { mesh } of [...all, this.farShelters]) {
			mesh.geometry.dispose();
			mesh.dispose();
		}
		this.lacquer.dispose();
		this.glass.dispose();
	}
}

export const buildStops = (kit: Kit): Part => new Stops(kit);
