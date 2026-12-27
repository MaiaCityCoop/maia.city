// Who plays what: tubas and drums behind, trumpets and clarinets before them, the one who conducts
// in front, and beside him who sings. All in red waistcoats and leather breeches.
import { someone } from '../../../../people/crowd';
import { chance } from '../../../../people/random';
import type { Look } from '../../../../people/wardrobe';
import { festive, TRACHT } from '../../../crowd/looks';
import { type Hall, type Place, placesOf } from '../../plan';

export const SEATS = [
	...['clarinet', 'trumpet', 'singer', 'accordion', 'trumpet', 'guitar'],
	...['tuba', 'trombone', 'drums', 'trumpet', 'trombone', 'clarinet', 'tuba'],
	...['trombone', 'trumpet', 'clarinet']
] as const;
export function playerOf(h: Hall, p: Place): string {
	const all = placesOf(h).filter((q) => q.does === 'play');
	const at = all.indexOf(p);
	return at === all.length - 1 ? 'conduct' : SEATS[at % SEATS.length]!;
}

const BRASS = 0xcfa544;
export function bandLook(seed: number, player: string): Look {
	let s = seed;
	const woman = player === 'singer';
	const p = (n: number) => someone(n, { seated: true, doing: 'dine', place: 'table' });
	while (chance(s, 90) > TRACHT || chance(s, 95) < 0.3 || !!festive(p(s), 'autumn').woman !== woman)
		s += 104729;
	const look = festive(p(s), 'autumn');
	const [skin, hair] = look.colours as [number, number];
	if (woman)
		look.colours = [skin, hair, 0x7a1f28, 0x3a1d22, 0x141414, 0xefece2, 0x7a1f28, 0xd8c9a0];
	else {
		look.pieces = [
			'jacket',
			'breeches',
			'long',
			...look.pieces.filter((n) => /^(head|hair)/.test(n))
		];
		look.colours = [skin, hair, 0x7a2226, 0x4a3422, 0x1a1614, 0xe9e5da, 0xd8d2c0, BRASS];
	}
	look.pieces.push(`plays-${player}`);
	return look;
}
