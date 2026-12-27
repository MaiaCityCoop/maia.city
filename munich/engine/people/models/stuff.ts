// The materials street furniture is made of, written into every corner of its models. The thing
// shader reads the code and the gloss from the places where a body keeps its bones.
import type { Hold, Shape } from './shape';

export const CODE = {
	plain: 0,
	/** Takes the first or the second colour of the thing instead of its own. */
	tint: 1,
	trim: 2,
	/** Glass of a street lamp, lit at night. */
	lamp: 3,
	/** Lenses of a traffic light: for cars red, amber, green, for people red and green. */
	red: 4,
	amber: 5,
	green: 6,
	stop: 7,
	walk: 8,
	glass: 9,
	/** A sign or a screen with a light behind it. */
	sign: 10,
	/** Posters: colour fields that differ from thing to thing. */
	poster: 11,
	wood: 12,
	striped: 13,
	/** Fruit, flowers, bread: small bright lumps. */
	goods: 14,
	/** The pane of a back door, bright while the light on the stairs burns (yards/life/light.ts). */
	stair: 15
} as const;

export type Stuff = { colour: number; code?: number; gloss?: number; metal?: number };

export const STEEL: Stuff = { colour: 0x8f9396, gloss: 0.62, metal: 1 };
export const IRON: Stuff = { colour: 0x24272a, gloss: 0.45, metal: 0.3 };
export const GREEN_IRON: Stuff = { colour: 0x1f2e28, gloss: 0.5, metal: 0.2 };
export const WOOD: Stuff = { colour: 0x8a6239, code: CODE.wood, gloss: 0.25 };
export const GLASS: Stuff = { colour: 0x9fb4b8, code: CODE.glass, gloss: 0.95 };
export const RUBBER: Stuff = { colour: 0x17181a, gloss: 0.12 };
export const WHITE: Stuff = { colour: 0xe8e8e4, gloss: 0.4 };
export const LAMP: Stuff = { colour: 0xf4efe2, code: CODE.lamp, gloss: 0.7 };

export function of(shape: Shape, { colour, code = 0, gloss = 0.1, metal = 0 }: Stuff): Shape {
	const hold: Hold = [code, Math.round(gloss * 31), metal];
	return shape.with(colour, hold);
}
