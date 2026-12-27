// What fingers on the picture mean. In the street one looks around and a tap reaches for what is in
// front; from above one finger moves the city, two of them pinch it, turn it or tip it, and two
// quick taps name a place to go to. Nothing here knows a browser: a page tells it every finger.
import { clamp } from '../../engine/move/wish';

/** Pixels a finger trembles without meaning it, and what a pair needs before it means something;
 * twice as much while only one of the two has moved. */
const TREMBLE = 9;
const APART = 10;
/** Radians two fingers turn by accident while they pinch. */
const TWIST = 0.14;
/** Milliseconds of a tap, and between the two of a double one; pixels between those. */
const TAP = 280;
const TWICE = 340;
const SAME = 44;
/** Radians for a pixel of a thumb that looks around, and of two that tip the view. */
const LOOK = 0.0044;
const TIP = 0.0042;
/** Milliseconds of a movement that count for its speed, seconds in which a slide dies away, and
 * its fastest, in pixels a second. */
const LATELY = 90;
const SLIDES = 0.3;
const FASTEST = 2400;
/** Seconds for which a pinch goes on by itself, and the most it adds as a factor's logarithm. */
const GOES_ON = 0.13;
const MOST = 0.5;
/** Seconds after which nothing holds the city any more; by then zoom and slide have come to rest. */
const LETS_GO = 1.4;
/** After a pinch the zoom goes on by itself, all the way down to the place it was about. */
const PINCHED = 2.8;

type Finger = { x: number; y: number; x0: number; y0: number; t0: number; still: boolean };
type Point = { x: number; y: number };
/** What a pair of fingers does; it is one of them until both are gone. */
type Pair = { means: '' | 'pinch' | 'tip'; wide: number; angle: number; y: number; turns: boolean };

export class Hands {
	/** Whether one hovers over the city; whoever moves the eye says so before every frame. */
	above = false;
	/** What has gathered since it was read last: radians, and by what factor two fingers parted. */
	turn = 0;
	tilt = 0;
	apart = 1;
	/** The point that holds the city, in pixels, and whether it has just taken hold anew. */
	grip: Point | null = null;
	fresh = false;
	/** How many fingers made it, and for how many seconds none has been there. */
	private by = 0;
	private alone = 0;
	/** One tap in the street, and the place of a double one from above. */
	tapped = false;
	touched: Point | null = null;
	place: Point | null = null;
	/** The fingers have let go of a pinch in this frame, and whether it went on in at the end. */
	parted = false;
	inwards = false;
	private readonly fingers = new Map<number, Finger>();
	private readonly pair: Pair = { means: '', wide: 0, angle: 0, y: 0, turns: false };
	/** Which of two fingers has moved while the other one has not told yet, and when. */
	private half: { id: number; t: number } | null = null;
	private readonly from = { x: 0, y: 0, wide: 0 };
	/** The last moments of the grip: time, place, and the logarithm of the spread. */
	private trail: [t: number, x: number, y: number, spread: number][] = [];
	private readonly speed = { x: 0, y: 0 };
	private last: (Point & { t: number }) | null = null;
	/** Whether more than one finger has been down since the picture was free. */
	private many = false;

	get down(): number {
		return this.fingers.size;
	}

	press(id: number, x: number, y: number, t: number): void {
		this.fingers.set(id, { x, y, x0: x, y0: y, t0: t, still: true });
		// Whoever touches a sliding city stops it.
		this.let();
		if (this.fingers.size === 2) this.begin();
		if (this.fingers.size > 1) this.many = true;
		this.alone = 0;
	}

	move(id: number, x: number, y: number, t: number): void {
		const f = this.fingers.get(id);
		if (!f) return;
		const [dx, dy] = [x - f.x, y - f.y];
		f.x = x;
		f.y = y;
		if (Math.hypot(x - f.x0, y - f.y0) > TREMBLE) f.still = false;
		if (this.fingers.size === 2) {
			// A browser tells of one finger after the other; a pair has moved when both have.
			if (this.half && this.half.id !== id) this.two(t);
			else this.half = { id, t };
		} else if (this.fingers.size === 1) this.one(f, dx, dy, t);
	}

