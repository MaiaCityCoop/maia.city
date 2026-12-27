// The three nets of a skin: how many triangles each has and which points of it count.
import type { SkinName } from '../../engine/people/measured/contract';
import { type Fields, rim } from './cut';
import { ballOf, type Source } from './source';
import { thinned } from './thin';

/** Triangles of half a head, of an arm with its hand, of a leg with its foot, at every grade. */
export const COUNTS: Record<SkinName, readonly number[]> = {
	head: [1310, 330, 86],
	arm: [740, 160, 30],
	leg: [900, 200, 36]
};
/** The middle of the mouth and the tip of the nose of the mean head. */
const MOUTH = [0.008, 1.586, -0.098] as const;
const NOSE = [0.006, 1.616, -0.108] as const;
/** Between the eyes, where the nose begins. */
const ROOT = [0.006, 1.655, -0.1] as const;

type Whole = { mean: Float64Array; fields: Fields; triangles: number[][] };
/** The three nets of a skin, each thinned from the one before by what counts from where it is seen. */
export function netsOf(
	name: SkinName,
	s: Source,
	whole: Whole,
	shapes: Float64Array[]
): number[][][] {
	const { mean, fields } = whole;
	const [closest, fine, coarse] = COUNTS[name];
	const eye = ballOf(s, mean).at;
	const edge = rim(whole.triangles);
	const head = name === 'head';
	const near = (i: number, at: readonly number[], far: number) =>
		Math.hypot(...at.map((c, k) => mean[i * 3 + k]! - c)) < far;
	const loop = (i: number) =>
		!head ? 0 : fields.lash(i) ? 2 : s.mirror[i] === i ? 1 : edge.has(i) ? 3 : 0;
	/** Of an arm: 0 for the fingers, 1 for the hand, 2 for what is above the wrist. */
	const zone = (i: number) => +(mean[i * 3 + 1]! > 0.79) + +(mean[i * 3 + 1]! > 0.87);
	const thin = (triangles: number[][], count: number, matters: (i: number) => number, of = loop) =>
		thinned({ shapes, triangles, loop: of, matters }, [count])[0]!;
	const nets = [
		thin(whole.triangles, closest!, (i) => {
			// Finger tips stay round; the palm needs fewer, the forearm hardly any.
			if (name === 'arm') return fields.tip(i) > 0 ? 24 : [7, 4, 0.35][zone(i)]!;
			if (!head) return 1;
			const more = (near(i, eye, 0.024) ? 9 : 1) * (1 + 5 * fields.lip(i));
			return more * (fields.scalp(i) > 0.62 ? 0.12 : 1);
		})
	];
	// Three metres away a face is still a hundred points high: eyes, nose and mouth keep their form.
	nets.push(
		thin(nets[0]!, fine!, (i) => {
			if (name === 'arm') return fields.tip(i) > 0 ? 5 : [3, 2, 0.7][zone(i)]!;
			if (!head) return 1;
			if (fields.scalp(i) > 0.62) return 0.08;
			if (mean[i * 3 + 1]! < 1.53) return 0.2;
			if (near(i, MOUTH, 0.032)) return 8 + 24 * fields.lip(i);
			return near(i, eye, 0.024) ? 9 : near(i, NOSE, 0.026) || near(i, ROOT, 0.02) ? 7 : 1;
		})
	);
	// From ten metres on eyes and lips are only paint, and what counts is the outline of a head.
	const seam = (i: number) => (head && s.mirror[i] === i ? 1 : 0);
	const outline = (i: number) => (head && fields.scalp(i) > 0.7 ? 0.3 : 1);
	nets.push(thin(nets[1]!, coarse!, outline, seam));
	return nets;
}
