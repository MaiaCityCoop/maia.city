// Holds 60 frames a second by giving up a little sharpness first, then the reflections, then a grade
// of light and shadow. It steps down while frames come late and tries a step up again after a calm
// while, waiting longer after each miss. Sharpness that bought no time is given back: then it was not
// the pixels that were late. A visitor may also ask for one grade; that one it keeps.
import type { Quality } from './part';
import { LEVELS } from './render/quality';

const LATE = 1000 / 57;
/** On a small screen in the hand a coarse picture is seen before a missed frame is. */
const HELD = 1000 / 42;
/** A verdict takes this many frames or this long, so a very slow card is heard soon too. */
const WINDOW = 40;
const LONGEST = 1500;
/** Of so many frames one may stumble: a new street, a train's light. That is not a slow card. */
const STUMBLE = 20;
/** The first frames after a change make room for the new picture on the card. */
const SETTLES = 5;
/** So much of the time must go with the pixels, or they are not what is late. */
const WORTH = 0.35;
/** Verdicts until it is asked again whether sharpness helps: about a minute, then longer. */
const [ASKS, RARELY] = [80, 640];
const GRADES: Quality[] = ['high', 'medium', 'low'];
/** How far each grade gives up sharpness before the next step is tried. */
const FLOOR = [0.8, 0.7, 0.55];

/** What a visitor may ask for: whatever their machine holds, or one of three pictures. */
export type Asked = 'auto' | 'high' | 'balanced' | 'lite';
/** `sharp`: pixels to one of the page's, at most; `start`: with how many of them it begins; `least`:
 * how few it may come to; `late`: milliseconds of a frame from which on something is given up;
 * `shown`: pixels on the screen to one of the page's, where frames are gathered (render/gather). */
type Way = {
	from: Quality;
	best: Quality;
	worst: Quality;
	sharp: number;
	start?: number;
	least?: number;
	late?: number;
	shown?: number;
};
const WAYS: Record<Asked | 'phone', Way> = {
	auto: { from: 'high', best: 'high', worst: 'low', sharp: 1.5 },
	// Cheap at first, so it is smooth from the first frame. The next grade has twice the surfaces and
	// four times the shadows on the card: a phone fast enough for it still has no room for it.
	// What it draws is laid to what it has drawn before, so the picture on its screen has more than
	// three times as many pixels: all that a tablet has, and three quarters each way of a phone's,
	// which are too small to be told apart. All of them on a phone would be 26 MB more.
	phone: {
		from: 'low',
		best: 'low',
		worst: 'low',
		sharp: 1.25,
		start: 1,
		least: 0.7,
		late: HELD,
		shown: 2.25
	},
	high: { from: 'high', best: 'high', worst: 'high', sharp: 1.5 },
	balanced: { from: 'medium', best: 'medium', worst: 'medium', sharp: 1.25 },
	lite: { from: 'low', best: 'low', worst: 'low', sharp: 0.75 }
};
/** Pixels a machine with little memory draws at most, however large its screen is, and those it shows:
 * a frame takes 27 bytes of its card for each of the first, and for each of the others 8, and 12 more
 * for the canvas (gates/gather-bytes.test.ts). Together that is a little less than what 1.3 million
 * took that were drawn with two samples and shown as they were. */
const PIXELS = 0.9e6;
const SHOWN = 3.9e6;
/** In the hand `lite` is a smaller city (ui/stay/ladder.ts), not a coarser picture of it. */
const wayOf = (asked: Asked, phone: boolean) =>
	WAYS[phone && (asked === 'auto' || asked === 'lite') ? 'phone' : asked];

const RAYS = Object.fromEntries(GRADES.map((q) => [q, LEVELS[q].mirror])) as Record<
	Quality,
	number
>;
/** Whether a screen is held in the hand. Known before the city is built: there its surfaces are
 * written for a picture made of many frames, which `phone` below asks for (render/gather). */
export const inHand = (): boolean => matchMedia('(pointer: coarse)').matches;
/** Without reflections wet streets and water mirror only the sky. */
export function reflect(on: boolean): void {
	for (const q of GRADES) LEVELS[q].mirror = on ? RAYS[q] : 0;
}

export class Governor {
	ratio: number;
	/** Pixels on the screen to one of the page's, gathered from many frames; 0 shows what is drawn. */
	screen = 0;
	/** Whether rays are spent on reflections; whoever draws hands it on to `reflect`. */
	mirrors: boolean;
	/** Measured, or null until there is a measurement. */
	fps: number | null = null;
	private frames: number[] = [];
	private calm = 0;
	/** Calm verdicts to wait for before a step up; about three seconds at first. */
	private patience = 4;
	/** The last step went up: if frames come late now, it was one too many. */
	private tried = false;
	private grade: number;
	private best: number;
	private worst: number;
	private least: number;
	private late: number;
	/** Frames still to pass over. */
	private settles = 0;
	/** How sharp it was and how long a frame took before sharpness was given up. */
	private before: { ratio: number; mean: number } | null = null;
	/** Verdicts for which sharpness is left alone, as giving it up saved nothing; and the next time. */
	private spared = 0;
	private spares = ASKS;

