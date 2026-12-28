// Who is out in a small city (engine/pocket.ts). Every person is a row in tables on the card, seen or
// not, so whoever would never come out there has none. All others have one, wherever they are: who
// of them has a body or a picture is decided anew in every frame, by where the eye is.
import type { Small } from '../small';
import type { Person } from './crowd';

/** The share of the people that a weak card draws; whoever is out stays the same person. */
export const THIRD = 0.35;

export const outIn = (list: readonly Person[], small?: Small): readonly Person[] =>
	small ? list.filter((p) => p.rank < THIRD) : list;
