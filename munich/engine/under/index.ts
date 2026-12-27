// The world under the streets: tracks, tunnels, trains and the stations as rooms on several floors.
// Of the stations only the floor the eye is on is drawn, with those its stairs lead to; tunnels and
// trains only while the eye is below the street. Everything follows from the second and the hour.
import { Group, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { Air, Frame } from '../part';
import type { Hall } from '../rooms/hall';
import { Reflections } from '../rooms/reflections';
import type { Shelf } from '../rooms/shelf';
import type { Light } from '../sky/light';
import { sky } from '../sky/uniforms';
import { dark, darkUniforms, lendRoom } from './dark';
import { Mouths } from './mouths';
import { Boards } from './boards';
import type { Ways } from './data';
import { Entrances } from './entrances';
import { evenly } from './evenly';
import { Folks } from './folk';
import { Floors } from './floors';
import { luxSeen, smooth, StationHall, USED } from './lit';
import { Moving } from './moving';
import type { Floor } from './plan';
import { Sight } from './sight';
import { type Ahead, Soon } from './soon';
import { ROOF, underRoof } from './roof';
import { roomFor } from './stations';
import { Trains } from './trains';
import { Fleet, LOOKS } from './trains/fleet';
import { TrainRides } from './trains/rides';
import { Tunnels } from './tunnels';

/**
 * The grey a station is developed to; rooms/index.ts takes 0.12 for its churches, but down here the
 * light is meant to feel like day.
 */
export const GREY = 0.165;
/** Metres around the eye within which another floor's stairs show that floor. */
const STAIRS = 60;
/** Metres before the platforms at which a passenger's next station is made ready. */
const ARRIVES = 260;
const DRY = { rain: 0, snowfall: 0, wet: 0, snow: 0, fog: 0 };

/** A floor; its walls are planned when somebody first comes near one of its stairs. */
type Entry = { floor: Floor; name: string; next: number[]; asked: boolean; hall?: StationHall };

export class Under {
	readonly object = new Group();
	readonly trains: Trains;
	readonly floors: Floors;
	/** The floor the eye is on, and metres it stands below the street's opening. */
	inside: Hall | null = null;
	deep = 0;
	/** True when nothing of the city above can be seen. */
	quiet = false;
	/** True when the eye is below the street at all: in a station, in a tunnel, in a train. */
	below = false;
	readonly dark = darkUniforms();
	readonly fleet: Fleet;
	readonly tunnels: Tunnels;
	readonly moving: Moving;
	readonly boards: Boards;
	readonly entrances: Entrances;
	/** The ways in to the stations that are not built. */
	readonly mouths: Mouths;
	readonly rides: TrainRides;
	private readonly entries: Entry[];
	private reflections?: Reflections;
	private readonly calmed: Partial<Frame> = {};
	private readonly air: Partial<Air> = {};
	private last: Hall | null = null;
	/** True while the city's clock stands: somebody takes a picture. */
	private still = false;
	/** The station one was in last. */
	private left: string | null = null;
	/** The floor one looks down on from the street. */
	private peeked: Hall | null = null;
	private readonly sight: Sight;
	private readonly folks: Folks;
	private readonly near = { warm: 0, echo: 0 };
	private readonly soon = new Soon();
	/** Mean light over pi, in lux, an eye outside of the stations has got used to. */
	private used = 1;

	constructor(
		private readonly renderer: WebGLRenderer,
		private readonly scene: Scene,
		readonly ways: Ways,
		private readonly height: (x: number, z: number) => number,
		readonly shelf: Shelf,
		/** The ground under the open sky: a river has dug into the land, a bridge stands over it. */
		private readonly dug = height
	) {
		// The map of heights leaves out what carries this name (render/heights.ts).
		this.object.name = 'trees';
		this.trains = new Trains(ways);
		this.floors = new Floors(ways);
		this.entries = ways.floors.map(
			(floor): Entry => ({
				...{ floor, name: floor.name, asked: false },
				next: this.floors.nextTo(floor.name)
			})
		);
		this.tunnels = new Tunnels(ways, dark(this.dark));
		this.fleet = new Fleet(ways, this.dark, this.tunnels.stretches);
		this.moving = new Moving(ways, this.dark);
		this.boards = new Boards(ways, this.trains, this.dark);
		this.entrances = new Entrances(ways, height);
		this.mouths = new Mouths(ways, height);
		this.rides = new TrainRides(this.trains, ways);
		this.sight = new Sight(ways, this.rides);
		this.folks = new Folks(renderer, ways, this.dark, this.soon);
		const { tunnels, fleet, moving, boards, entrances, mouths, folks } = this;
		for (const part of [tunnels, fleet, moving, boards, entrances, mouths, folks])
			this.object.add(part.object);
		const make = () => {
			fleet.prepare();
			return null;
		};
		this.soon.add(...LOOKS.map(() => make));
		this.soon.add(
			() => moving.object,
			() => tunnels.object,
			() => fleet.object
		);
	}

	/** The city's way to compile something before it is seen; without it everything shows at once. */
	set ahead(way: Ahead | undefined) {
		this.soon.ahead = way;
	}

	/** The floor as a room, made the first time it is asked for. */
	private hallOf(entry: Entry): StationHall {
		if (entry.hall) return entry.hall;
		this.reflections ??= new Reflections(this.renderer, this.scene);
		const room = roomFor(entry.floor, this.ways);
		const hall = new StationHall(room, () => 0, this.reflections.texture);
		hall.object.renderOrder = -20;
		hall.object.visible = hall.cards.visible = false;
		this.object.add(hall.object);
		entry.hall = hall;
		return hall;
	}

	/** Fetches the light of some floors, or of all of them. */
	async ready(names?: readonly string[]): Promise<void> {
		await Promise.all(
			this.entries.filter((e) => !names || names.includes(e.name)).map((e) => this.fetch(e))
		);
	}

	private async fetch(entry: Entry): Promise<void> {
		if (entry.asked) return;
		entry.asked = true;
		const hall = this.hallOf(entry);
		const files = await this.shelf.take(hall.room);
		hall.lit(files?.light ?? evenly(hall.room));
	}

	/** Decides what is drawn; the camera stands already. */
	look(camera: PerspectiveCamera, dt: number, time: number, hour: number): void {
		const { x, y, z } = camera.position;
		const street = this.dug(x, z);
		const here = this.floors.at(x, y, z);
		this.below = here >= 0 || y < street - 1.2;
		this.deep = this.below ? Math.max(street - y, 0) : 0;
		const now = here >= 0 ? this.entries[here]! : null;
		this.inside = now && this.hallOf(now);
		this.quiet = this.below && !this.floors.daylight(x, y, z);
		const roofed = underRoof(this.below && !this.quiet, sky.uWalls.value, street);
		this.entries.forEach((entry, i) => {
			const seen =
				entry === now || (!!now && now.next.includes(i) && this.floors.near(i, here, x, z, STAIRS));
			if (!seen && !entry.hall) return;
			const hall = this.hallOf(entry);
			if (seen && !entry.asked) void this.fetch(entry);
			const whole = seen && hall.build(entry === now || !dt);
			// The floor at the other end of a stair shows as soon as it costs no frame.
			hall.object.visible = whole && (entry === now || !dt || this.soon.warm(hall.object));
			hall.cards.visible = false;
			// Seen from the street, the picture's steps find the sheet over the stairs, not this roof.
			hall.uniforms.uRoofed.value = roofed;
			hall.uniforms.uRoomEye.value.copy(camera.position).applyMatrix4(hall.stand.toRoom);
		});
		this.peeked = null;
		this.still = !dt;
		this.entrances.object.visible = !this.quiet;
		if (!this.quiet) this.entrances.look(camera.position, this.open, this.prepare);
		this.mouths.look(camera.position, !this.quiet);
		this.entrances.cue(camera.position, this.near);
		this.trains.to(time, hour);
		if (now) this.left = now.floor.folder ?? now.name;
		// A station whose light is still on its way is taken for one of the usual brightness.
		if (this.below && !this.inside?.light) this.used = this.sight.used(camera.position, time);
		if (this.below && !now) {
			const coming = this.floors.coming(x, y, z, ARRIVES, this.left);
			if (coming >= 0) this.prepare(coming);
		}
		this.boards.show(camera.position, time, hour, this.below);
		this.tunnels.look(camera.position, this.below, !dt);
		this.fleet.show(this.trains, camera.position, this.below);
		this.moving.show(camera.position, time, this.below || !!this.peeked);
		this.dark.uTime.value = time;
	}

	/** Gets a floor ready whose stairs one may soon look down, a piece a frame. */
	private readonly prepare = (floor: number): void => {
		const entry = this.entries[floor]!;
		if (!entry.asked) void this.fetch(entry);
		const hall = this.hallOf(entry);
		if (!hall.light || !hall.build(false) || !this.soon.warm(hall.object)) return;
		this.folks.prepare(entry.floor);
		this.soon.step();
	};

	/** Shows a floor under a way in one looks down from the street; false while it is not ready. */
	private readonly open = (floor: number): boolean => {
		const hall = this.hallOf(this.entries[floor]!);
		if (!hall.light || !hall.build()) return false;
		// A still has no later frame in which the way could be open.
		if (!this.still && !this.soon.warm(hall.object)) return false;
		hall.object.visible = true;
		this.peeked = hall;
		return true;
	};

	/** Lets this frame's light into whatever is drawn. */
	update(frame: Frame, light: Light): void {
		const { dt, air } = frame;
		const { inside } = this;
		let changed = false;
		for (const { hall } of this.entries) {
			if (!hall?.object.visible) continue;
			hall.deep = this.deep;
			const moved = hall.shine(light, air, dt ? 0.015 : 0);
			if (hall === inside) changed = moved;
			else hall.uniforms.uMirrored.value = 0;
		}
		const lit = inside ?? this.peeked;
		const here = lit?.light ? this.entries.find(({ hall }) => hall === lit) : undefined;
		this.folks.update(frame, here?.floor ?? null, this.fleet);
		if (!this.below) {
			if (this.peeked) lendRoom(this.dark, this.peeked, this.peeked.room.height);
			return;
		}
		lendRoom(this.dark, inside, inside?.room.height ?? 4);
		// Also while a station's light is on its way, or an eye used to 0.0001 is blinded by it.
		if (!inside?.light) this.dark.uLux.value = luxSeen(air.night, this.deep);
		if (inside?.light) {
			this.mirror(inside, changed, dt === 0 || inside !== this.last);
			this.last = inside;
		}
		// No fog and no mist stand between the walls of a station.
		sky.uThick.value.y = 0;
	}

	/** The picture for reflections shows the empty hall: trains would freeze in it. */
	private mirror(hall: Hall, changed: boolean, now: boolean): void {
		const { fleet, tunnels, folks } = this;
		const others = this.entries.flatMap((e) =>
			e.hall && e.hall !== hall && e.hall.object.visible ? [e.hall] : []
		);
		const shown = [fleet, tunnels, folks].map((part) => part.object.visible);
		fleet.object.visible = folks.object.visible = false;
		for (const other of others) other.object.visible = false;
		const tint = ROOF.value.clone();
		ROOF.value.set(1, 1, 1);
		this.reflections!.update(hall, changed, now);
		ROOF.value.copy(tint);
		hall.cards.visible = false;
		for (const other of others) other.object.visible = true;
		[fleet, tunnels, folks].forEach((part, i) => {
			part.object.visible = shown[i]!;
		});
	}

	/** The exposure for where the eye stands: the street's, the station's, or on the way between. */
	exposure(outside: number): number {
		if (!this.below) return outside;
		const key = this.inside?.light?.key ?? this.dark.uLux.value * this.used;
		// Down here it is as bright at midnight as at noon. Halfway down the stairs the eye has got
		// used to it: the lowest mezzanine lies only four metres under its street.
		const met = GREY / Math.max(key, 1e-6);
		return outside * Math.min(Math.max(met / outside, 0.2), 4000) ** smooth(...USED, this.deep);
	}

	/** What the picture's own steps get to see: down here no rain falls and no floor is wet. */
	calm(frame: Frame): Frame {
		if (!this.below) return frame;
		const air = Object.assign(this.air, frame.air, DRY);
		return Object.assign(this.calmed, frame, { air }) as Frame;
	}

	dispose(): void {
		for (const { hall } of this.entries) hall?.dispose();
		this.fleet.dispose();
		this.moving.dispose();
		this.boards.dispose();
		this.entrances.dispose();
		this.mouths.dispose();
		this.tunnels.dispose();
		this.reflections?.dispose();
		this.folks.dispose();
	}
}
