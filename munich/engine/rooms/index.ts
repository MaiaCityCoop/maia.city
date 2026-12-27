// The rooms one can walk into. At most one is drawn: the one the eye is in, or the one whose open
// door it looks at from the street. Inside, the city rests unless a door near by shows it.
import {
	Group,
	Matrix4,
	type PerspectiveCamera,
	type Scene,
	Vector3,
	type WebGLRenderer
} from 'three';
import type { HeightAt } from '../../city/height';
import type { Air, Frame } from '../part';
import type { Light } from '../sky/light';
import { sky } from '../sky/uniforms';
import type { Room } from './contract';
import { Hall } from './hall';
import { LIST } from './list';
import { Peephole } from './peephole';
import { READY } from './ready';
import { Reflections } from './reflections';
import type { Shelf } from './shelf';
import { inSight } from './sight';

/** Metres from an open door within which one sees into the room, and out of it. */
const INTO = 70;
const OUT = 14;
/** Metres from a door at which its files are fetched, and at which it is built bit by bit. */
const FETCH = 400;
const BUILD = 130;
/** The brightness a room is developed to, and how many steps in the eye needs to adapt. */
const GREY = 0.12;
const STEPS = 4.5;
/** What the picture's ambient occlusion leaves of light under a roof (render/ambient.ts). */
const UNDER_ROOF = 0.3;

const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

const DRY = { rain: 0, snowfall: 0, wet: 0, snow: 0, fog: 0 };

type Entry = { hall: Hall; hole: Peephole; asked: boolean };

export class Rooms {
	readonly object = new Group();
	/** The room the eye is in, and metres past its door. */
	inside: Hall | null = null;
	past = 0;
	/** True when nothing of the city outside can be seen. */
	quiet = false;
	/** Gets a new room ready for the picture it will stand in, where there is a city to do so. */
	ahead?: (hall: Group) => Promise<void>;
	private readonly entries: Entry[];
	private readonly holes = new Group();
	private readonly reflections: Reflections;
	/** From the city to the screen, and from the room asked about to the screen. */
	private readonly seen = new Matrix4();
	private readonly onto = new Matrix4();
	private readonly eye = new Vector3();
	private readonly calmed: Partial<Frame> = {};
	private readonly air: Partial<Air> = {};
	/** The room that is drawn, from inside or through its door. */
	private now: Hall | null = null;
	private last: Hall | null = null;

	constructor(
		private readonly renderer: WebGLRenderer,
		private readonly scene: Scene,
		height: HeightAt,
		readonly shelf: Shelf,
		list: readonly Room[] = LIST,
		/** No city stands around the room: its open doors always show plain daylight. */
		private readonly alone = false
	) {
		// The map of heights leaves out what carries this name (render/heights.ts); a vault in it
		// would shade its own floor.
		this.object.name = 'trees';
		this.holes.renderOrder = -10;
		this.object.add(this.holes);
		this.reflections = new Reflections(renderer, scene);
		this.entries = list.map((room) => {
			const hall = new Hall(room, height, this.reflections.texture);
			const hole = new Peephole(hall);
			hall.object.renderOrder = -20;
			hall.object.visible = hole.mesh.visible = false;
			this.object.add(hall.object);
			this.holes.add(hole.mesh);
			return { hall, hole, asked: false };
		});
	}

	get first(): Hall {
		return this.entries[0]!.hall;
	}

	/** Rooms whose light has been baked and loaded; the doors of the others stay shut. */
	private open(hall: Hall): boolean {
		return !!hall.light && this.object.visible;
	}

	/**
	 * The floor of a room in the city's heights, or null where there is none. A room that will never
	 * open changes nothing; one that has yet to load does, so that a shot stands the same every time.
	 */
	floor(x: number, z: number, over = 0): number | null {
		for (const { hall } of this.entries) {
			if (over > hall.room.height || !READY.includes(hall.room.name)) continue;
			const [a, b] = hall.stand.local(x, z);
			const y = hall.stand.floor(a, b);
			if (y !== null) return hall.stand.y + y;
		}
		return null;
	}

	/** Whether one can stand at a point: null when no open room has a say there. */
	free(x: number, z: number): boolean | null {
		for (const { hall } of this.entries) {
			if (!this.open(hall)) continue;
			const [a, b] = hall.stand.local(x, z);
			const free = hall.stand.free(a, b);
			if (free !== null) return free;
		}
		return null;
	}

	/** Fetches the files of the rooms near some places, or of all of them. */
	async ready(places?: readonly (readonly [number, number])[]): Promise<void> {
		const near = this.entries.filter(
			({ hall: { room } }) =>
				!places ||
				places.some(([x, z]) => Math.hypot(x - room.place.door[0], z - room.place.door[1]) < 200)
		);
		await Promise.all(near.map((e) => this.fetch(e)));
	}

