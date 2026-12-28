// The sound of a shot of the series, worked out without a browser or a graphics card: the same
// traffic, the same people and the same camera as in the picture, second by second.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { PerspectiveCamera } from 'three';
import { heightField, type HeightMeta } from '../../../city/height';
import { readOutlines, Walls } from '../../../city/outlines';
import { unpack } from '../../../city/pack';
import { hourAt, poseAt } from '../../../film/path';
import { stateAt } from '../../../film/screen';
import { SERIES } from '../../../film/series';
import type { Layer, Mix, Shot } from '../../../film/types';
import { airFor } from '../../air';
import { wanted } from '../../mixer';
import type { Baked, Kit } from '../../parts';
import { populate } from '../../people/plan';
import { inBlocks, People } from '../../people/table';
import { DAY, sunAt } from '../../sun';
import { buildPlan } from '../../traffic/network/plan';
import { World } from '../../traffic/sim/world';
import { yardLife } from '../../yards/life';
import { yardSounds } from '../../yards/life/sound';
import { earsOf } from '../asks';
import type { Ask } from '../asks/ask';
import { peopleSounds } from '../asks/people';
import { trafficSounds } from '../asks/traffic';
import type { Ears } from '../ears';
import { render, type Score, type Taken } from '../render';

const file = <M>(name: string) => {
	const packed = readFileSync(new URL(`../../../assets/${name}.bin`, import.meta.url));
	return unpack<M>(new Uint8Array(gunzipSync(packed)).buffer);
};

export type Quiet = {
	ears: Ears;
	people: People;
	height: (x: number, z: number) => number;
	/** The kept versions a shot shows; of an older street's traffic nobody knows where it drives. */
	shown: { mix: Mix };
};

/** The city with nothing to look at: heights, walls, traffic and people. */
export function quietCity(): Quiet {
	const { meta, arrays } = file<HeightMeta>('terrain');
	const height = heightField(meta, arrays.cm as Int16Array);
	const names = ['ground', 'buildings', 'props', 'streets', 'lines'] as const;
	const baked = Object.fromEntries(names.map((n) => [n, file(n)])) as Baked;
	const walls = new Walls(readOutlines(baked.buildings.arrays));
	const blocked = (x: number, z: number, r: number) => walls.blocks(x, z, r);
	const world = new World(buildPlan(baked, height, blocked));
	const town = populate({ baked, height, walls } as Pick<Kit, 'baked' | 'height' | 'walls'>);
	// The yards' people are heard too, and what else sounds there.
	const yards = yardLife({ baked, height, walls }, town.ways, town.floor);
	const people = new People(inBlocks([...town.people, ...yards.people]), town.ways, height);
	const props = baked.props.arrays as Record<string, ArrayLike<number>>;
	const shown = { mix: {} as Mix };
	// The page mutes a part that a film hides, so the tool must too, or the two would not sound alike.
	const newest = (layer: Layer, ask: Ask): Ask =>
		((here, say) => wanted(shown.mix, layer) || ask(here, say)) as Ask;
	const ears = earsOf({ walls, height, props })
		.add(newest('traffic', trafficSounds(world)), 'traffic')
		.add(newest('people', peopleSounds(people)), 'people')
		.add(newest('people', yardSounds(yards.doors)), 'people');
	return { ears, height, people, shown };
}

/** `starts` is the shot's first second in its episode: the player counts time from there. */
export function scoreOfShot(shot: Shot, starts = 0, city = quietCity()): Score {
	const { ears, height, shown } = city;
	const camera = new PerspectiveCamera(42, 16 / 9);
	return {
		about: `${shot.id}: ${shot.place}`,
		lasts: shot.lasts,
		settled: true,
		at(seconds) {
			// What is played before the shot begins, for tails and filters, is its own first moment.
			const inside = Math.min(Math.max(seconds, 0), shot.lasts);
			const { eye, look } = poseAt(shot, inside);
			const over = ([x, y, z]: readonly [number, number, number]) => y + height(x, z);
			camera.position.set(eye[0], over(eye), eye[2]);
			camera.lookAt(look[0], over(look), look[2]);
			camera.updateMatrixWorld();
			const hour = hourAt(shot, inside);
			const { season, weather } = shot.world;
			const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
			const { layers, mix } = stateAt(shot, inside).now;
			shown.mix = mix;
			const moment = { time: starts + seconds, dt: 0.02, camera, above: eye[1], air };
			return ears.hear(moment, { layers });
		}
	};
}

/** A shot of the series by its name, `shot:<id>`, or by its number, `shot:<episode>/<number>`. */
export function findShot(name: string): { shot: Shot; starts: number } | null {
	const [episode, number] = name.split('/').map(Number);
	for (const [e, { shots }] of SERIES.entries()) {
		let starts = 0;
		for (const [i, shot] of shots.entries()) {
			if (shot.id === name || (episode === e + 1 && number === i + 1)) return { shot, starts };
			starts += shot.lasts;
		}
	}
	return null;
}

/** Seconds in which one shot's sound turns into the next, too short to notice, too long to click. */
const CUT = 0.03;

/**
 * The sound of shots that follow each other, cut where the picture is cut. Each begins with ears
 * that have already got used to the place, as an editor would lay it. Its peaks are not bent yet.
 */
export function takeOfShots(shots: readonly Shot[], rate = 48000, city = quietCity()): Taken {
	const lasts = shots.reduce((sum, shot) => sum + shot.lasts, 0);
	const total = Math.round(lasts * rate);
	const whole = { left: new Float32Array(total), right: new Float32Array(total) };
	const out: Taken = { ...whole, near: new Float32Array(total) };
	const cut = Math.round(CUT * rate);
	let starts = 0;
	for (const shot of shots) {
		const more = Math.min(shot.lasts + CUT, lasts - starts);
		const taken = render(scoreOfShot(shot, starts, city), { seconds: more, rate, bent: false });
		const at = Math.round(starts * rate);
		for (const ear of ['left', 'right', 'near'] as const) {
			const [from, to] = [taken[ear], out[ear]];
			const long = Math.round(shot.lasts * rate);
			for (let i = 0; i < from.length && at + i < total; i++) {
				const rise = starts ? Math.min(i / cut, 1) : 1;
				const fall = i < long ? 1 : 1 - (i - long) / cut;
				to[at + i]! += from[i]! * Math.min(rise, Math.max(fall, 0));
			}
		}
		starts += shot.lasts;
	}
	return out;
}
