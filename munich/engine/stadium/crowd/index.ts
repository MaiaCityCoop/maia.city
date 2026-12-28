// The people on the stands: 15,000 at the city's derby, light blue against red, each with their own
// face, clothes and mind. Near ones are bodies, far ones small pictures; both ask the same function
// what somebody does right now (fan.glsl.ts), and that follows from the second of the match.
//
//   buildCrowd              a Guest for guests.ts
//   freePlaces(), freeNear  places nobody ever takes, for the walker to sit down on (folk.ts)
//   watched.at              where the ball is; the match may put its own function here (watch.ts)
// Whoever sits down on a free place is noticed by the eye alone, and the neighbours turn their heads.
import { Group, type IUniform, Vector2, Vector3, Vector4 } from 'three';
import type { Season } from '../../../film/types';
import type { Quality } from '../../part';
import { Library, SHELF, table } from '../../people/library';
import { carry, FULL } from '../../render/carry';
import type { Guest, Host, Look } from '../hooks';
import { bakeClips, clip, ROWS, WIDTH } from './clips';
import { Far } from './far';
import { type Folk, gathering } from './folk';
import { Near } from './near';
import { Pictures } from './pictures';
import { Table } from './table';
import { FanWardrobe, mouldFans } from './things';
import { Walkers } from './walkers';
import { Visitor, watched } from './watch';
import { crowdSecond, fullAt, moodAt, queuesAt, stewardsAt } from './when';

export { type FreePlace, freeNear, freePlaces } from './folk';
export { watched } from './watch';
export { fullAt, fullOf } from './when';

/** Rain at which hoods go up and capes come out. */
const WET = 0.2;
const isWet = ({ rain, snowfall }: Look['frame']['air']) => rain + snowfall * 0.3 > WET;

/** Points across one small picture: 12, 24 and 52 megabytes in all. */
const SHARP: Record<Quality, number> = { low: 32, medium: 48, high: 68 };
/** A phone has the smallest, whatever else it draws finer: twice as wide as those of its streets. */
const sharp = (quality: Quality): number => SHARP[carry.side < FULL.side ? 'low' : quality];

class Crowd implements Guest {
	readonly object = new Group();
	private readonly table: Table;
	private readonly library = new Library(SHELF);
	private readonly wardrobe = new FanWardrobe(this.library);
	private readonly pictures: Pictures;
	private readonly walkers: Walkers;
	private readonly visitor = new Visitor();
	private readonly uniforms: Record<string, IUniform>;
	private readonly poles: number[] = [];
	private readonly jobs: Uint8Array;
	private readonly turns: Float32Array;
	private near?: Near;
	private far?: Far;
	private season: Season = 'spring';
	private wet = false;
	private light = false;
	private dressing?: Generator<void>;
	private time = 0;
	/** Share of the places, of stewards and of those who queue that is there now. */
	private readonly shares = new Float32Array(3);

	constructor(
		private readonly host: Host,
		folk: Folk
	) {
		this.table = new Table(folk);
		this.object.name = 'crowd';
		this.pictures = new Pictures(sharp('medium'));
		const { list } = this.table.folk;
		this.walkers = new Walkers(this.table);
		this.jobs = Uint8Array.from(list, ({ job }) =>
			job === 'steward' ? 1 : job === 'queue' ? 2 : 0
		);
		this.turns = Float32Array.from(list, ({ turn }) => turn);
		list.forEach(({ job }, i) => job === 'flag' && this.poles.push(i));
		this.uniforms = {
			uLibrary: { value: null },
			uFans: { value: this.table.texture },
			uPoses: { value: null },
			uHeat: { value: new Vector2() },
			uGoal: { value: new Vector2(9999, 9999) },
			uSong: { value: [new Vector4(), new Vector4()] },
			uApplause: { value: 0 },
			uPause: { value: 0 },
			uWave: { value: new Vector2() },
			uBall: { value: new Vector4() },
			uVisitor: { value: new Vector4() },
			uEye: { value: new Vector3() }
		};
	}

