// One game that is going on: keeps its module and its clock, tells it who is there, and passes what
// it asks for to whoever draws, sounds and writes. When the module ends, nothing of it is left.
import {
	Frustum,
	Group,
	Matrix4,
	type Object3D,
	type PerspectiveCamera,
	Sphere,
	Vector3
} from 'three';
import type { HeightAt } from '../../city/height';
import type { Space } from '../../engine/move/space';
import type { Season } from '../../film/types';
import { type Manifest, OPS, PLAYER, type SoundName, SOUNDS, STEP } from '../door/contract';
import type { Link } from '../door/link';
import type { Done, Waves } from '../door/player';
import { Folk } from '../draw/folk';
import type { Reel } from '../draw/reel';
import { Things } from '../draw/things';
import { Firm } from './firm';
import { Patience } from './patience';
import { beside, floorOf, reaches, toCity, toPlace, within } from './place';

/** Whoever is near the place: feet and eyes in the city's metres, and how their stick stands. */
export type Who = {
	x: number;
	y: number;
	z: number;
	yaw: number;
	pitch: number;
	eye: number;
	ahead: number;
	side: number;
	fast: number;
};
export type Look = { from: Vector3; to: Vector3; lens: number };
/** What a room asks of the city: a sound, and shaders made before something is seen. */
export type Helpers = {
	voice(name: SoundName, at: Vector3, loud: number, pitch: number): void;
	ready(object: Object3D): Promise<void>;
	/** The waves of all sounds, made by the game's worker. */
	heard(waves: Waves): void;
	/** Somebody has played to the end. */
	gives(manifest: Manifest): void;
};
/** What the module wants on the screen, as numbers and plain text. */
export type Board = { score: [number, number] | null; text: string; left: number; rows: string[] };

const texts = (codes: Float64Array) => String.fromCodePoint(...codes);
const fine = (v: number, by: number) => Math.round(v * by) / by;
const [world, view, body, back] = [new Matrix4(), new Matrix4(), new Matrix4(), new Matrix4()];
const [seen, ball, at] = [new Frustum(), new Sphere(), new Vector3()];
/** Where a hand is in the picture of its owner when nobody asks for more: right, down, ahead. */
const HANDS = [new Vector3(0.21, -0.27, -0.46), new Vector3(-0.21, -0.27, -0.46)] as const;
/** Steps the picture may lag behind the module before it catches up. */
const LAG = 3;
/** Seconds to read why a game ends. */
const FAREWELL = 5;
/** Milliseconds of one picture that the beginning of a game may take. */
const SHARE = 0.7;

export class Room {
	readonly object = new Group();
	/** There with the module's first answer, which brings all that it takes to draw them. */
	things?: Things;
	folk?: Folk;
	readonly board: Board = { score: null, text: '', left: 0, rows: [] };
	/** What the one key does for whoever plays; without it the key does nothing. */
	offer = '';
	/** What it offers to somebody who only looks on: the key joins it there and then. */
	invite = '';
	/** What nobody walks through. */
	private readonly firm = new Firm();
	/** The way to what they have pointed at since the last step, in the city's directions. */
	pointed: { yaw: number; pitch: number } | null = null;
	/** Whether the one key is down now. */
	down = false;
	/** Where the player's feet are kept, in the city's metres. */
	bound: { x: number; y: number; z: number; yaw: number } | null = null;
	look: Look | null = null;
	plays = false;
	/** Whoever stands in the place now, playing or looking on. */
	who: Who | null = null;
	/** Milliseconds the last picture cost the page. */
	cost = 0;
	private readonly patience = new Patience();
	private drawn = 0;
	/** Seconds since the others have begun to pack up. */
	private packed = 0;
	private reel?: Reel;
	/** The answer that is being taken in, and how far. */
	private now: { answer: Done; at: number } | null = null;
	private pressed = false;
	private head = -1;
	private at = -1;
	private readonly base: number;

	constructor(
		readonly manifest: Manifest,
		readonly link: Link,
		height: HeightAt,
		readonly season: Season,
		private readonly help: Helpers
	) {
		const { place } = manifest;
		this.base = floorOf(place, height);
		this.object.position.set(place.at[0], this.base, place.at[1]);
		this.object.rotation.y = -place.turn;
		this.object.updateMatrixWorld(true);
		this.object.name = `game ${manifest.name}`;
	}

	private shows(part: Object3D): void {
		part.visible = false;
		this.object.add(part);
		const done = () => {
			part.visible = true;
		};
		void this.help.ready(part).then(done, done);
	}

	press(): void {
		this.pressed = true;
	}
	join(): void {
		this.plays = true;
		// Whatever was offered is done with this; the module hears of it and says what comes next.
		this.offer = this.invite = '';
	}
	/** The game is over for the player; the module hears it with its next step. */
	leave(): void {
		this.plays = this.pressed = false;
		this.offer = this.invite = '';
		this.bound = this.look = this.pointed = null;
		this.board.score = null;
	}

