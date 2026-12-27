// What makes a kind of bird: its measures, as data. A kind is a plain object, so another bird, or a
// better goose, is one more entry in KINDS and nothing else. Metres, for a grown bird; `ahead` is
// towards the bill, `y` over the middle of the trunk, and the lists run from tail to bill.
import type { Coat } from './coats';
import { setTurn } from './matrix';
import { ALONG, NECK } from './skeleton';

/** One cut through a body: ahead, height of its middle, half its width, how far up and down. */
export type Cut = readonly [ahead: number, y: number, half: number, up: number, down: number];
type Point = readonly [number, number, number];

export type Shape = {
	trunk: readonly Cut[];
	/**
	 * The neck's root is the trunk's last cut. `radii` run from there to the skull; `slack` is how
	 * much longer the neck is than the way to the head before one sees it bend.
	 */
	neck: { long: number; lean: number; radii: readonly number[]; slack: number };
	/**
	 * The folded wing stands off the body: from and to along the body picture, its lower edge there
	 * (0 back, 1 belly), and how many metres it stands off.
	 */
	fold: { from: number; to: number; edge: readonly [number, number]; high: number };
	head: readonly Cut[];
	bill: { upper: readonly Cut[]; lower: readonly Cut[]; knob?: number };
	eye: { at: Point; size: number };
	tail: { at: readonly [ahead: number, y: number]; long: number; wide: number; count: number };
	wing: {
		shoulder: Point;
		elbow: Point;
		wrist: Point;
		/** Leading and trailing edge along the spread wing: metres out from the shoulder, ahead. */
		plan: readonly (readonly [out: number, lead: number, trail: number])[];
		quills: { count: number; long: number; wide: number };
	};
	/** Long feathers of the folded wing that stand off the body: number, length and width. */
	drape: { tertials: number; long: number; wide: number; tips: number; tipLong: number };
	leg: {
		hip: Point;
		/** Hip to ankle and ankle to toes, as straight lines. */
		thigh: number;
		shank: number;
		thick: number;
		toe: number;
		foot: 'web' | 'lobes' | 'perch';
		/** How far down the thigh the feathers reach, 0 to 1, and how thick they are there. */
		trousers: number;
	};
};

export type Kind = {
	name: string;
	shape: Shape;
	coat: Coat;
	/** How it stands and swims; see poses.ts. */
	gait: Gait;
};

export type Gait = {
	/** Height of the trunk's middle: standing, sitting, and over the water. */
	stand: number;
	sit: number;
	float: number;
	pitch: number;
	/** Metres of one stride (both feet) and the usual walk and swim, metres a second. */
	stride: number;
	walk: number;
	swim: number;
	/** Half the distance between the feet. */
	apart: number;
	/** Wing beats a second and metres a second in the air. */
	beat: number;
	fly: number;
	/** Where the head rests when at ease and when alert: ahead and up, in lengths of the neck. */
	ease: readonly [ahead: number, up: number];
	alert: readonly [ahead: number, up: number];
	swimming: readonly [ahead: number, up: number];
	/** Jerks its head at every step, as coots and pigeons do; metres. */
	bob: number;
	waddle: number;
	/** Goes in hops with both feet together, this many metres high. */
	hop?: number;
};

/** What the skeleton needs of a shape, worked out once. */
export type Frameset = {
	neck: { root: readonly [ahead: number, y: number]; long: number; lean: number; slack: number };
	/** For every frame of the neck: from the model at rest into that frame. */
	neckBack: Float64Array[];
	jaw: readonly [ahead: number, y: number];
	tailAt: Point;
	wing: { shoulder: Point; elbow: Point; wrist: Point };
	leg: Shape['leg'] & { hipAt: Point; ankleAt: Point; toeAt: Point };
};

/** Where a leg's joints are in the model, which has its legs hanging straight down. */
export const legAtRest = ({ hip, thigh, shank }: Shape['leg']) => ({
	hipAt: hip,
	ankleAt: [hip[0], hip[1] - thigh, hip[2]] as const,
	toeAt: [hip[0], hip[1] - thigh - shank, hip[2]] as const
});

export function framesOf(shape: Shape): Frameset {
	const last = shape.trunk[shape.trunk.length - 1]!;
	const { long, lean, slack } = shape.neck;
	const neckBack = ALONG.slice(0, NECK).map((t) => {
		// The inverse of a turn is its transpose; the frame at rest leans by `lean`.
		const m = new Float64Array(12);
		const y = last[1] + Math.sin(lean) * long * t;
		const z = -last[0] - Math.cos(lean) * long * t;
		setTurn(m, 0, 0, 0, 0, 0, -lean, 0);
		m[3] = 0;
		m[7] = -(m[5]! * y + m[6]! * z);
		m[11] = -(m[9]! * y + m[10]! * z);
		return m;
	});
	return {
		neck: { root: [last[0], last[1]], long, lean, slack },
		neckBack,
		jaw: [shape.bill.lower[0]![0] - 0.004, shape.bill.lower[0]![1]],
		tailAt: [0, shape.tail.at[1], -shape.tail.at[0]],
		wing: shape.wing,
		leg: { ...shape.leg, ...legAtRest(shape.leg) }
	};
}
