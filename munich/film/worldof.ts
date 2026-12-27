// The world of an episode: one hour, one weather, one lens, one way to carry the camera, colours of
// its own and one light that rules. Its shots inherit all of it and name only what they change, so an
// episode keeps its face. Eight worlds to start from; anybody may write a ninth.
import type { Air } from '../engine/part';
import { type Ground, type Take, takenAt, type Taking } from './lens';
import type { Shot, World } from './types';

/** The light everything else in the picture gives way to. */
export type Ruler =
	| 'lamps'
	| 'mist'
	| 'low sun'
	| 'high sun'
	| 'lightning'
	| 'windows'
	| 'station'
	| 'first sun';

export type WorldOf = {
	name: string;
	/** What one hears, smells and feels there: for whoever writes and sounds the episode. */
	senses: string;
	world: World;
	take: Take;
	rules: Ruler;
	/** Nobody has judged a picture of it yet, or the last one was bad: not for a film so far. */
	unseen?: true;
};

/**
 * A lens is only open if something stands near it: at `focus` metres each of these wants a rail, a
 * shoulder, a post or a trunk, which the shot puts there or names as `{ at: [x, height, z] }`. Where
 * everything shall be sharp there is no `stop` at all.
 */
export const WORLDS = {
	'rain-at-night': {
		name: 'rain-at-night',
		unseen: true,
		senses: 'Tyres hiss on wet stone, a gutter runs over, wool smells, light lies upside down.',
		world: { hour: 22.6, season: 'autumn', weather: 'rain' },
		rules: 'lamps',
		take: {
			lens: { mm: 50, stop: 1.4, focus: 3, shutter: 180 },
			exposure: { stops: -0.2 },
			colour: {
				...{ lights: 0.3, shadows: -0.45, contrast: 1.12, black: -0.35, colourful: 0.92 },
				...{ keeps: { hue: 5, wide: 28, strong: 1.25 }, grain: 0.7, halation: 0.8 }
			},
			glass: { drops: 0.45 },
			carried: { how: 'dolly' }
		}
	},
	'fog-at-dawn': {
		name: 'fog-at-dawn',
		unseen: true,
		senses: 'Every sound is near or gone. A bell has no direction. The air tastes of river.',
		world: { hour: 7.9, season: 'autumn', weather: 'fog' },
		rules: 'mist',
		take: {
			lens: { mm: 85, stop: 2, focus: 4, shutter: 180 },
			exposure: { stops: 0.2 },
			colour: {
				...{ lights: 0.05, shadows: -0.15, contrast: 0.88, black: 0.4, colourful: 0.55 },
				...{ keeps: { hue: 28, wide: 22, strong: 0.95 }, grain: 0.35, halation: 0.3 }
			},
			glass: { mist: 0.35 },
			carried: { how: 'tripod' }
		}
	},
	'leaves-by-water': {
		name: 'leaves-by-water',
		unseen: true,
		senses: 'Oars knock, a child laughs over the water, warm wood, green light on the skin.',
		world: { hour: 18.2, season: 'summer', weather: 'clear' },
		rules: 'low sun',
		take: {
			lens: { mm: 75, stop: 2, focus: 6, shutter: 180 },
			exposure: { stops: 0.1 },
			colour: {
				...{ lights: 0.38, shadows: 0.05, contrast: 1.06, black: 0, colourful: 1.1 },
				...{ grain: 0.2, halation: 0.4 }
			},
			glass: { scratch: { angle: 32, strong: 0.55 } },
			carried: { how: 'boat' }
		}
	},
	'bare-noon': {
		name: 'bare-noon',
		unseen: true,
		senses: 'Hot stone, shutters down, one fly. No shadow is long enough to stand in.',
		world: { hour: 13.2, season: 'summer', weather: 'clear' },
		rules: 'high sun',
		take: {
			lens: { mm: 28, shutter: 70 },
			exposure: { stops: 0.3 },
			colour: { lights: 0, shadows: 0, contrast: 1.24, black: -0.5, colourful: 0.88, grain: 0.1 },
			carried: { how: 'tripod' }
		}
	},
	'storm-at-dusk': {
		name: 'storm-at-dusk',
		unseen: true,
		senses: 'Awnings crack like sails, dust before the first drop, then everything at once.',
		world: { hour: 21.3, season: 'summer', weather: 'storm' },
		rules: 'lightning',
		take: {
			lens: { mm: 32, stop: 1.8, focus: 2.5, shutter: 200 },
			// Held, so that lightning burns into the picture and hardly darkens what follows.
			exposure: { stops: 0, held: 0 },
			colour: {
				...{ lights: -0.12, shadows: -0.7, contrast: 1.3, black: -0.7, colourful: 0.72 },
				...{ grain: 0.8, halation: 0.5 }
			},
			glass: { drops: 0.9 },
			carried: { how: 'shoulder', much: 1.3 }
		}
	},
	'snow-in-the-blue-hour': {
		name: 'snow-in-the-blue-hour',
		unseen: true,
		senses: 'Steps creak, sound falls dead, cold in the teeth. Behind every pane it is warm.',
		world: { hour: 17.3, season: 'winter', weather: 'snow' },
		rules: 'windows',
		take: {
			lens: { mm: 65, stop: 1.8, focus: 6, shutter: 90 },
			exposure: { stops: 0.15 },
			colour: {
				...{ lights: 0.1, shadows: -0.85, contrast: 0.98, black: 0.1, colourful: 0.95 },
				...{ keeps: { hue: 34, wide: 24, strong: 1.22 }, grain: 0.45, halation: 0.9 }
			},
			glass: { mist: 0.6 },
			carried: { how: 'tram' }
		}
	},
	'under-the-city': {
		name: 'under-the-city',
		unseen: true,
		senses: 'Wind before the train, brake dust, a hum one only hears when it stops.',
		world: { hour: 23.6, season: 'spring', weather: 'clear' },
		rules: 'station',
		take: {
			lens: { mm: 40, stop: 1.4, focus: 3, shutter: 180 },
			exposure: { stops: -0.35 },
			colour: {
				...{ lights: -0.25, shadows: -0.1, contrast: 1.34, black: -1, colourful: 0.6 },
				...{ keeps: { hue: 215, wide: 26, strong: 1.15 }, grain: 1, halation: 0.6 }
			},
			carried: { how: 'shoulder' }
		}
	},
	'first-light': {
		name: 'first-light',
		unseen: true,
		senses: 'Swifts, a bakery, cold tiles that begin to tick in the sun. Nobody owns the city yet.',
		world: { hour: 6.7, season: 'spring', weather: 'clear' },
		rules: 'first sun',
		take: {
			lens: { mm: 100, shutter: 180 },
			exposure: { stops: -0.1 },
			colour: {
				...{ lights: 0.75, shadows: -0.4, contrast: 1.05, black: 0.05, colourful: 1.05 },
				...{ grain: 0.25, halation: 0.2 }
			},
			glass: { scratch: { angle: -18, strong: 0.35 } },
			carried: { how: 'drone' }
		}
	}
} satisfies Record<string, WorldOf>;
export type WorldName = keyof typeof WORLDS;