	constructor(
		private most: number,
		{
			from = 'high',
			best = 'high',
			worst = 'low',
			start = most,
			least = 0,
			late = LATE
		}: Partial<Omit<Way, 'sharp'>> = {}
	) {
		this.least = least;
		this.late = late;
		this.ratio = Math.min(most, start);
		this.grade = GRADES.indexOf(from);
		this.best = GRADES.indexOf(best);
		this.worst = GRADES.indexOf(worst);
		this.mirrors = from !== 'low';
	}

	/** For what a visitor asked for, on a screen with so many pixels to one of the page; `points` is
	 * how many of the page's there are. `sharp` is the most a weak phone may have, whatever suits its
	 * screen (engine/stream/budget.ts, STEPS). */
	static as(asked: Asked, pixels: number, phone: boolean, points = 0, sharp?: number): Governor {
		const way = wayOf(asked, phone);
		const finest = Math.min(pixels, sharp ?? way.sharp, way.sharp);
		const room = (most: number) =>
			phone && points ? Math.sqrt(most / points) : Number.POSITIVE_INFINITY;
		if (!way.shown) return new Governor(Math.min(finest, room(1.3e6)), way);
		const governor = new Governor(Math.min(finest, room(PIXELS)), way);
		// Whoever may only draw less for want of room shows less as well.
		const share = Math.min((sharp ?? way.sharp) / way.sharp, 1);
		governor.screen = Math.min(pixels, way.shown * share, room(SHOWN));
		return governor;
	}

	/** For the screen it runs on. */
	static here(asked: Asked = 'auto', sharp?: number): Governor {
		return Governor.as(asked, devicePixelRatio, inHand(), innerWidth * innerHeight, sharp);
	}

	/** Begins anew with another of them: the visitor chose while looking. */
	become(other: Governor): void {
		Object.assign(this, other);
	}

	get quality(): Quality {
		return GRADES[this.grade]!;
	}

	/** For the menu: what is drawn on a page of this size, and what one sees of it. */
	size(width: number, height: number): string {
		const { ratio, screen } = this;
		const drawn = `${Math.round(width * ratio)} × ${Math.round(height * ratio)}`;
		if (!screen) return `${drawn} pixels`;
		return `${drawn} drawn, ${Math.floor(width * screen)} × ${Math.floor(height * screen)} shown`;
	}

	/** Forgets what it was measuring: the tab was hidden, so the last gap says nothing. */
	pause(): void {
		this.frames = [];
	}

	/** Takes one frame's time in milliseconds; true when something about the picture should change.
	 * While the city `grows` a late frame says how much was built in it, so none is measured. */
	frame(ms: number, grows = false): boolean {
		if (grows) this.pause();
		if (grows || this.settles-- > 0) return false;
		this.frames.push(ms);
		const count = this.frames.length;
		const sum = this.frames.reduce((a, b) => a + b, 0);
		if (count < WINDOW && sum < LONGEST) return false;
		this.fps = (1000 * count) / sum;
		const steady = this.frames.sort((a, b) => a - b).slice(0, count - Math.floor(count / STUMBLE));
		this.frames = [];
		const mean = steady.reduce((a, b) => a + b, 0) / steady.length;
		if (this.spared > 0) this.spared--;
		const changed = mean > this.late ? this.lower(mean) : mean <= LATE && this.raise();
		if (changed) this.settles = SETTLES;
		return changed;
	}

	private lower(mean: number): boolean {
		const least = Math.min(Math.max(FLOOR[this.grade]!, this.least), this.most);
		if (this.tried && this.calm < 3) this.patience = Math.min(this.patience * 2, 60);
		this.tried = false;
		this.calm = 0;
		if (this.ratio > least && !this.spared) {
			this.before ??= { ratio: this.ratio, mean };
			this.ratio = Math.max(least, this.ratio * Math.max(0.75, Math.sqrt(LATE / mean)));
			return true;
		}
		const back = this.inVain(mean);
		if (this.mirrors) this.mirrors = false;
		else if (this.grade < this.worst) this.grade++;
		else return back;
		return true;
	}

	/** Gives sharpness back if it bought too little time for so many pixels; true if it did. */
	private inVain(mean: number): boolean {
		const { before } = this;
		this.before = null;
		if (!before) return false;
		const saved = 1 - mean / before.mean;
		if (saved >= WORTH * (1 - (this.ratio / before.ratio) ** 2)) return false;
		this.ratio = before.ratio;
		this.spared = this.spares;
		this.spares = Math.min(this.spares * 2, RARELY);
		return true;
	}

	/** The same way back: sharpness, then the grade, and the reflections once all else holds. */
	private raise(): boolean {
		this.before = null;
		const sharp = this.ratio >= this.most;
		const { grade, best, mirrors } = this;
		// The lowest grade has no reflections to give back.
		const done = sharp && grade <= best && (mirrors || this.quality === 'low');
		if (done || ++this.calm <= this.patience) return false;
		this.calm = 0;
		this.tried = true;
		if (!sharp) this.ratio = Math.min(this.most, this.ratio * 1.12);
		else if (grade > best) this.grade--;
		else this.mirrors = true;
		return true;
	}
}
