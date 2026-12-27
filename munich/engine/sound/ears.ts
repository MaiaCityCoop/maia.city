// The one listener of the city, at the camera: asks every part what sounds, works out the place,
// and packs it all into the word the mixer understands. No browser is needed for any of it.
import type { Camera } from 'three';
import { Vector3 } from 'three';
import type { Layer } from '../../film/types';
import type { Air, Quality } from '../part';
import type { Ask, Here } from './asks/ask';
import { Follow, ringing } from './clock';
import { Cuts } from './cut';
import { answering, type RoomName } from './echo';
import type { Told } from './mixer';
import type { Crowns, Place } from './place';
import { FINE, quiet, type Scene } from './scene';
import { settle, type Source, Teller } from './sources';

/** What the ears need to know of a frame; engine/part.ts Frame has all of it. */
export type Moment = {
	time: number;
	dt: number;
	camera: Camera;
	above: number;
	air: Air;
	quality?: Quality;
};
/** What the city knows beyond the frame, and the ears cannot see for themselves. */
export type Extra = {
	/** The room indoors, or the station one stands in. */
	room?: RoomName;
	below?: boolean;
	/** 1 with the head under water. */
	under?: number;
	/** 1 under an umbrella, and 0 to 1 how open the door to the street is. */
	umbrella?: number;
	door?: number;
	/** What stands in the picture, as a shot names it; without it, all of the city does. */
	layers?: readonly Layer[];
};

/** The hum of a town at each hour, decibels on a square: least at three, most in the evening. */
const HUM: readonly (readonly [number, number])[] = [
	...([
		[0, 38],
		[3, 33],
		[5, 36],
		[7, 46],
		[9, 48]
	] as const),
	...([
		[16, 48],
		[19, 49],
		[21, 45],
		[24, 38]
	] as const)
];
export function humAt(hour: number): number {
	const next = Math.max(
		HUM.findIndex(([h]) => h >= hour),
		1
	);
	const [a, b] = [HUM[next - 1]!, HUM[next]!];
	return a[1] + ((b[1] - a[1]) * (hour - a[0])) / (b[0] - a[0]);
}

/** Decibels of a town in which nobody drives: only the air over the land. */
const STILL = 30;
const FULL = { spring: 0.55, summer: 1, autumn: 0.5, winter: 0 } as const;

export class Ears {
	readonly teller = new Teller();
	private readonly asks: { ask: Ask; layer?: Layer }[] = [];
	private readonly cuts = new Cuts();
	private readonly look = new Vector3();
	private readonly follow = new Follow();
	private readonly scene: Scene = quiet();
	private ear = Number.NaN;
	private last = 0;

	constructor(
		private readonly place: Place,
		private readonly crowns: Crowns
	) {}

	/** `layer` is what must be in the picture for it to be heard. */
	add(ask: Ask, layer?: Layer): this {
		this.asks.push({ ask, layer });
		return this;
	}

	/** The word for this moment. The mixer glides to it over `span` seconds. */
	hear({ time, dt, camera, above, air, quality }: Moment, extra: Extra = {}): Told {
		const { teller, scene, place } = this;
		const { x, y, z } = camera.position;
		camera.getWorldDirection(this.look);
		const below = !!extra.below;
		const indoors = !!extra.room && !below;
		const street = y - above;
		const shows = (layer: Layer) => !extra.layers || extra.layers.includes(layer);
		this.surround(scene, { x, z, above }, air, extra, shows);
		scene.cut = this.cuts.at(time, camera.position, above, air);
		scene.fine = FINE[quality ?? 'high'];
		scene.time = time;
		scene.span = Math.min(Math.max(dt, 1 / 120), 0.1);
		scene.yaw = Math.atan2(this.look.x, -this.look.z);
		const here: Here = { x, y, z, above, time, air, below, inside: indoors, shows };
		teller.begin();
		const say = (source: Source) => {
			// From indoors all of the street is behind the wall, as far as the door is shut.
			if (indoors) source.behind = Math.max(source.behind ?? 0, 1 - scene.open);
			teller.say(source, scene, street);
		};
		for (const { ask, layer } of this.asks) if (!layer || shows(layer)) ask(here, say);
		// Bells hang in towers, and walls hide what is behind them, where there are any.
		const built = shows('blocks');
		if (!below && built) {
			const { tolls, sources } = ringing(this.follow.to(air.hour, time), time, { x, y, z });
			teller.tolls = tolls;
			for (const s of sources) say(s);
		}
		// What is high in the air has no house before it; below, trains.ts knows the concrete.
		const hide = (s: Source) =>
			below || !built || s.y > street + 20 ? 0 : place.between(here, s.x, s.y, s.z);
		const word = teller.word(scene, street, hide);
		// Ears take a moment to get used to a noise, but after a cut they have long been there.
		this.ear = scene.cut ? teller.usedTo() : settle(this.ear, scene.ear, time - this.last);
		scene.ear = this.ear;
		this.last = time;
		return word;
	}

	/** The air around the listener, as the mixer's beds need it. */
	private surround(
		scene: Scene,
		{ x, z, above }: { x: number; z: number; above: number },
		air: Air,
		extra: Extra,
		shows: Here['shows']
	): void {
		const { below, under = 0, umbrella = 0 } = extra;
		const room = extra.room ?? (shows('blocks') ? this.place.room(x, z, above) : 'field');
		const sheltered = !extra.room && room === 'passage';
		const open = extra.room ? (extra.door ?? 0) : below ? 0 : sheltered ? 0.75 : 1;
		const high = Math.min(Math.max((above - 20) / 200, 0), 1);
		const trees = above < 40 && !extra.room && shows('trees') ? this.crowns.near(x, z) : 0;
		Object.assign(scene, { x, z, above, open, under, ...answering(room) });
		// Drops fall on the street: from high up one hears them no more.
		scene.rain = !shows('weather')
			? 0
			: air.rain * (sheltered ? 0.25 : 1) * Math.max(1 - above / 45, 0.12);
		scene.wet = air.wet;
		scene.snow = air.snow;
		// Between houses there is half the wind there is over the roofs.
		const lee = room === 'field' || room === 'lake' ? 0.9 : room === 'square' ? 0.7 : 0.5;
		scene.wind = air.wind * (lee + (1.35 - lee) * high);
		const [wx, wz] = air.windTo;
		const [sin, cos] = [Math.sin(scene.yaw), Math.cos(scene.yaw)];
		scene.windRight = wx * cos + wz * sin;
		scene.windAhead = wx * sin - wz * cos;
		scene.leaves = trees * FULL[air.season];
		scene.dry = air.season === 'autumn' && air.wet < 0.3 && air.snow < 0.2 ? 0.3 + 0.7 * trees : 0;
		scene.metal = room === 'field' ? 0.1 : 0.55;
		scene.cloth = umbrella;
		// Snow swallows the town; from above one hears more of it at once.
		const town = shows('traffic') ? humAt(air.hour) : Math.min(humAt(air.hour), STILL);
		// Behind the gateway the houses keep it out.
		const shut = room === 'yard' ? 7 * Math.max(1 - above / 14, 0) : 0;
		scene.hum = town - shut - 9 * air.snow - (below ? 14 : 0) + 3 * high;
	}
}