	release(id: number, t: number): void {
		const f = this.fingers.get(id);
		if (!f) return;
		const { size } = this.fingers;
		this.whole();
		this.fingers.delete(id);
		if (size === 3) this.again();
		else if (size === 2) this.unpair(t);
		else if (size === 1) {
			if (!this.many && f.still && t - f.t0 < TAP) this.tap(f, t);
			else if (this.by === 1) this.throw(t);
			this.many = false;
		}
	}

	/** A call, another tab, a turned phone: every finger is gone and nothing slides on. */
	cancel(): void {
		this.fingers.clear();
		this.half = null;
		this.many = false;
		this.let();
	}

	/** Lets the city slide on by itself after a flick. */
	step(dt: number): void {
		this.whole();
		const { grip, speed } = this;
		if (!grip || this.fingers.size) return;
		grip.x += speed.x * dt;
		grip.y += speed.y * dt;
		const dies = Math.exp(-dt / SLIDES);
		speed.x *= dies;
		speed.y *= dies;
		this.alone += dt;
		if (this.alone > (this.by === 1 ? LETS_GO : PINCHED)) this.let();
	}

	/** Forgets what has been read. */
	read(): void {
		this.turn = this.tilt = 0;
		this.apart = 1;
		this.fresh = this.tapped = this.parted = false;
		this.place = this.touched = null;
	}

	/** The other finger rests, or has told nothing until the next picture: then one is the pair. */
	private whole(): void {
		if (this.half && this.fingers.size === 2) this.two(this.half.t);
		this.half = null;
	}

	private one(f: Finger, dx: number, dy: number, t: number): void {
		if (!this.above) {
			this.grip = null;
			// The eye follows the thumb. From above it is the city that does, as on any map.
			this.turn += dx * LOOK;
			this.tilt -= dy * LOOK * 0.86;
			return;
		}
		if (f.still) return;
		// What is left of a pinch takes hold anew, or the city would leap to the finger.
		if (this.by !== 1) this.let();
		this.hold(f.x, f.y, 0, t, 1);
	}

	/** Of three fingers one has left; the two that stay begin again. */
	private again(): void {
		this.let();
		this.begin();
	}

	private begin(): void {
		// Wherever they have been before, as a pair they start here.
		for (const f of this.fingers.values()) Object.assign(f, { x0: f.x, y0: f.y });
		const { x, y, wide, angle } = this.both();
		this.half = null;
		Object.assign(this.pair, { means: '', wide, angle, y, turns: false });
		Object.assign(this.from, { x, y, wide });
	}

	/** The middle between two fingers, how far apart they are and how the line between them lies. */
	private both() {
		const [a, b] = [...this.fingers.values()] as [Finger, Finger];
		return {
			...{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
			wide: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 24),
			angle: Math.atan2(b.y - a.y, b.x - a.x)
		};
	}

	private two(t: number): void {
		const { pair } = this;
		this.half = null;
		const { x, y, wide, angle } = this.both();
		if (!pair.means) {
			pair.means = this.meaning(wide, angle);
			if (!pair.means) return;
			// The turn counts from here on, so nothing leaps by what it took to be sure. The spread
			// counts from the start: a zoom is soft anyway, and small pinches would lose the most.
			pair.angle = angle;
			pair.y = y;
		}
		if (pair.means === 'tip') {
			// Upwards the horizon comes. The eye stays where it is and nothing holds the city: a place
			// near the horizon would throw it about by kilometres, and never bring it back.
			this.tilt -= (y - pair.y) * TIP;
			pair.y = y;
			this.let();
			return;
		}
		this.apart *= wide / pair.wide;
		pair.wide = wide;
		const by = Math.atan2(Math.sin(angle - pair.angle), Math.cos(angle - pair.angle));
		if (!pair.turns && Math.abs(by) > TWIST) {
			pair.turns = true;
			pair.angle = angle;
		} else if (pair.turns) {
			// The city turns with the fingers, so the eye turns against them.
			if (this.above) this.turn -= by;
			pair.angle = angle;
		}
		this.hold(x, y, Math.log(wide), t, 2);
	}