	private async fetch(entry: Entry): Promise<void> {
		if (entry.hall.light) return;
		entry.asked = true;
		const files = await this.shelf.take(entry.hall.room);
		if (!files || entry.hall.light) return;
		entry.hall.photographs = files.photographs;
		entry.hall.lit(files.light);
	}

	/** Decides what is drawn. The camera stands already; the city asks `quiet` after this. */
	look(camera: PerspectiveCamera, dt: number): void {
		camera.updateMatrixWorld();
		this.seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		this.now = this.object.visible ? this.choose(camera, dt) : null;
		if (!this.object.visible) this.inside = null;
		this.quiet &&= !!this.inside;
		for (const { hall, hole } of this.entries) {
			hall.object.visible = hall === this.now;
			hole.mesh.visible = hall === this.now && !this.inside;
			if (hall !== this.now) continue;
			hole.near(this.near(hall, camera) < 0.8);
			hall.cards.visible = !this.inside || this.quiet;
			const u = hall.uniforms;
			u.uRoomEye.value.copy(this.eye);
			// Seen from the street, the picture's steps find the sheet in the doorway, not this roof.
			u.uRoofed.value = this.inside && !this.quiet ? 1 / UNDER_ROOF : 1;
			hall.shaded(this.quiet);
		}
	}

	/** Lets this frame's light into the room that is drawn. */
	update({ dt, air }: Frame, light: Light): void {
		const { now } = this;
		if (now) {
			const changed = now.shine(light, air, dt ? 0.015 : 0);
			this.reflections.update(now, changed, dt === 0 || now !== this.last);
		}
		this.last = now;
		// No fog and no mist stand between the walls of a room.
		if (this.inside) sky.uThick.value.y = 0;
	}

	private near(hall: Hall, camera: PerspectiveCamera): number {
		this.eye.copy(camera.position).applyMatrix4(hall.stand.toRoom);
		let best = Infinity;
		for (const { at } of hall.room.doors)
			best = Math.min(best, Math.hypot(this.eye.x - at[0], this.eye.z - at[2]));
		return best;
	}

	private choose(camera: PerspectiveCamera, dt: number): Hall | null {
		this.inside = null;
		this.past = 0;
		this.quiet = false;
		let best: Hall | null = null;
		let nearest = INTO;
		for (const entry of this.entries) {
			const { hall } = entry;
			const far = this.near(hall, camera);
			if (far < FETCH && !entry.asked && this.object.visible) void this.fetch(entry);
			if (!this.open(hall)) continue;
			const past = hall.stand.past(this.eye.x, this.eye.y, this.eye.z);
			if (past >= 0) {
				hall.build();
				this.inside = hall;
				this.past = past;
				this.quiet = this.alone || !this.looksOut(hall, OUT);
				return hall;
			}
			if (far < BUILD) this.prepare(hall, camera, dt);
			if (far < nearest && this.looksOut(hall, INTO)) [best, nearest] = [hall, far];
		}
		best?.build();
		return best;
	}

	/** One piece a frame while one walks towards it. */
	private prepare(hall: Hall, camera: PerspectiveCamera, dt: number): void {
		if (hall.built || !dt || !hall.build(false)) return;
		void (this.ahead?.(hall.object) ?? this.renderer.compileAsync(hall.object, camera, this.scene));
	}

	/** Whether an open door is on the screen: seen from its front when the eye is in the street. */
	private looksOut({ room, stand }: Hall, reach: number): boolean {
		const { eye } = this;
		if (eye.y > room.height) return false;
		this.onto.multiplyMatrices(this.seen, stand.toCity);
		for (const door of room.doors) {
			const { at, out } = door;
			const [dx, dz] = [eye.x - at[0], eye.z - at[2]];
			if (Math.hypot(dx, dz) > reach) continue;
			if (!this.inside && dx * out[0] + dz * out[1] < 0) continue;
			if (inSight(door, this.onto)) return true;
		}
		return false;
	}

	/** The exposure for where the eye stands: the street's, the room's, or on the way between. */
	exposure(outside: number, night: number): number {
		if (!this.inside?.light) return outside;
		const share = smooth(0, STEPS, this.past);
		const own = (GREY * (1 - 0.4 * night)) / Math.max(this.inside.light.key, 1e-6);
		return outside * Math.min(Math.max(own / outside, 0.2), 400) ** share;
	}

	/** What the picture's own steps get to see: under a roof no rain falls and no floor is wet. */
	calm(frame: Frame): Frame {
		if (!this.inside) return frame;
		const air = Object.assign(this.air, frame.air, DRY);
		return Object.assign(this.calmed, frame, { air }) as Frame;
	}

	dispose(): void {
		for (const { hall, hole } of this.entries) {
			hall.dispose();
			hole.dispose();
		}
		this.reflections.dispose();
	}
}
