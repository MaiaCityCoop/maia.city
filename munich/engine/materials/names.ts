// The city's true surfaces by name: how big one picture is, its true average colour, how shiny it is
// and how it takes water. Every picture, photographed or grown by code, is brought to these numbers
// and held to them by a gate; until it has arrived a surface simply shows its average.
export type Look = {
	/** Metres one repeat spans. */
	metres: number;
	/** The average colour of the real surface in neutral light. */
	colour: number;
	/** The average roughness, and how much of it is bare metal. */
	rough: number;
	metal?: number;
	/** Depth of its joints and hollows in metres, for materials seen from close by. */
	deep?: number;
	/** How far the picture may jump and still fit itself, in repeats across and up. Loose stuff such
	 * as gravel fits anywhere; a course of bricks slides along its joint, a board along its own; one
	 * slab takes the place of another. Without a number the picture only fits itself. */
	jump?: readonly [number, number];
	/** How far the corners of a round roof tile are cut back, in rows. */
	round?: number;
	/** How much water darkens it. */
	soak?: number;
	/** The smoothness of its wet film. */
	film?: number;
};

const STEP = 1 / 1024;
const ANY = [STEP, STEP] as const;
const courses = <N extends number>(n: N) => [STEP, 1 / n] as const;

export const LOOKS = {
	brick: { metres: 2.55, colour: 0x936855, rough: 0.9, deep: 0.012, jump: courses(30) },
	plaster: { metres: 3, colour: 0xcfc6b2, rough: 0.88, jump: ANY },
	plasterRough: { metres: 2.4, colour: 0xc4baa6, rough: 0.93, jump: ANY, soak: 0.42 },
	stucco: { metres: 2, colour: 0xe9e4d8, rough: 0.72, jump: ANY },
	sandstone: { metres: 2.4, colour: 0xbfae8c, rough: 0.9, jump: courses(5) },
	ashlar: { metres: 2, colour: 0xaea38d, rough: 0.86, deep: 0.01, jump: courses(5) },
	tufa: { metres: 2, colour: 0x9f9684, rough: 0.94, deep: 0.015, jump: courses(5) },
	setts: { metres: 1.5, colour: 0x928d84, rough: 0.78, deep: 0.018, jump: courses(12) },
	settsFan: { metres: 2.6, colour: 0x8a867f, rough: 0.8, deep: 0.01 },
	slabs: { metres: 2, colour: 0xaca69b, rough: 0.78, jump: [1 / 3, 1 / 3] },
	granite: { metres: 0.6, colour: 0xb2aea5, rough: 0.6, jump: ANY, soak: 0.25 },
	asphalt: { metres: 2, colour: 0x676664, rough: 0.9, jump: ANY },
	asphaltPatched: { metres: 5, colour: 0x5f5e5c, rough: 0.9, jump: ANY },
	tiles: {
		metres: 1.8,
		colour: 0x965f4a,
		rough: 0.85,
		deep: 0.014,
		jump: [0.1, 1 / 6],
		round: 0.24
	},
	copper: { metres: 2, colour: 0x7f9a8a, rough: 0.72, jump: ANY, soak: 0.15 },
	zinc: { metres: 2, colour: 0x9aa3a6, rough: 0.5, metal: 0.35, jump: ANY, soak: 0.1 },
	oak: { metres: 1, colour: 0x4a3323, rough: 0.55, soak: 0.2 },
	floorboards: { metres: 2, colour: 0x8a6847, rough: 0.6, jump: [1 / 13, STEP] },
	parquet: { metres: 1.6, colour: 0x8f6a45, rough: 0.42 },
	solnhofen: { metres: 1.6, colour: 0xd2c6aa, rough: 0.42, soak: 0.2, jump: courses(4) },
	marbleRed: { metres: 1.6, colour: 0x8f5a4c, rough: 0.28, jump: ANY, soak: 0.12 },
	marbleGrey: { metres: 1.8, colour: 0x9a9c9e, rough: 0.28, jump: ANY, soak: 0.12 },
	marbleWhite: { metres: 2, colour: 0xdedbd4, rough: 0.24, jump: ANY, soak: 0.1 },
	gold: { metres: 0.8, colour: 0xe8bd66, rough: 0.32, metal: 1, soak: 0 },
	gravel: { metres: 0.9, colour: 0xb3a78f, rough: 0.95, jump: ANY, soak: 0.45 },
	lawn: { metres: 1.4, colour: 0x5b6b3a, rough: 0.95, jump: ANY, soak: 0.25 },
	bark: { metres: 1, colour: 0x6b6156, rough: 0.95, jump: ANY, soak: 0.4 },
	velvet: { metres: 0.8, colour: 0x7d1a22, rough: 0.95, jump: ANY, soak: 0.4 },
	/** Dust and dried rain on a pane; its depth picture says how much of the glass it covers. */
	glassDirt: { metres: 1.5, colour: 0x8d867a, rough: 0.7, jump: ANY }
} as const satisfies Record<string, Look>;

export type MaterialName = keyof typeof LOOKS;
export const NAMES = Object.keys(LOOKS) as MaterialName[];
/** Where a material lies in the texture arrays. */
export const layerOf = (name: MaterialName): number => NAMES.indexOf(name);
export const lookOf = (name: MaterialName): Look => LOOKS[name];

/** Texels along one side of a picture, and of its depth picture. */
export const SIDE = 1024;
export const DEPTH_SIDE = 512;

/** The pictures a file in assets/materials/ holds of every material. */
export const PICTURES = ['colour', 'right', 'up', 'rough', 'depth'] as const;
export type PictureName = (typeof PICTURES)[number];
