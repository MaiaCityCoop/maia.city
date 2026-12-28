// Swimming, plugged in as one more way to be carried: one wades in, floats when the water is deep
// enough, is taken along by the river, dives, and gets out by foot, over a kerb or up a ladder.
//
//   if (swims.step(traveller, wish, dt, time, town)) return cam;   // the water moves one
//   travel(traveller, swims.wish(traveller, wish), dt, time, town);
//   swims.offers(traveller, time);
import type { Season } from '../../../film/types';
import { between, noted } from '../../move/camera';
import { glide, type Mover, release, stand } from '../../move/mover';
import type { Space } from '../../move/space';
import { clamp, newWish, share, type Wish } from '../../move/wish';
import { wakes } from '../../water/wakes';
import { inLake } from '../../lake/seam';
import type { Cells } from '../../water/cells';
import { still, waterAt } from '../../water/surface';
import { WALK } from '../../zoom';
import type { Town, Traveller } from '../travel';
import {
	climbFrom,
	climbs,
	type Climb,
	type Descent,
	descends,
	descentFrom,
	dryLand,
	edgeAt,
	falls,
	type Jump,
	jumpFrom
} from './moves';
import { climbing, hush, tell } from './say';
import { FLOATS, HAND, newSwimmer, swim, type Swimmer } from './swimmer';
import { Voice } from './voice';
import { swept, Wading } from './wade';
import { type Way, Waters } from './waters';
import { behindRope } from './weirs';
import { degrees, endures, SAYS, type Which, whichAt } from './words';

/** Water deep enough to lie down in, for whoever wants to swim. */
const LIES = 0.72;
/** Metres along a wall in which a ladder is worth a walk. */
const WALKS = 90;
/** Seconds until clothes and hands are dry again. */
export const DRIES = 170;

const here = still();
const quiet = newWish();

export class Swim {
	readonly waters: Waters;
	/** The body in the water, while there is one. */
	body: Swimmer | null = null;
	move: Jump | Climb | Descent | null = null;
	/** 1 soaked up to the neck, 0 dry; and how high on the body the wet reaches, in metres. */
	soaked = 0;
	wetTo = 0;
	/** Metres of water around somebody who stands or wades. */
	deep = 0;
	private readonly voice = new Voice();
	private chill = 0;
	private paced = 0;
	private side = 0.33;
	private readonly wading: Wading;
	private way: Way | null = null;

	constructor(
		private readonly city: Space,
		sheet: Cells | null
	) {
		this.waters = new Waters(city, sheet);
		this.wading = new Wading(city, this.waters);
	}

	/** Whether the water moves somebody now, or they are on their way into it or out of it. */
	get on(): boolean {
		return this.body !== null || this.move !== null;
	}

	/** What the water tells. */
	get tells(): string {
		return this.voice.line;
	}
	tell(text: string, time: number): void {
		this.voice.tell(text, time);
	}

	/** Whether the eyes are close over the water: afloat, or on their way up from it. */
	low({ glide }: Mover): boolean {
		return this.on || (this.deep > 0.05 && glide < 1);
	}

	/** One step in the water. False when one is on one's feet, and moves as ever. */
	step(t: Traveller, wish: Wish, dt: number, time: number, town: Town): boolean {
		const { m } = t;
		this.voice.step(time);
		if (!this.on) this.lands(t, wish, dt, time, town);
		if (!this.on) return false;
		if (m.aim > 0) {
			this.away(t, town);
			return false;
		}
		if (this.move) this.goes(t, this.move, dt, time);
		else this.swims(t, this.body!, wish, dt, time, town);
		m.view.zoom = m.aim = 0;
		if (m.glide < 1) {
			m.glide = Math.min(m.glide + dt / m.lasts, 1);
			between(m.from, m.cam, m.glide, m.cam);
			if (this.body && !this.body.under) m.cam.y = Math.max(m.cam.y, this.body.eye);
		}
		noted(m.drift, m.cam, dt);
		m.hint = t.say as never;
		return true;
	}

