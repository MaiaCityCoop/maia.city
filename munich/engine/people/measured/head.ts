// The measured head with its ears and neck, down to the collar: skin, the wet edge and the lashes
// of the lids, the balls of the eyes, and the dark between the lips.
import { headHold } from '../models/grow/holds';
import { FACE_MARK, type Fine, MARKS, PAINT } from '../models/paint';
import { type Hold, Shape, unit, type V3 } from '../models/shape';
import { B } from '../motion/bones';
import { gradeOf, type Skin } from './contract';
import { eyesOf, type PeopleFile, skinOf } from './file';
import { settle } from './hair-scalp';
import { awake, balls, closing, lashes, wetRims } from './lids';
import { hollow, JAW_SHARE, sealed } from './mouth';
import { put } from './skin';
import type { Head } from './who';

const OWN: Hold = [B.head, 0, 0];

/** Under a collar the skin keeps clear of the cloth. */
function tucked([x, y, z]: V3): V3 {
	const t = Math.min(Math.max((1.475 - y) / 0.045, 0), 1) + Math.max((1.45 - y) / 0.03, 0);
	const far = Math.hypot(x, z - 0.012) || 1;
	const k = 1 - (0.008 * t) / far;
	return [x * k, y, 0.012 + (z - 0.012) * k];
}

/** Down to the ring in which a neck goes into a collar, lower in front than at the nape. */
const collar = ([x, y, z]: V3) =>
	Math.min(
		y - 1.39,
		y > 1.54
			? 1
			: 0.094 - 0.6 * Math.max(1.47 - y, 0) - Math.hypot(x, (z > 0.014 ? 1.15 : 0.6) * (z - 0.014))
	);

/** What the skin tells the shader of its place (heads.glsl.ts moves by it, look/face.glsl.ts paints). */
function toldOf({ points, fields }: Skin, shut: Float32Array) {
	return (i: number): readonly [number, number] => {
		// Lips, lids and brows are never near each other, so they share one number, and so do the hair
		// and the jaw, which are a hand apart.
		const low = points[i * 3 + 1]! < 1.63 && fields.scalp[i]! < 0.05;
		return [
			Math.max(fields.lip[i]!, fields.brow[i]!, shut[i]!),
			low ? fields.jaw[i]! * JAW_SHARE : fields.scalp[i]!
		];
	};
}

/**
 * Few corners stand round the eyes and lips of the coarser nets. One that lies in the dark behind a
 * lid or a lip, and looks inward, would smear its shade over half a cheek: there it looks ahead.
 */
function plainly({ points, normals, fields }: Skin, coarsest: boolean): void {
	const { shade, ear, lash, lip } = fields;
	for (const [i, seen] of shade.entries()) {
		if (coarsest && ear[i]! < 0.5) shade[i] = Math.max(seen, 0.82);
		const isRim = lip[i]! > 0.2 && seen < 0.76;
		if (isRim) shade[i] = Math.max(seen, 0.5);
		if (isRim || (coarsest && lash[i]! > 0.5))
			normals.set(unit([Math.sign(points[i * 3]!) * 0.35, 0.05, -1]), i * 3);
	}
}

export function headFrom(file: PeopleFile, head: Head, fine: Fine): Shape {
	const { kind } = head;
	const shares = { ...head.shares, blink: awake(file, head) };
	// Under the hair every head is the same skull, or no cut would fit it.
	const skin = settle(file, skinOf(file, 'head', kind, shares, gradeOf(fine)));
	sealed(skin);
	const { fields } = skin;
	if (fine !== 'closest') plainly(skin, !fine);
	const close = fine === 'closest';
	const code =
		FACE_MARK.measured +
		(kind.startsWith('man') || kind.startsWith('boy') ? FACE_MARK.man : 0) +
		(kind.endsWith('old') ? FACE_MARK.old : 0) +
		(/boy|girl/.test(kind) ? FACE_MARK.child : 0) +
		(fine ? FACE_MARK.eyes : 0);
	const s = new Shape().with(PAINT.skin, OWN).marked(code / MARKS);
	const eyes = eyesOf(file, kind);
	const shut = closing(file, skin, eyes);
	put(s, skin, {
		bent: tucked,
		wanted: collar,
		hold: headHold,
		mark: (i) =>
			code + (shut[i]! > 0 ? FACE_MARK.lid : 0) + (fields.ear[i]! > 0.98 ? FACE_MARK.ear : 0),
		told: toldOf(skin, shut)
	});
	hollow(s, skin, code, close);
	// From some ten metres on eyes are painted on closed lids.
	if (!fine) return s;
	balls(s, skin, eyes, close);
	wetRims(s, skin, eyes, code, shut);
	// Every net has the lids of the finest one, or lashes would grow beside them.
	const best = close ? skin : skinOf(file, 'head', kind, shares, 'closest');
	const long = /man|boy/.test(kind) && !kind.startsWith('woman') ? 0.0058 : 0.0078;
	const size = { code, long, steps: close ? 8 : 4 };
	lashes(s, best, eyes, size, close ? shut : closing(file, best, eyes));
	return s;
}
