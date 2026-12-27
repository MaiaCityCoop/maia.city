// Holds 60 frames a second by giving up a little sharpness first, then the reflections, then a grade
// of light and shadow. It steps down while frames come late and tries a step up again after a calm
// while, waiting longer after each miss. A visitor may also ask for one grade; that one it keeps.
import type { Quality } from './part';
import { LEVELS } from './render/quality';

const LATE = 1000 / 57;
/** A verdict takes this many frames or this long, so a very slow card is heard soon too. */
const WINDOW = 40;
const LONGEST = 1500;
/** Of so many frames one may stumble: a new street, a train's light. That is not a slow card. */
const STUMBLE = 20;
const GRADES: Quality[] = ['high', 'medium', 'low'];
/** How far each grade gives up sharpness before the next step is tried. */
const FLOOR = [0.8, 0.7, 0.55];

/** What a visitor may ask for: whatever their machine holds, or one of three pictures. */
export type Asked = 'auto' | 'high' | 'balanced' | 'lite';
/** `sharp`: pixels to one of the page's, at most; `start`: with how many of them it begins. */
type Way = { from: Quality; best: Quality; worst: Quality; sharp: number; start?: number };
const WAYS: Record<Asked | 'phone', Way> = {
	auto: { from: 'high', best: 'high', worst: 'low', sharp: 1.5 },
	// Cheap at first, so it is smooth from the first frame. The next grade has twice the surfaces and
	// four times the shadows on the card: a phone fast enough for it still has no room for it.
	phone: { from: 'low', best: 'low', worst: 'low', sharp: 1.5, start: 1 },
	high: { from: 'high', best: 'high', worst: 'high', sharp: 1.5 },
	balanced: { from: 'medium', best: 'medium', worst: 'medium', sharp: 1.25 },
	lite: { from: 'low', best: 'low', worst: 'low', sharp: 0.75 }
};
/** Pixels a machine with little memory is asked for at most, however large its screen is: a frame
 * takes some forty bytes of its card for each of them. */
const PIXELS = 1.3e6;
const wayOf = (asked: Asked, phone: boolean) => WAYS[asked === 'auto' && phone ? 'phone' : asked];

const RAYS = Object.fromEntries(GRADES.map((q) => [q, LEVELS[q].mirror])) as Record<
	Quality,
	number
>;
/** Without reflections wet streets and water mirror only the sky. */
export function reflect(on: boolean): void {
	for (const q of GRADES) LEVELS[q].mirror = on ? RAYS[q] : 0;
}

export class Governor {
	ratio: number;
	/** Whether rays are spent on reflections; whoever draws hands it on to `reflect`. */
	mirrors: boolean;
	/** Measured, or null until there is a measurement. */
	fps: number | null = null;
	private frames: number[] = [];
	private calm = 0;
	/** Calm verdicts to wait for before a step up; about five seconds at first. */
	private patience = 8;
	/** The last step went up: if frames come late now, it was one too many. */
	private tried = false;
	private grade: number;
	private best: number;
	private worst: number;

	constructor(
		private most: number,
		{ from = 'high', best = 'high', worst = 'low', start = most }: Partial<Omit<Way, 'sharp'>> = {}
	) {
		this.ratio = Math.min(most, start);
		this.grade = GRADES.indexOf(from);
		this.best = GRADES.indexOf(best);
		this.worst = GRADES.indexOf(worst);
		this.mirrors = from !== 'low';
	}

	/** For what a visitor asked for, on a screen with so many pixels to one of the page; `points` is
	 * how many of the page's there are. */
	static as(asked: Asked, pixels: number, phone: boolean, points = 0): Governor {
		const way = wayOf(asked, phone);
		const room = phone && points ? Math.sqrt(PIXELS / points) : Number.POSITIVE_INFINITY;
		return new Governor(Math.min(pixels, way.sharp, room), way);
	}

	/** For the screen it runs on. */
	static here(asked: Asked = 'auto'): Governor {
		const phone = matchMedia('(pointer: coarse)').matches;
		return Governor.as(asked, devicePixelRatio, phone, innerWidth * innerHeight);
	}

	/** Begins anew with another of them: the visitor chose while looking. */
	become(other: Governor): void {
		Object.assign(this, other);
	}

	get quality(): Quality {
		return GRADES[this.grade]!;
	}

	/** Forgets what it was measuring: the tab was hidden, so the last gap says nothing. */
	pause(): void {
		this.frames = [];
	}

	/** Takes one frame's time in milliseconds; true when something about the picture should change. */
	frame(ms: number): boolean {
		this.frames.push(ms);
		const count = this.frames.length;
		const sum = this.frames.reduce((a, b) => a + b, 0);
		if (count < WINDOW && sum < LONGEST) return false;
		this.fps = (1000 * count) / sum;
		const steady = this.frames.sort((a, b) => a - b).slice(0, count - Math.floor(count / STUMBLE));
		this.frames = [];
		const mean = steady.reduce((a, b) => a + b, 0) / steady.length;
		return mean > LATE ? this.lower(mean) : this.raise();
	}

	private lower(mean: number): boolean {
		const least = Math.min(FLOOR[this.grade]!, this.most);
		const last = this.grade === this.worst;
		if (last && this.ratio <= least) return false;
		if (this.tried && this.calm < 3) this.patience = Math.min(this.patience * 2, 60);
		this.tried = false;
		this.calm = 0;
		if (this.ratio > least)
			this.ratio = Math.max(least, this.ratio * Math.max(0.75, Math.sqrt(LATE / mean)));
		else if (this.mirrors) this.mirrors = false;
		else this.grade++;
		return true;
	}

	/** The same way back: sharpness, then the grade, and the reflections once all else holds. */
	private raise(): boolean {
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