	/** On foot: which ground one walks on, and whether the water takes one along now. */
	private lands(t: Traveller, wish: Wish, dt: number, time: number, town: Town): void {
		const { m } = t;
		const w = m.walker;
		const foot = !t.on && m.way === 'foot' && m.view.zoom === 0 && m.aim === 0 && !m.leaving;
		town.space = foot ? this.wading.from(w.x, w.y, w.z) : this.city;
		this.deep = 0;
		const water = foot && town.space !== this.city ? waterAt(w.x, w.z, time, here) : null;
		if (water && !this.waters.bed.carried(w.x, w.y, w.z)) this.deep = water.level - w.y;
		this.dries(dt, town);
		if (!water || this.deep < 0.02) {
			if (wish.act && t.say.line === SAYS.jump) this.jumps(t);
			else if (wish.act && t.say.line === SAYS.down) this.climbsDown(t);
			return;
		}
		const run = Math.hypot(water.flowX, water.flowZ);
		if (this.deep > 0.3) this.splash(w.x, w.z, time, Math.hypot(w.vx, w.vz), dt);
		if (this.deep > 0.45) this.says(w.x, w.z, time, town.air.season);
		if (this.deep > 0.15) this.voice.warns(this.waters.ropes, w, time, false);
		const freezes = this.cools(dt, this.deep, w.x, w.z, town.air.season);
		if (freezes || (this.deep > 0.4 && behindRope(this.waters.ropes, w.x, w.z))) {
			this.brought(t, freezes ? SAYS.cold : SAYS.weir, time, town);
			return;
		}
		const wants = wish.act && t.say.line === SAYS.swim;
		if (this.deep > FLOATS || wants || swept(this.deep, run)) this.floats(t, time);
		else if (wish.act && this.way && climbing(t.say)) this.climb(t, this.way);
	}

	/** The body lies down on the water. */
	private floats(t: Traveller, time: number): void {
		const { m } = t;
		const w = m.walker;
		this.body = newSwimmer(w.x, w.z, w.yaw, w.pitch);
		this.body.ownX = w.vx;
		this.body.ownZ = w.vz;
		glide(m, 1.1);
		wakes.drop(w.x, w.z, time, 0.5);
	}

	private jumps(t: Traveller): void {
		this.move = jumpFrom(this.waters, this.city, t.m.walker);
		if (this.move) glide(t.m, 0.12);
	}

	private climbsDown(t: Traveller): void {
		const { x, y, z } = t.m.walker;
		const ladder = this.waters.top(x, y, z);
		this.move = ladder && descentFrom(this.waters, ladder, t.m.cam);
	}

	private climb(t: Traveller, way: Way): void {
		this.move = climbFrom(way, t.m.cam);
		this.body = null;
		this.way = null;
	}

	/** A jump or a climb goes on; after it one swims, or stands. */
	private goes(t: Traveller, move: Jump | Climb | Descent, dt: number, time: number): void {
		const { m } = t;
		hush(t.say);
		if (move.kind === 'descent') {
			if (!descends(move, dt, m.cam)) return;
			this.move = null;
			this.body = newSwimmer(m.cam.x, m.cam.z, m.cam.yaw, m.cam.pitch);
			glide(m, 0.5);
			wakes.drop(m.cam.x, m.cam.z, time, 0.6);
			return;
		}
		if (move.kind === 'climb') {
			if (!climbs(move, dt, m.cam)) return;
			const { x, y, z } = move.way;
			this.move = null;
			glide(m, 0.3);
			stand(m, x, y, z, m.cam.yaw, m.cam.pitch);
			return;
		}
		const speed = falls(move, dt, m.cam);
		if (!speed) return;
		this.move = null;
		const s = newSwimmer(m.cam.x, m.cam.z, m.cam.yaw, m.cam.pitch);
		s.plunge = Math.min(speed, 7.5);
		s.under = 0.05;
		s.ownX = Math.sin(s.yaw) * 0.9;
		s.ownZ = -Math.cos(s.yaw) * 0.9;
		this.body = s;
		// The feet are in already; the eyes come down after them.
		glide(m, 0.22);
		for (const [ring, strong] of [
			[0, 1],
			[0.25, 0.7]
		] as const)
			wakes.drop(s.x + ring, s.z, time, strong);
	}