	private meaning(wide: number, angle: number): Pair['means'] {
		const { pair, from } = this;
		const by = Math.atan2(Math.sin(angle - pair.angle), Math.cos(angle - pair.angle));
		const [a, b] = [...this.fingers.values()] as [Finger, Finger];
		const [up, over] = [a.y - a.y0, b.y - b.y0];
		// Both the same way up or down, side by side: that tips the view.
		const same = Math.sign(up) === Math.sign(over);
		const along = same ? Math.min(Math.abs(up), Math.abs(over)) : 0;
		// While only one of them has moved it proves little.
		const both = Math.min(Math.hypot(a.x - a.x0, up), Math.hypot(b.x - b.x0, over)) > 2;
		const more = Math.abs(wide - from.wide);
		if (more > (both ? APART : 2 * APART) && more > along * 0.8) return 'pinch';
		if (Math.abs(by) > TWIST && Math.abs(by) * wide > APART * 2) {
			pair.turns = true;
			return 'pinch';
		}
		if (along > APART * 1.2) return this.above ? 'tip' : '';
		const { x } = this.both();
		return this.above && Math.abs(x - from.x) > APART * 2 ? 'pinch' : '';
	}

	private hold(x: number, y: number, spread: number, t: number, by: number): void {
		this.by = by;
		if (!this.grip) {
			this.fresh = true;
			this.grip = { x, y };
			this.trail = [];
		} else Object.assign(this.grip, { x, y });
		this.trail.push([t, x, y, spread]);
		while (this.trail.length > 2 && t - this.trail[0]![0] > LATELY) this.trail.shift();
	}

	/** What the grip did lately, for each second; nothing if the finger rested before it left. */
	private lately(t: number): { x: number; y: number; spread: number } {
		const { trail } = this;
		const [a, b] = [trail[0], trail.at(-1)];
		if (!a || !b || b[0] - a[0] < 8 || t - b[0] > 60) return { x: 0, y: 0, spread: 0 };
		const k = 1000 / (b[0] - a[0]);
		return { x: (b[1] - a[1]) * k, y: (b[2] - a[2]) * k, spread: (b[3] - a[3]) * k };
	}

	/** One of two has left: the other one goes on from where it is. */
	private unpair(t: number): void {
		if (this.pair.means === 'pinch') {
			const { spread } = this.lately(t);
			this.apart *= Math.exp(clamp(spread * GOES_ON, -MOST, MOST));
			this.parted = true;
			this.inwards = spread > 0;
		}
		const [rest] = this.fingers.values();
		if (rest) Object.assign(rest, { x0: rest.x, y0: rest.y, still: true });
	}

	private throw(t: number): void {
		const { x, y } = this.lately(t);
		const k = Math.min(1, FASTEST / Math.max(Math.hypot(x, y), 1));
		this.speed.x = x * k;
		this.speed.y = y * k;
	}

	private let(): void {
		this.grip = null;
		this.trail = [];
		this.by = 0;
		this.speed.x = this.speed.y = 0;
	}

	private tap({ x, y, t0 }: Finger, t: number): void {
		if (!this.above) {
			this.tapped = true;
			this.touched = { x, y };
			this.last = null;
			return;
		}
		const { last } = this;
		if (last && t0 - last.t < TWICE && Math.hypot(x - last.x, y - last.y) < SAME) {
			this.place = { x, y };
			this.last = null;
		} else this.last = { x, y, t };
	}
}
