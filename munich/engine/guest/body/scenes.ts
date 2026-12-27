// Moments for the small stage: what somebody does at a second, without the city that makes them do
// it. Each one is a line of what the walker would tell the body.
import { motorcycle } from '../kinds/motorcycle';
import type { DoingNow, Grasp } from './doing';
import { strideAt } from './feet';
import { type Feet, MANNERS } from './manners';
import type { Pane } from './mirror';

type V3 = [number, number, number];
const set = (g: Grasp, does: Grasp['does'], id: number, at: V3, way: V3, thick = 0): void => {
	g.does = does;
	g.id = id;
	g.at = at;
	g.way = way;
	g.thick = thick;
};
export type Prop =
	| 'pole'
	| 'stairs'
	| 'rail'
	| 'button'
	| 'kerb'
	| 'bike'
	| 'moto'
	| 'boat'
	| 'pane'
	| 'puddle';
export type Scene = {
	props: readonly Prop[];
	/** A lamp overhead, for the night. */
	lamp?: readonly [number, number, number];
	pane?: Pane;
	/** Fills in what is done at second `t`. The eye starts at 1.7 m, looking north. */
	at(doing: DoingNow, t: number): void;
};

/** Going ahead at a speed, eyes and feet. */
function goes(doing: DoingNow, speed: number, t: number): void {
	doing.goAhead = speed;
	doing.ahead = speed * t;
	doing.steps = doing.ahead / strideAt(speed);
	const nod = 0.011 * Math.cos(doing.steps * Math.PI * 2);
	doing.eyeAt(0, 1.7 + nod, doing.ahead);
}
const FEET: Feet = [
	[0, 0, 0],
	[0, 0, 0]
];
const stair = (ahead: number) => Math.max(0, Math.floor(ahead / 0.3)) * 0.165;

export const SCENES = {
	stand: { props: [], at: (d) => d.eyeAt(0, 1.7, 0) },
	walk: { props: [], at: (d, t) => goes(d, 1.4, t) },
	run: { props: [], at: (d, t) => goes(d, 4, t) },
	/** In a tram: its pole ahead to the right, and it brakes. */
	pole: {
		props: ['pole'],
		at(d, t) {
			const push = t > 0.4 ? -1.6 : 0;
			d.on = 'tram';
			d.pushAhead = push;
			d.eyeAt(0, 1.7, t > 0.4 ? 0.05 : 0);
			if (t > 0.4) set(d.hands[0], 'hold', 1, [-0.3, 1.42, 0.42], [0, 1, 0], 0.017);
		}
	},
	button: {
		props: ['pole', 'button'],
		at(d, t) {
			d.on = 'tram';
			d.eyeAt(0, 1.7, 0);
			if (t > 0.2) set(d.hands[0], 'press', 1, [-0.26, 1.24, 0.42], [0.3, 0, -0.95]);
		}
	},
	stairs: {
		props: ['stairs', 'rail'],
		at(d, t) {
			goes(d, 0.55, t);
			d.up = (_l, ahead) => stair(ahead);
			d.eye.y += Math.max(0, d.ahead - 0.15) * 0.55;
			const a = d.ahead + 0.42;
			// The hand slides along with whoever climbs.
			set(d.hands[0], 'rest', 1, [-0.42, 0.95 + Math.max(0, a) * 0.55, a], [0, 0.88, -0.48], 0.021);
		}
	},
	kerb: {
		props: ['kerb'],
		at(d, t) {
			d.eyeAt(0, 1.7, 0);
			if (t > 0.3) set(d.hands[0], 'thumb', 1, [0, 1, 0], [0, 1, 0]);
		}
	},
	wave: {
		props: [],
		at(d, t) {
			d.eyeAt(0, 1.7, 0);
			if (t > 0.3) set(d.hands[0], 'wave', 1, [0, 1, 0], [0, 1, 0]);
		}
	},
	bench: {
		props: [],
		at(d, t) {
			d.on = 'bench';
			d.sits = { at: [0, 0, 0], face: 0, high: 0.45, feet: null };
			d.eyeAt(0, 1.7 - 0.5 * (1 - Math.exp(-t / 0.25)), 0);
		}
	},
	/** On a motorcycle's saddle, both hands on the bar. */
	bike: {
		props: ['bike'],
		at(d) {
			d.on = 'bike';
			const feet = [
				[-0.2, 0.3, -0.02],
				[0.2, 0.3, -0.02]
			] as const;
			d.sits = { at: [0, 0, -0.32], face: 0, high: 0.79, feet };
			d.eyeAt(0, 1.52, -0.08);
			set(d.hands[0], 'hold', 1, [-0.33, 1.07, 0.32], [-0.98, -0.02, -0.17], 0.017);
			set(d.hands[1], 'hold', 1, [0.33, 1.07, 0.32], [0.98, -0.02, -0.17], 0.017);
		}
	},
	/** Behind the rider of a real motorcycle out of the traffic, where kinds/motorcycle.ts seats one. */
	pillion: {
		props: ['moto'],
		at(d) {
			d.on = 'motorcycle';
			const place = motorcycle.room('compact').seats[0]!;
			d.sits = { at: place.at, face: 0, high: 0.08, feet: null };
			MANNERS.motorcycle!(d, place, null!, 0, FEET);
			d.eyeAt(place.at[0], place.at[1] + place.eye!, place.at[2] + 0.02);
		}
	},
	/** At the oars of a rowing boat on the Kleinhesseloher See, looking back over the stern. */
	oars: {
		props: ['boat'],
		at(d, t) {
			d.on = 'boat';
			const beat = Math.sin((t * Math.PI * 2) / 2.35);
			d.sits = {
				at: [0, 0.02, 0],
				face: 0,
				high: 0.3,
				feet: [
					[-0.13, 0.06, 0.68],
					[0.13, 0.06, 0.68]
				]
			};
			d.eyeAt(0, 1.08, 0.05 + 0.07 * beat);
			const a = 0.42 + 0.17 * beat;
			set(d.hands[0], 'hold', 1, [-0.2, 0.62, a], [-0.93, -0.12, -0.3 * beat], 0.019);
			set(d.hands[1], 'hold', 1, [0.2, 0.62, a], [0.93, -0.12, -0.3 * beat], 0.019);
		}
	},
	/** A guest in the stern, one hand on the edge of the boat. */
	gunwale: {
		props: ['boat'],
		at(d, t) {
			d.on = 'boat';
			d.sits = { at: [0, 0.02, 0], face: 0, high: 0.3, feet: null };
			d.eyeAt(0, 1.08, 0);
			if (t > 0.2) set(d.hands[0], 'rest', 1, [-0.565, 0.515, 0.2], [0, 1, 0], 0.016);
		}
	},
	/** By a dark window at night. */
	glass: {
		props: ['pane'],
		lamp: [0.7, 2.3, -0.35],
		pane: { at: [0, 1.5, -1.1], out: [0, 0, 1], wide: 0.9, high: 0.8, water: false },
		at(d, t) {
			d.eyeAt(0, 1.7, 0);
			if (t > 0.3) set(d.hands[0], 'wave', 1, [0, 1, 0], [0, 1, 0]);
		}
	},
	/** Bent forward over a puddle: straight above it one's own coat hides the picture in it. */
	puddle: {
		props: ['puddle'],
		at(d) {
			d.eyeAt(1.2, 1.62, 0.6);
			d.eye.z -= 0.2;
		}
	}
} satisfies Record<string, Scene>;
export type SceneName = keyof typeof SCENES;