	private swims(t: Traveller, s: Swimmer, wish: Wish, dt: number, time: number, town: Town): void {
		const { m, say } = t;
		const { season } = town.air;
		const out = this.way;
		Object.assign(quiet, wish);
		quiet.act = wish.act && !(out && climbing(say)) && say.line !== SAYS.stand;
		swim(s, quiet, dt, time, this.waters);
		this.eyes(m, s, dt);
		// The hands stir the water, one side after the other, well ahead of the eyes.
		this.side = -this.side;
		const [sin, cos] = [Math.sin(s.yaw), Math.cos(s.yaw)];
		const [x, z] = [s.x + sin * 0.45 + cos * this.side, s.z - cos * 0.45 + sin * this.side];
		this.splash(x, z, time, Math.hypot(s.ownX, s.ownZ), dt);
		this.soaked = 1;
		this.wetTo = 1.8;
		this.deep = s.depth;
		this.says(s.x, s.z, time, season);
		if (this.cools(dt, 2, s.x, s.z, season)) {
			this.brought(t, SAYS.cold, time, town);
			return;
		}
		if (behindRope(this.waters.ropes, s.x, s.z)) {
			this.brought(t, SAYS.weir, time, town);
			return;
		}
		this.voice.warns(this.waters.ropes, s, time, true, !!s.rope);
		const run = Math.hypot(s.runX, s.runZ);
		if (!s.under) this.voice.against(wish.ahead, s.yaw, s, run, dt, time);
		const way = s.under ? null : this.waters.leaves(s.x, s.z, time);
		this.way = way?.kind === 'stand' ? null : way;
		if (wish.act && out && climbing(say)) {
			this.climb(t, out);
			return;
		}
		const asks = wish.act && say.line === SAYS.stand;
		if (way?.kind === 'stand' || asks) {
			this.stands(t, s, town);
			return;
		}
		if (this.way) tell(say, this.way.kind === 'ladder' ? SAYS.ladder : SAYS.out);
		else if (s.under) tell(say, s.diving ? SAYS.rise : '');
		else tell(say, s.depth > 1.3 ? SAYS.dive : s.depth < 1.12 ? SAYS.stand : SAYS.dive);
	}

	/** Back on the feet, in the water or on the gravel. */
	private stands(t: Traveller, s: Swimmer, town: Town): void {
		const { m } = t;
		const y = this.waters.bed.floor(s.x, s.level - s.depth, s.z);
		glide(m, 1.1);
		stand(m, s.x, y, s.z, s.yaw, s.pitch);
		m.walker.vx = s.vx * 0.3;
		m.walker.vz = s.vz * 0.3;
		this.body = null;
		town.space = this.wading.from(s.x, y, s.z);
		hush(t.say);
	}

	/** Somebody takes one by the arm: the weir and the cold end on the bank, never worse. */
	private brought(t: Traveller, why: string, time: number, town: Town): void {
		const { m } = t;
		const { x, z } = this.body ?? m.walker;
		const to = dryLand(this.waters, this.city, x, z);
		if (!to) return;
		const { yaw } = m.cam;
		this.body = null;
		this.move = null;
		glide(m, 2.6);
		stand(m, to.x, to.y, to.z, yaw);
		town.space = this.wading.from(to.x, to.y, to.z);
		this.chill = 0;
		this.tell(why, time);
		hush(t.say);
	}

	/** Lets go of whoever is taken somewhere else. */
	leaves(town: { space: Space }): void {
		this.body = null;
		this.move = null;
		town.space = this.city;
	}

	/** Up into the sky with the one zoom: the water lets go. */
	private away(t: Traveller, town: Town): void {
		const { m } = t;
		const { aim } = m;
		this.leaves(town);
		release(m, town as never);
		m.aim = aim;
		m.view.zoom = Math.max(m.view.zoom, WALK + 0.001);
		hush(t.say);
	}

