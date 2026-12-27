// A game somebody comes across: the key joins it where it is played, and from then on does what the
// game says and nothing else: it is ended by the button on its board or by walking away. Whoever
// plays walks and looks as ever, unless the game keeps their feet at a table. The games themselves
// are modules: munich/modules.
import type { Manifest } from '../../../modules/door/contract';
import type { Playing } from '../../../modules/play';
import { floorOf, reaches, toCity, toPlace } from '../../../modules/play/place';
import type { Look, Room, Who } from '../../../modules/play/room';
import { glide, type Mover, stand } from '../../move/mover';
import type { Space } from '../../move/space';
import { EYE } from '../../move/walk';
import { type Cam, ease, newWish, share, swing, type Wish } from '../../move/wish';
import { type Town, travel, type Traveller } from '../travel';

/** Metres from which stairs and ladders of a game can be taken, and seconds one is on them. */
const [REACH, CLIMB] = [1.8, 1.8];
/** Metres one may walk out of a place before the game is over. */
const EDGE = 1.5;
/** Seconds in which the eye goes where a game wants it. */
const TURNS = 0.6;

type Offered = { it: Manifest; does: 'play' | 'up' | 'down'; line: string };
const quiet = newWish();

export class Game {
	/** The game somebody plays now. */
	room: Room | null = null;
	private offered: Offered | null = null;
	/** Where the feet stood before the game took them. */
	private stood: { x: number; y: number; z: number } | null = null;
	private kept = false;
	/** The way the feet stand that the game keeps; the gaze turns with them. */
	private faces = 0;
	private fresh = false;
	/** How far the eye has gone to where the game wants it, and where that was. */
	private gone = 0;
	private last: Look | null = null;

	constructor(
		readonly playing: Playing,
		space: Space
	) {
		playing.solid = (x, y, z) => space.tall(x, y, z);
	}

	/** What of the games moves about and lets nobody through. */
	crowd(space: Space, x: number, z: number, r: number): void {
		for (const room of this.playing.rooms) room.crowd(space, x, z, r);
	}

	get on(): boolean {
		return this.room !== null;
	}
	/** Whether one's own hands hold something of the game. */
	get armed(): boolean {
		return !!this.room?.armed;
	}

	/** Tells every game who is there. */
	sees({ m, on }: Traveller, wish: Wish): void {
		const { walker: w, view, cam } = m;
		const here = !on && m.way === 'foot' && view.zoom <= 0;
		for (const room of this.playing.rooms) {
			if (!here) {
				room.who = null;
				continue;
			}
			const who = (room.who ??= {} as Who);
			const { ahead, side, fast } = wish;
			Object.assign(who, { x: w.x, y: w.y, z: w.z, yaw: cam.yaw, pitch: cam.pitch });
			Object.assign(who, { ahead, side, fast, eye: EYE });
		}
	}

	/** Says what the key would do here, once everything else has had its say. */
	offers({ m, on, say }: Traveller): void {
		this.offered = null;
		if (on || say.does || m.way !== 'foot' || m.view.zoom > 0 || m.aim > 0) return;
		const found = this.nearest(m.walker);
		if (found) m.hint = tell(say, found.does, found.line) as never;
		this.offered = found;
	}

	private nearest({ x, y, z }: { x: number; y: number; z: number }): Offered | null {
		const { list, rooms, height } = this.playing;
		const asks = rooms.find(({ invite, who }) => invite && who);
		if (asks) return { it: asks.manifest, does: 'play', line: asks.invite };
		for (const it of list) {
			const { place, join, way } = it;
			const here = toPlace(place, x, z);
			const up = Math.abs(y - floorOf(place, height)) < 1.5;
			const near = join && Math.hypot(here.x - join.at[0], here.z - join.at[1]) < join.near;
			if (up && near && rooms.some(({ manifest }) => manifest === it))
				return { it, does: 'play', line: join.says };
			if (!way) continue;
			if (up && Math.hypot(here.x - way.to[0], here.z - way.to[1]) < REACH)
				return { it, does: 'down', line: way.down };
			if (!up && Math.hypot(x - way.from[0], z - way.from[1]) < REACH)
				return { it, does: 'up', line: way.up };
		}
		return null;
	}