/** A shot as its writer writes it: only what differs from the episode's world. */
export type Draft = Omit<Shot, 'world' | 'take'> & { world?: Partial<World>; take?: Take };

/** Field by field for what is made of fields; a new way of carrying or a new light replaces all. */
function over(of: Take, own: Take = {}): Take {
	const merged = <K extends 'lens' | 'exposure' | 'colour' | 'glass'>(key: K) =>
		of[key] || own[key] ? { [key]: { ...of[key], ...own[key] } } : {};
	return {
		...of,
		...own,
		...merged('lens'),
		...merged('exposure'),
		...merged('colour'),
		...merged('glass')
	};
}

/** A full shot from its world and its own words. */
export const inherit = (of: WorldOf, draft: Draft): Taking & { take: Take } => ({
	...draft,
	world: { ...of.world, ...draft.world },
	take: over(of.take, draft.take)
});

/** All shots of an episode, in one world. */
export const shotsIn = (of: WorldOf, drafts: readonly Draft[]) =>
	drafts.map((draft) => inherit(of, draft));

/** The worlds of which a picture has been looked at and found good enough to film in. */
export const offered = (): WorldOf[] => Object.values<WorldOf>(WORLDS).filter((w) => !w.unseen);

/**
 * How soft the far things of a shot become at most: the radius of a point of light, in pixels of a
 * picture 1080 lines high. A lens that is open and stays under 2 or 3 is open in name only.
 */
export function softest(shot: Taking, ground: Ground): number {
	let most = 0;
	for (let t = 0; t <= shot.lasts; t += 0.5)
		most = Math.max(most, (takenAt(shot, t, ground)?.sharp?.far ?? 0) * 1080);
	return most;
}

/** Whether a light can really rule at this height of the sun, in this air. */
export function shines(rules: Ruler, sun: number, air: Air): boolean {
	const clear = air.cover < 0.6 && air.fog < 0.3;
	switch (rules) {
		case 'lamps':
			return air.night > 0.8;
		case 'station':
			return true;
		case 'windows':
			return air.night > 0.5 && sun > -9;
		case 'lightning':
			return air.rain > 0.9 && sun < 3;
		case 'mist':
			return air.fog > 0.8 && sun > -4 && sun < 8;
		case 'high sun':
			return clear && sun > 50;
		case 'low sun':
			return clear && sun > 8 && sun < 32;
		case 'first sun':
			return clear && sun > 0.5 && sun < 9 && air.hour < 12;
	}
}

/** What sets two worlds apart so far that nobody could overlook it. */
export function apart(a: WorldOf, b: WorldOf): string[] {
	const stops = (x: number, y: number) => Math.abs(Math.log2(x / y));
	const [la, lb] = [a.take.lens!, b.take.lens!];
	const [ca, cb] = [a.take.colour!, b.take.colour!];
	const far = (key: 'lights' | 'shadows' | 'contrast' | 'black' | 'colourful', by: number) =>
		Math.abs((ca[key] ?? 0) - (cb[key] ?? 0)) >= by;
	const found: [string, boolean][] = [
		['weather', a.world.weather !== b.world.weather],
		['season', a.world.season !== b.world.season],
		['hour', Math.abs(a.world.hour - b.world.hour) >= 2],
		['light', a.rules !== b.rules],
		['lens', stops(la.mm as number, lb.mm as number) >= 0.4],
		['opening', stops((la.stop ?? 16) as number, (lb.stop ?? 16) as number) >= 1],
		['carriage', a.take.carried!.how !== b.take.carried!.how],
		['lights', far('lights', 0.3)],
		['shadows', far('shadows', 0.3)],
		['contrast', far('contrast', 0.15)],
		['black', far('black', 0.4)],
		['colours', far('colourful', 0.25)]
	];
	return found.filter(([, is]) => is).map(([what]) => what);
}
