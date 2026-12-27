// The free city's screen over the stand-in: the real controls, buttons and lines, an empty town.
import type { Mover } from '../../engine/move/mover';
import { Moving } from '../../engine/move';
import { explore } from '../../ui/explore';
import { credit } from '../../ui/credit';
import { el } from '../../ui/dom';
import { Stay } from '../../ui/stay';
import { standIn } from './city';

const host = document.querySelector<HTMLElement>('main')!;
host.classList.add('munich');
const canvas = el('canvas', { tabIndex: 0 });
const stay = new Stay(canvas, () => {});
host.append(canvas, credit(), stay.notice.card);
const city = standIn(canvas);
// Whoever tries it asks the mover itself where the eye is.
type Seen = { mover?: Mover; city: typeof city; frames: number; track: number[][] };
const seen = globalThis as unknown as Seen;
seen.city = city;
seen.frames = 0;
/** Where the eye was after every step, and how many seconds that took. */
seen.track = [];
const { step } = Moving.prototype;
Moving.prototype.step = function (wish, dt, time) {
	seen.mover = this.mover;
	seen.frames++;
	const cam = step.call(this, wish, dt, time);
	seen.track.push([cam.x, cam.y, cam.z, dt]);
	return cam;
};
explore(city, canvas, host, stay);
