// Hair for people who stand in a crowd. The city's hair has a last skin that is cut into single
// strands; seen against the sky from two rows behind, those few strands float over the head like
// splinters. Here the last skin goes, and hair keeps its full height without it.
import { Folded } from '../../people/folded';
import type { Packed } from '../../people/library';
import { COMB_MARK, MARKS, PAINT } from '../../people/models/paint';
import { MODELS } from '../../people/pieces';

/** Numbers of a corner in the library, and of a triangle. */
const CORNER = 8;
const FACE = CORNER * 3;
/** Levels of the skins of hair: the closed one, and the one at the tips of the strands. */
const TIPS = 3;

const codeOf = (paint: number): number => Math.round((paint % 1) * MARKS);
const levelOf = (paint: number): number => Math.floor(codeOf(paint) / COMB_MARK.shell) % 4;
const isHair = (paint: number): boolean => Math.floor(paint) === PAINT.hair;

/** The skins that stay. With only two of them the outer one is closed and takes the inner's place. */
export function calm(model: Packed): Packed {
	const { triangles, data } = model;
	const levels = new Set<number>();
	for (let t = 0; t < triangles; t++)
		if (isHair(data[t * FACE + 4]!)) levels.add(levelOf(data[t * FACE + 4]!));
	if (!levels.has(TIPS)) return model;
	const [gone, closes] = levels.size > 2 ? [TIPS, false] : [0, true];
	const out: number[] = [];
	for (let t = 0; t < triangles; t++) {
		const paint = data[t * FACE + 4]!;
		if (isHair(paint) && levelOf(paint) === gone) continue;
		const from = out.length;
		for (let i = 0; i < FACE; i++) out.push(data[t * FACE + i]!);
		if (closes && isHair(paint))
			for (let c = 0; c < 3; c++) out[from + c * CORNER + 4]! -= (TIPS * COMB_MARK.shell) / MARKS;
	}
	return whole(out);
}

/** Fills the last chunk with corners that lie on one another. */
function whole(out: number[]): Packed {
	const triangles = out.length / FACE;
	const room = Math.ceil(triangles / 32) * 32 * FACE;
	const data = new Float32Array(room);
	data.set(out);
	const last = out.slice(-CORNER);
	for (let i = out.length; i < room; i += CORNER) data.set(last, i);
	return new Folded(triangles, data);
}

const kept = new Map<string, [near: Packed, fine: Packed]>();
/** Name and the two better models of everything that grows on or covers a head. */
export function* calmHair(): Generator<[name: string, near: Packed, fine: Packed]> {
	for (const { name, make } of MODELS) {
		if (!name.startsWith('hair-')) continue;
		const two = kept.get(name) ?? [calm(make('closest')), calm(make(true))];
		kept.set(name, two);
		// Shorn and bald heads of the measured body have theirs painted on the skin.
		if (two[0].triangles) yield [name, ...two];
	}
}