	/** Whether this press begins a game. Stairs are climbed at once. */
	takes({ m, say }: Traveller, wish: Wish): boolean {
		const { offered, playing } = this;
		if (!wish.act || !offered || say.kind !== 'game') return false;
		const { it, does } = offered;
		this.offered = null;
		say.does = '';
		if (does === 'play') {
			const room = playing.rooms.find(({ manifest }) => manifest === it);
			if (!room) return false;
			room.join();
			this.room = room;
			this.fresh = true;
			this.stood = { x: m.walker.x, y: m.walker.y, z: m.walker.z };
			return true;
		}
		const { place, way } = it;
		const [fx, fz] = way!.from;
		const to = does === 'up' ? toCity(place, ...way!.to) : { x: fx, z: fz };
		const y = does === 'up' ? floorOf(place, playing.height) : playing.height(fx, fz);
		glide(m, CLIMB);
		stand(m, to.x, y, to.z, m.view.yaw);
		return false;
	}

	/** One step of whoever plays. */
	step(t: Traveller, wish: Wish, dt: number, time: number, town: Town): Cam {
		const { m, say } = t;
		const room = this.room!;
		Object.assign(quiet, wish);
		quiet.act = false;
		// The press that has joined the game is not yet one in it.
		if (wish.act && !this.fresh && room.offer) room.press();
		this.fresh = false;
		room.down = !!wish.down;
		if (wish.points) room.pointed = wish.points;
		const { bound } = room;
		if (bound) quiet.ahead = quiet.side = quiet.up = quiet.fast = 0;
		travel(t, quiet, dt, time, town);
		this.keep(m, bound, dt);
		this.eye(m.cam, room.look, dt);
		const { place } = room.manifest;
		const { x, z } = m.walker;
		const away = m.view.zoom > 0 || m.aim > 0 || !reaches(place, toPlace(place, x, z), EDGE);
		if (away || !this.playing.rooms.includes(room)) room.leave();
		if (room.plays) {
			m.hint = tell(say, room.offer && 'play', room.offer) as never;
			// Even with nothing on the key they may point at things: ui/input.ts asks for this word.
			say.kind = 'game';
		} else this.ends(m, say);
		return m.cam;
	}

	/** Holds the feet where the game wants them; it may move them along. */
	private keep(m: Mover, bound: Room['bound'], dt: number): void {
		if (!bound) {
			this.kept = false;
			return;
		}
		if (!this.kept) {
			glide(m, TURNS);
			stand(m, bound.x, bound.y, bound.z, bound.yaw, m.view.tilt);
			this.faces = bound.yaw;
		}
		this.kept = true;
		const [w, near] = [m.walker, share(dt, 0.05)];
		w.x += (bound.x - w.x) * near;
		w.z += (bound.z - w.z) * near;
		const by = swing(this.faces, bound.yaw) * near;
		this.faces += by;
		w.yaw += by;
		m.view.yaw += by;
		m.view.x = w.x;
		m.view.z = w.z;
	}

	/** Brings the eye to where the game wants it, and back. */
	private eye(cam: Cam, look: Look | null, dt: number): void {
		this.last = look ?? this.last;
		this.gone = Math.min(Math.max(this.gone + (look ? dt : -dt) / TURNS, 0), 1);
		if (!this.gone || !this.last) return;
		const { from, to, lens } = this.last;
		const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z];
		const k = ease(this.gone);
		cam.x += (from.x - cam.x) * k;
		cam.y += (from.y - cam.y) * k;
		cam.z += (from.z - cam.z) * k;
		cam.yaw += swing(cam.yaw, Math.atan2(dx, -dz)) * k;
		cam.pitch += (Math.atan2(dy, Math.hypot(dx, dz)) - cam.pitch) * k;
		cam.fov += (lens - cam.fov) * k;
	}

	private ends(m: Mover, say: Traveller['say']): void {
		const here = m.view.zoom <= 0 && m.aim <= 0;
		if (here && (this.kept || this.gone)) glide(m, TURNS);
		if (here && this.kept && this.stood) {
			stand(m, this.stood.x, this.stood.y, this.stood.z, m.view.yaw, m.view.tilt);
		}
		this.room = this.last = null;
		this.kept = false;
		this.gone = 0;
		m.hint = tell(say, '', '') as never;
	}

	/** One is going somewhere else. */
	drops(): void {
		this.room?.leave();
		this.room = this.last = null;
		this.kept = false;
		this.gone = 0;
	}
}

function tell(say: Traveller['say'], does: string, line: string): Traveller['say'] {
	say.does = does;
	say.kind = does ? 'game' : '';
	say.line = line;
	say.to = say.stop = '';
	return say;
}
