// Single poses by name, for looks at one bird and for the gate that measures them.
import { ACTS, act, actNumber, type Moment } from './acts';
import type { Kind } from './kinds';
import { newPose, type Pose } from './skeleton';

const spare = newPose();
const moment: Moment = {
	...{ gone: 0, speed: 0, rise: 0, swing: 0, afloat: 0, since: 0, lasts: 6 },
	...{ own: 0.31, time: 0 }
};

type Show = (p: Pose, kind: Kind, second: number) => void;
const showing =
	(name: (typeof ACTS)[number], afloat: number, speed = 0): Show =>
	(p, kind, second) => {
		Object.assign(moment, { gone: second * speed, speed, afloat, since: second % 6, time: second });
		act(p, spare, kind, actNumber(name), moment);
	};

/** Every act by its name on the ground, and with "wet-" before it on the water. */
export const POSES: Record<string, Show> = {
	...Object.fromEntries(ACTS.map((a) => [a, showing(a, 0)])),
	...Object.fromEntries(ACTS.map((a) => [`wet-${a}`, showing(a, 1)])),
	stand: showing('go', 0),
	walk: (p, k, t) => showing('go', 0, k.gait.walk)(p, k, t),
	swim: (p, k, t) => showing('go', 1, k.gait.swim)(p, k, t)
};
