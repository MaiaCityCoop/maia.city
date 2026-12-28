// Hair on the measured head: a closed volume that follows the scalp (hair-volume.ts), what hangs from
// it (hair-sheet.ts) or is tied at the back (hair-tied.ts), and near by cards with painted locks laid
// over them in several depths. A cut is made once
// and fits every head, because under the hair all of them are the same skull (hair-scalp.ts).
import { type Fine, PAINT } from '../models/paint';
import { Shape, type V3 } from '../models/shape';
import { chance } from '../random';
import type { PeopleFile } from './file';
import { type Cut, CUTS } from './hair-cuts';
import { type Grade, gradeFor } from './hair-ground';
import { groundShare, mix, path, ring, soft, type Step, strip } from './hair-grow';
import { layer } from './hair-over';
import { rootsOf } from './hair-roots';
import { type Skull, skullOf } from './hair-scalp';
import { fringe, sheet } from './hair-sheet';
import { knot, tail } from './hair-tied';
import { under } from './hair-volume';

const lengthOf = (steps: readonly Step[]) =>
	steps.reduce((sum, { p }, i) => {
		const q = steps[Math.max(i - 1, 0)]!.p;
		return sum + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
	}, 0);

/** The cards on the ground: they get what triangles are left, and fewer of them are broader. */
function cards(s: Shape, cut: Cut, skull: Skull, grade: Grade): void {
	const all = rootsOf(cut, skull, grade.fills);
	const share = groundShare(cut, grade.fills);
	const left = Math.max(Math.floor((grade.most - s.corners.length / 3) / (grade.steps * 2)), 0);
	const kept = Math.min(left / all.length, 1);
	const wider = Math.min(kept ** -0.5, cut.to ? 1.9 : 2.4);
	// Few broad cards on the closed ground would be spots, so from afar they are as light as it is.
	const far = Math.min(grade.fills * 1.5, 1);
	const laid = cut.to ? layer(s) : undefined;
	for (const [k, root] of all.entries()) {
		if (Math.floor((k + 1) * kept) === Math.floor(k * kept)) continue;
		const light = mix(
			mix(cut.to ? 0.78 : 0.88, 1, soft(0.4, 0.95, root.depth)),
			cut.to || cut.tie ? 0.8 : 0.95,
			far
		);
		if (cut.rings && !root.free) {
			const own = { ...root, wide: root.wide * Math.min(wider, 1.7) };
			strip(s, ring(cut, skull, own, share), own, 0, () => light);
			continue;
		}
		const free = path(cut, skull, root, grade.steps, share);
		// A card as broad as it is long would be a scale.
		const wide = Math.min(root.wide * wider, 0.006 + lengthOf(free) * 0.62);
		const steps = laid && !root.free ? laid(free, root.depth, wide) : free;
		const twist = (chance(root.id, 17) - 0.5) * (cut.to ? 0.5 : 0.6) * (1 - grade.fills);
		// The broad cards of long hair lie flat on the crown, or their edges would be steps in its
		// outline, and flatter again where they hang, or each would catch a light of its own.
		const turned = cut.to
			? ([, y]: V3) => twist * soft(1.76, 1.68, y) * mix(0.4, 1, soft(1.55, 1.66, y))
			: twist;
		strip(s, steps, { ...root, wide, falls: !!cut.to }, turned, () => light);
	}
}

export function measuredHairOf(file: PeopleFile, name: string, fine: Fine): Shape {
	const cut = CUTS[name] ?? CUTS.crop!;
	const skull = skullOf(file);
	const grade = gradeFor(cut, fine);
	const s = new Shape().with(PAINT.hair);
	if (cut.to) sheet(s, cut, skull, grade, fine);
	// Near by the fringe of short hair is all cards.
	if (cut.fringe && (cut.to || !grade.cards)) fringe(s, cut, skull, grade, fine);
	under(s, cut, skull, grade);
	if (cut.tie?.tail) tail(s, cut, skull, fine);
	if (cut.tie?.knot) knot(s, cut, fine);
	if (grade.cards) cards(s, cut, skull, grade);
	return s;
}
