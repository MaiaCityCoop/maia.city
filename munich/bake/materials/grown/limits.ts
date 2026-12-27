// How far a grown surface may be from its photograph. The photographs set the measure themselves:
// the four quarters of one picture have 0.77 to 1.31 times the energy of the whole at each size up to
// 32 texels (all 29 pictures, 26 December 2026), and bumps, hues and shine stray as far. A grown wall
// is another wall and not another corner of the same one, so it may stray about twice as far.
import type { MaterialName } from '../../../engine/materials/names';
import type { Numbers } from './measure';
import targets from './targets.json';

/** What the 29 photographs measured, written down on 26 December 2026 by `compare.ts targets`, so that
 * the ruler stays when the photographs go. What each number means stands in measure.ts. */
export const TARGETS = targets as unknown as Record<MaterialName, Numbers>;

/** What a photograph says and the grown surface does not follow, and why. */
export const APART: Partial<Record<MaterialName, Partial<Record<keyof Numbers, string>>>> = {
	setts: {
		shine:
			'the photograph was given its shine by its lightness (0.97 alike), so the damp sand in the joints would be the smoothest of all; here sand is dull'
	},
	marbleWhite: {
		bumps: 'a polished slab is flat, as the two other marbles of the photographs are'
	}
};

/** Lightness steps this small are lost in the packing and to the eye. */
const EYE = 1.2;

function bandsOff(is: Numbers, should: Numbers): string[] {
	const total = Math.hypot(...should.bands);
	return should.bands.flatMap((want, k) => {
		const has = is.bands[k]!;
		// The coarsest sizes are single stains, a throw of the dice: quarters stray by 0.57 to 1.44.
		const [low, high] = k < 6 ? [0.6, 1.65] : [0.3, 2.4];
		const slack = Math.max(EYE, total * 0.05);
		if (has >= want * low - slack && has <= want * high + slack) return [];
		return [`${2 ** (k + 1)} texels: ${has} for ${want}`];
	});
}

/** Every number that is too far away, in words; empty when it could be the photograph. */
export function faults(name: MaterialName, is: Numbers): string[] {
	const should = TARGETS[name];
	const apart = APART[name] ?? {};
	const out: Partial<Record<keyof Numbers, string[]>> = {};
	const say = (key: keyof Numbers, bad: boolean, what: string) => {
		if (bad) (out[key] ??= []).push(`${key} ${what}`);
	};
	const spread = (n: Numbers) => n.light[5]! - n.light[1]!;
	const wide = spread(is) / spread(should);
	say('light', wide < 0.7 || wide > 1.4, `spreads ${spread(is)} for ${spread(should)}`);
	const middle = Math.abs(is.light[3]! - should.light[3]!);
	say('light', middle > 10, `has its middle at ${is.light[3]} for ${should.light[3]}`);
	for (const what of bandsOff(is, should)) say('bands', true, what);
	is.hues.forEach((h, k) => {
		const want = should.hues[k]!;
		say('hues', h > want * 1.6 + 1 || h < want * 0.45 - 0.5, `${k}: ${h} for ${want}`);
	});
	is.skew.forEach((s, k) => {
		say('skew', Math.abs(s - should.skew[k]!) > 1.1, `${k}: ${s} for ${should.skew[k]}`);
	});
	is.across.forEach((a, k) => {
		say('across', Math.abs(a - should.across[k]!) > 0.15, `${k}: ${a} for ${should.across[k]}`);
	});
	say(
		'shine',
		Math.abs(is.shine[0] - should.shine[0]) > 2 + should.shine[0] * 0.35,
		`spreads ${is.shine[0]} for ${should.shine[0]}`
	);
	// With hardly any spread there is nothing that could follow.
	const flat = should.shine[0] < 2.5;
	say(
		'shine',
		!flat && Math.abs(is.shine[1] - should.shine[1]) > 0.3,
		`follows ${is.shine[1]} for ${should.shine[1]}`
	);
	const steep = (n: Numbers) => Math.hypot(...n.bumps.slice(0, 6));
	const bumps = (steep(is) + 0.02) / (steep(should) + 0.02);
	say(
		'bumps',
		bumps < 0.55 || bumps > 1.8,
		`are ${steep(is).toFixed(3)} steep for ${steep(should).toFixed(3)}`
	);
	is.again.forEach(([, alike], k) => {
		// It may never repeat more plainly than the photograph does.
		const most = Math.max(0.3, should.again[k]![1] + 0.2);
		say(
			'again',
			alike > most,
			`${k ? 'down' : 'across'}: ${alike} alike for ${should.again[k]![1]}`
		);
	});
	return (Object.keys(out) as (keyof Numbers)[]).filter((k) => !apart[k]).flatMap((k) => out[k]!);
}