	/** Everything that takes long, a little at a time. */
	*raise(): Generator<unknown> {
		this.uniforms.uPoses!.value = table(bakeClips(), WIDTH, ROWS);
		yield;
		// Where they come to somebody who is near already, they come dressed for the day.
		const air = this.host.kit.now?.()?.air;
		if (air) [this.season, this.wet] = [air.season, isWet(air)];
		this.light = this.season === 'summer' && !this.wet;
		yield* this.table.dress(this.wardrobe, this.season, this.wet);
		const { library, uniforms, wardrobe } = this;
		uniforms.uLibrary!.value = library.texture();
		yield;
		this.near = new Near(this.table, library, wardrobe.closest(), wardrobe.id('shade'), uniforms);
		this.take();
		yield;
		this.far = new Far(this.table, this.pictures, uniforms, {
			scarf: clip('scarf'),
			film: clip('film')
		});
		this.object.add(this.near.object, this.far.mesh);
	}
	private take(): void {
		const { pictures, host, library, wardrobe, uniforms, light } = this;
		pictures.take(host.kit.renderer, library, wardrobe, uniforms, light);
	}

	private weather({ frame }: Look): void {
		const { season } = frame.air;
		const wet = isWet(frame.air);
		if (season !== this.season || wet !== this.wet) {
			[this.season, this.wet] = [season, wet];
			this.dressing = this.table.dress(this.wardrobe, season, wet);
			const light = season === 'summer' && !wet;
			if (light !== this.light) {
				this.light = light;
				this.take();
			}
		}
		if (!this.dressing) return;
		// A film's single picture wants everybody dressed at once.
		const cut = !frame.dt || Math.abs(frame.time - this.time) > 0.5;
		do {
			if (this.dressing.next().done) {
				this.dressing = undefined;
				this.walkers.undress();
			}
		} while (cut && this.dressing);
	}

	private tell(second: number | null, { frame: { time }, eye, far }: Look): void {
		const u = this.uniforms;
		const mood = moodAt(second);
		(u.uHeat!.value as Vector2).set(...mood.heat);
		(u.uGoal!.value as Vector2).set(...mood.goal);
		mood.songs.forEach(({ act, share, swell, hop }, i) => {
			(u.uSong!.value as Vector4[])[i]!.set(act, share, swell, hop);
		});
		u.uApplause!.value = mood.applause;
		u.uPause!.value = mood.pause;
		(u.uWave!.value as Vector2).set(...mood.wave);
		const at = second === null ? ([0, 0, 0] as const) : watched.at(second);
		(u.uBall!.value as Vector4).set(...at, mood.play ? 1 : 0);
		const heads = far < 110 ? this.visitor.look(eye, time) : 0;
		(u.uVisitor!.value as Vector4).set(...this.visitor.at, heads);
		this.shares[0] = fullAt(second);
		this.shares[1] = stewardsAt(second);
		this.shares[2] = queuesAt(second);
	}

	private readonly here = (i: number): boolean =>
		this.turns[i]! < this.shares[this.jobs[i]!]! && !this.walkers.away.has(i);

	update(look: Look): void {
		const { frame, eye, far, hour } = look;
		if (!this.near || !this.far) return;
		this.weather(look);
		const second = crowdSecond(hour, frame.time);
		this.tell(second, look);
		const cut = !frame.dt || Math.abs(frame.time - this.time) > 0.5;
		this.time = frame.time;
		this.walkers.update(second, cut);
		(this.uniforms.uEye!.value as Vector3).copy(eye);
		const { camera, quality } = frame;
		if (this.pictures.resize(sharp(quality))) this.take();
		const { on } = this.walkers;
		this.object.updateWorldMatrix(true, false);
		const parent = this.object.matrixWorld;
		const poles = far < 420 ? this.poles : [];
		const until = this.near.update(camera, parent, quality, this.here, on, poles);
		this.far.update(camera, parent, far, until, this.here, on);
	}

	/** How many of the plan's places are taken: `taken(place, full)` says which. */
	full(hour: number): number {
		return fullAt(crowdSecond(hour, this.time));
	}

	dispose(): void {
		this.near?.dispose();
		this.far?.dispose();
		this.pictures.dispose();
		this.table.dispose();
		for (const name of ['uLibrary', 'uPoses']) this.uniforms[name]!.value?.dispose();
	}
}

/** The crowd as a guest of the building; making it is spread over many frames. */
export function* buildCrowd(host: Host): Generator<unknown, Guest> {
	const folk = yield* gathering();
	yield* mouldFans();
	const crowd = new Crowd(host, folk);
	yield;
	yield* crowd.raise();
	return crowd;
}