	private eyes(m: Mover, s: Swimmer, dt: number): void {
		const { cam, walker: w } = m;
		cam.x = s.x;
		cam.y = s.eye;
		cam.z = s.z;
		cam.yaw = s.yaw;
		cam.pitch = s.pitch;
		// The head tips a little to the side of the pulling arm.
		const roll = Math.sin(s.stroke * Math.PI * 2) * 0.045 * s.crawls * (s.under ? 0 : 1);
		cam.roll += (roll - cam.roll) * share(dt, 0.15);
		cam.fov = 66;
		Object.assign(w, { x: s.x, z: s.z, vx: s.vx, vz: s.vz, yaw: s.yaw, pitch: s.pitch });
		w.y = w.soft = s.level - s.depth;
		m.view.x = s.x;
		m.view.z = s.z;
		m.view.yaw = s.yaw;
		m.view.tilt = s.pitch;
	}

	/** Rings run out from every stroke, and from legs that wade. */
	private splash(x: number, z: number, time: number, pace: number, dt: number): void {
		this.paced += dt * (0.25 + pace);
		if (this.paced < 0.75 || (this.body?.under ?? 0) > 0.6) return;
		this.paced = 0;
		wakes.drop(x, z, time, clamp(0.12 + pace * 0.3, 0.12, 0.6));
	}

	/** Counts what the cold does; true once it is enough. */
	private cools(dt: number, deep: number, x: number, z: number, season: Season): boolean {
		const lasts = endures(degrees(this.which(x, z), season));
		this.chill += deep > 0.75 ? dt / lasts : 0;
		return this.chill >= 1;
	}

	private dries(dt: number, { air }: Town): void {
		this.chill = Math.max(this.chill - dt / 60, 0);
		if (this.deep > 0.05) {
			this.wetTo = Math.max(this.wetTo * (this.soaked > 0.02 ? 1 : 0), this.deep);
			this.soaked = 1;
		} else this.soaked = Math.max(this.soaked - (dt / DRIES) * (1 - 0.8 * air.wet), 0);
	}

	private which(x: number, z: number): Which {
		const { sheet } = this.waters.bed;
		return whichAt(x, z, sheet?.read(x, z) ? sheet.here.swing : 1);
	}

	private says(x: number, z: number, time: number, season: Season): void {
		this.voice.says(this.which(x, z), z, time, season);
	}

	/** What the key would do at the water, once everything else has had its say. */
	offers(t: Traveller, time: number): void {
		const { m, on, say } = t;
		if (say.kind === 'swim') hush(say);
		if (this.on || on || say.does || m.way !== 'foot' || m.view.zoom > 0 || m.aim > 0) return;
		const w = m.walker;
		if (!this.wading.near(w.x, w.y, w.z)) return;
		let line = '';
		if (this.deep > 0.02) {
			const level = waterAt(w.x, w.z, time, here)?.level ?? w.y;
			this.way = this.deep > 0.12 ? this.waters.climbs(w.x, w.z, level) : null;
			// A bank one can walk up needs no key.
			if (this.way && this.way.y - w.y > 0.55)
				line = this.way.kind === 'ladder' ? SAYS.ladder : SAYS.out;
			else if (this.deep > LIES) line = SAYS.swim;
		} else line = this.dry(w, time);
		if (line) m.hint = tell(say, line) as never;
	}

	/** On the bank: the jump, the ladder down, or a word about why there is neither. */
	private dry(w: Mover['walker'], time: number): string {
		if (jumpFrom(this.waters, this.city, w)) return SAYS.jump;
		const { x, y, z, yaw } = w;
		if (inLake(x, z)) return '';
		const ladder = this.waters.top(x, y, z);
		if (ladder && ladder.top - ladder.level > 1.2) return SAYS.down;
		const edge = Math.hypot(w.vx, w.vz) < 0.5 && edgeAt(this.waters, w);
		if (edge) this.voice.beside(edge, yaw, w, this.waters.top(x, y, z, WALKS), time);
		return '';
	}

	/** What is left of a wish in the water: the deeper, the slower. */
	wish(t: Traveller, wish: Wish): Wish {
		const slow = this.wading.wish(wish, this.deep);
		if (!slow.act || t.say.kind !== 'swim') return slow;
		Object.assign(quiet, slow);
		quiet.act = false;
		return quiet;
	}
}

export { HAND };
export type { Swimmer, Way };