	/** It has begun to rain on a game that wants it dry: whoever plays is told so before all of it
	 * goes. True once it may; at once when nobody plays. */
	packs(dt: number, snows: boolean): boolean {
		if (!this.plays) return true;
		if (!this.packed)
			this.board.text = `It begins to ${snows ? 'snow' : 'rain'}. The others pack up`;
		this.packed += dt;
		this.board.left = FAREWELL;
		return this.packed > FAREWELL;
	}

	/** What the module is told of one step. */
	private message(step: number): Float64Array {
		const { who, plays } = this;
		const { place } = this.manifest;
		const here = who && toPlace(place, who.x, who.z);
		const there = !!here && (plays || reaches(place, here)) && beside(place, who!.y - this.base);
		const m = new Float64Array(STEP + (there ? PLAYER : 0));
		m[0] = step;
		m[1] = Number(there);
		if (!there) return m;
		// Rounded, so that what one computer has sent another can play again from a short note.
		const own = (yaw: number) =>
			fine(Math.atan2(Math.sin(yaw - place.turn), Math.cos(yaw - place.turn)), 1024);
		const aim = plays ? this.pointed : null;
		m.set(
			[
				...[
					1,
					Number(plays),
					fine(here!.x, 256),
					fine(who!.y - this.base, 256),
					fine(here!.z, 256)
				],
				...[own(who!.yaw), fine(who!.pitch, 1024), fine(who!.ahead, 64), fine(who!.side, 64)],
				...[
					Number(who!.fast > 0.5),
					plays ? (this.pressed ? 1 : this.down ? 0.5 : 0) : 0,
					fine(who!.eye, 256)
				]
			],
			STEP
		);
		if (aim) m.set([1, own(aim.yaw), fine(aim.pitch, 1024)], STEP + PLAYER - 3);
		this.pointed = null;
		this.pressed = false;
		return m;
	}

	/** One picture later. False when the module is gone. */
	update(dt: number, camera: PerspectiveCamera): boolean {
		const began = performance.now();
		const { link, board, manifest } = this;
		link.frame(dt, (n) => this.message(n));
		if (link.over) return false;
		if (board.left > 0 && (board.left -= dt) <= 0) board.text = '';
		try {
			this.play(dt * manifest.steps);
			this.draw(dt, camera);
		} catch (error) {
			link.end(String(error));
		}
		const now = performance.now();
		this.cost = now - began;
		const long = Math.max(dt * 1000, this.drawn && now - this.drawn);
		this.drawn = now;
		if (!this.patience.bears(this.cost, long)) link.end('it keeps the page itself busy');
		return !link.over;
	}

	/** Brings the picture's own clock on, a step or two behind the module's. */
	private play(due: number): void {
		const { link } = this;
		this.head = Math.min(this.head + due, link.done);
		if (link.done - this.head > LAG) this.head = link.done - 1;
		if (this.now) this.take();
		while (!this.now && link.answers.length && link.answers[0]!.step <= Math.ceil(this.head)) {
			this.things?.stepped();
			this.folk?.stepped();
			const answer = link.answers.shift()!;
			this.at = answer.step;
			this.now = { answer, at: 0 };
			this.brings(answer);
			this.take();
		}
	}

	/** Takes what has come. The first answer brings a whole game: that is done a little in every
	 * picture, for the city must not stand still while the players come in. */
	private take(): void {
		const { answer, at } = this.now!;
		const { out, step } = answer;
		const until = step < 0 ? performance.now() + SHARE : Number.POSITIVE_INFINITY;
		let o = at;
		for (; o < out.length && performance.now() < until; o += 2 + out[o + 1]!)
			this.does(out[o]!, out.subarray(o + 2, o + 2 + out[o + 1]!));
		this.now = o < out.length ? { answer, at: o } : null;
	}

	private brings({ reel, waves, paint, shapes, table }: Done): void {
		this.reel ??= reel;
		if (paint) {
			this.things = new Things(paint);
			this.things.shelf({ shapes, table });
			this.shows(this.things.object);
		}
		if (waves) this.help.heard(waves);
	}

