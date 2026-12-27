// How a scene is written down: a place, its air, and casts, each a function from the second to
// what sounds then.
import { fadeAt } from '../asks/ask';
import { answering, type RoomName } from '../echo';
import type { Score } from '../render';
import { GROUNDS, type Shoe, SHOES, type Under } from '../rows';
import { quiet, type Scene } from '../scene';
import { type Clock, ringing, type Tower } from '../clock';
import { type Source, Teller } from '../sources';

export type Cast = (time: number) => Source[];
export type Plot = {
	about: string;
	lasts: number;
	room?: RoomName;
	air?: Partial<Scene>;
	/** Air that changes while the scene lasts. */
	change?: (time: number) => Partial<Scene>;
	cast?: Cast;
	/** The hour, and the towers in earshot. */
	bells?: { clock: Clock; towers?: readonly Tower[] };
};

/** Ground and shoe as the one number a step carries. */
export const groundOf = (under: Under, shoe: Shoe = 'leather') =>
	GROUNDS.indexOf(under) * 8 + SHOES.indexOf(shoe);

export const together =
	(...casts: Cast[]): Cast =>
	(time) =>
		casts.flatMap((cast) => cast(time));

export const still =
	(...sources: Source[]): Cast =>
	() =>
		sources;

export function score(plot: Plot): Score {
	const { about, lasts, room = 'street', air = {}, change, cast, bells } = plot;
	const teller = new Teller();
	return {
		about,
		lasts,
		at(time) {
			const now = { room, ...air, ...change?.(time) };
			const scene: Scene = { ...quiet(), ...now, ...answering(now.room as RoomName), time };
			teller.begin();
			for (const source of cast?.(time) ?? []) teller.say(source, scene);
			if (bells) {
				const eye = { x: scene.x, y: scene.above, z: scene.z };
				const { tolls, sources } = ringing(bells.clock, time, eye, bells.towers);
				teller.tolls = tolls;
				for (const source of sources) teller.say(source, scene);
			}
			return teller.word(scene);
		}
	};
}

export const between = (a: number, b: number, v: number) => {
	const u = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return u * u * (3 - 2 * u);
};

type Walk = {
	from: readonly [number, number];
	to: readonly [number, number];
	/** Seconds at which they set out, and metres a second. */
	at?: number;
	pace?: number;
	shoe?: Shoe;
	on: (x: number, z: number) => Under;
	wet?: number;
	case?: boolean;
};

/** Somebody who walks in a line, and what they pull behind them. */
export function walker(id: number, w: Walk): Cast {
	const { from, to, at = 0, pace = 1.35, shoe = 'leather', on, wet = 0 } = w;
	const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const [dx, dz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
	return (time) => {
		const run = (time - at) * pace;
		if (run < 0 || run > long) return [];
		const [x, z] = [from[0] + dx * run, from[1] + dz * run];
		const strides = pace / 1.42;
		const foot = { a: strides, b: strides * time, c: groundOf(on(x, z), shoe), d: wet };
		const all: Source[] = [{ kind: 'step', id, x, y: 0.03, z, ...foot }];
		if (!w.case) return all;
		const [cx, cz] = [x - dx * 0.75, z - dz * 0.75];
		const ground = GROUNDS.indexOf(on(cx, cz));
		all.push({ kind: 'case', id, x: cx, y: 0.15, z: cz, a: pace, b: run, c: ground, d: wet });
		return all;
	};
}

type Drive = {
	/** Seconds at which it is nearest, how far that is, and metres a second. */
	at: number;
	away: number;
	speed: number;
	/** 1 from left to right, -1 the other way. */
	way?: 1 | -1;
	wet?: number;
	on?: Under;
	/** 0 electric, 1 petrol, 2 diesel, 3 a bus; for a bicycle 1 means that it rings. */
	fuel?: number;
};

/** Something that drives past along a street before us. */
export function passing(kind: 'car' | 'bus' | 'bike' | 'tram', id: number, d: Drive): Cast {
	const { at, away, speed, way = 1, wet = 0, on = 'asphalt', fuel = 1 } = d;
	return (time) => {
		const run = (time - at) * speed;
		if (Math.abs(run) > 260) return [];
		const louder = fadeAt(Math.abs(run), 260);
		// One hears the part of a tram that is nearest, not its middle.
		const half = kind === 'tram' ? 17 : 0;
		const x = way * (Math.abs(run) <= half ? 0 : run - Math.sign(run) * half);
		if (kind === 'tram') return [{ kind, id, x, y: 0.5, z: -away, a: speed, e: run + 500, louder }];
		return [
			{
				...{ kind, id, x, y: 0.4, z: -away, louder },
				...{ a: speed, c: wet, d: GROUNDS.indexOf(on), e: fuel, f: run + 300 }
			}
		];
	};
}