	private does(op: number, row: Float64Array): void {
		const [things, { board }] = [this.things!, this];
		if (op === OPS.move) things.move(row);
		else if (op === OPS.stand) this.folk?.stand(row);
		else if (op === OPS.thing) things.add(row);
		else if (op === OPS.gone) {
			things?.gone(row[0]!);
			this.firm.gone(0, row[0]!);
		} else if (op === OPS.hold) things.hold(row);
		else if (op === OPS.person) this.people().add(row);
		else if (op === OPS.act) this.folk?.act(row);
		else if (op === OPS.leave) {
			this.folk?.leave(row[0]!);
			this.firm.gone(1, row[0]!);
		} else if (op === OPS.solid) this.firm.set(row);
		else if (op === OPS.sound) {
			const [name, x, y, z, loud, pitch] = row;
			at.set(x!, y!, z!).applyMatrix4(this.object.matrixWorld);
			this.help.voice(SOUNDS[name!]!, at, loud!, pitch!);
		} else if (op === OPS.say) {
			if (this.packed) return;
			board.text = texts(row.subarray(1));
			board.left = row[0]!;
		} else if (op === OPS.line) board.rows[row[0]!] = texts(row.subarray(1));
		else if (this.plays) this.forPlayer(op, row);
		else if (op === OPS.offer) this.invite = texts(row.subarray(1));
	}

	/** Wishes that mean the player; whoever has left hears none of them any more. */
	private forPlayer(op: number, row: Float64Array): void {
		const { place } = this.manifest;
		if (op === OPS.score) this.board.score = [row[0]!, row[1]!];
		else if (op === OPS.offer) this.offer = texts(row.subarray(1));
		else if (op === OPS.bind) {
			const spot = toCity(place, row[1]!, row[2]!);
			this.bound = { ...spot, y: this.base, yaw: row[3]! + place.turn };
		} else if (op === OPS.free) this.bound = null;
		else if (op === OPS.look) {
			const point = (i: number) =>
				new Vector3(row[i]!, row[i + 1]!, row[i + 2]!).applyMatrix4(this.object.matrixWorld);
			this.look = { from: point(1), to: point(4), lens: row[7]! };
		} else if (op === OPS.unlook) this.look = null;
		else if (op === OPS.gift) this.help.gives(this.manifest);
		else if (op === OPS.out) this.leave();
	}

	private people(): Folk {
		if (!this.folk) {
			this.folk = new Folk(this.season, this.reel!);
			this.shows(this.folk.object);
		}
		return this.folk;
	}

	/** What of it stands near a walker, and is not to be walked through; whoever is led by the game
	 * is taken round it by the game. */
	crowd(space: Space, x: number, z: number, r: number): void {
		if (!this.bound) this.firm.crowd(space, x, z, r, this.object.matrixWorld, this);
	}

	/** Whether somebody stands so near that what is said here is meant for them too. */
	get near(): boolean {
		const { who } = this;
		const { place } = this.manifest;
		return (
			!!who && within(place, toPlace(place, who.x, who.z), 4) && Math.abs(who.y - this.base) < 6
		);
	}

	/** Whether the player sees their own hands hold something. */
	get armed(): boolean {
		return this.plays && !this.look && !!this.things && !this.things.held(-1).next().done;
	}

	/** Draws the same moment for another eye; whoever plays is not in that picture. */
	seenFrom(camera: PerspectiveCamera): void {
		const { who } = this;
		this.who = null;
		this.draw(0, camera);
		this.who = who;
	}

	private draw(dt: number, camera: PerspectiveCamera): void {
		const { object, things, folk } = this;
		const { size, around = 0, below = 0 } = this.manifest.place;
		ball.center.copy(object.position);
		ball.radius = Math.hypot(...size) / 2 + 2 + Math.hypot(around, below);
		view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		object.visible = seen.setFromProjectionMatrix(view).intersectsSphere(ball);
		const share = 1 - Math.min(Math.max(this.at - this.head, 0), 1);
		if (folk || this.armed) {
			const own = this.people();
			own.begin();
			back.copy(object.matrixWorld).invert();
			at.copy(camera.position).applyMatrix4(back);
			own.draw(dt, share, 1 / this.manifest.steps, at);
			if (this.armed && this.who) this.arms(own, share, camera);
			own.end();
		}
		things?.draw(share, (grip, s, out) => !!this.folk?.hand(grip, s, out));
	}

	/** The player's own arms: their hands hang in the picture, moved by what they hold. */
	private arms(folk: Folk, share: number, camera: PerspectiveCamera): void {
		const { x, y, z, eye, yaw } = this.who!;
		const hands: [Vector3 | null, Vector3 | null] = [null, null];
		body.makeRotationY(-yaw).setPosition(x, y, z);
		world.copy(body).invert().multiply(camera.matrixWorld);
		for (const { hand, from, to } of this.things!.held(-1))
			hands[hand] = new Vector3()
				.lerpVectors(from.at, to.at, share)
				.add(HANDS[hand])
				.applyMatrix4(world);
		folk.arms(back.multiply(body), eye, hands);
	}

	dispose(): void {
		this.link.end();
		this.things?.dispose();
		this.folk?.dispose();
		this.object.removeFromParent();
	}
}
