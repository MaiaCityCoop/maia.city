// What the landmarks are made of. A skin is one picture of the texture array, how many metres it
// spans, and the colour that is laid over it.
export const LAYERS = [
	'plain',
	'brick',
	'ashlar',
	'plaster',
	'tiles',
	'copper',
	'carved',
	'lead',
	'panes',
	'clock',
	'planks',
	'flowers',
	'fresco',
	'rustic'
] as const;
export type LayerName = (typeof LAYERS)[number];

/** Metres one picture spans. The clock and the window panes are laid on by hand, corner to corner. */
export const SPAN: Record<LayerName, number> = {
	plain: 4,
	brick: 2.72,
	ashlar: 3.6,
	plaster: 6,
	tiles: 2.88,
	copper: 2.4,
	carved: 1.6,
	lead: 1.2,
	panes: 1,
	clock: 1,
	planks: 1.6,
	flowers: 1.2,
	fresco: 5,
	rustic: 3.6
};

export type RGB = readonly [number, number, number];
export type Skin = { layer: number; span: number; tint: RGB };

const linear = (v: number) => (v / 255) ** 2.2;
export const colour = (hex: number): RGB => [
	linear((hex >> 16) & 255),
	linear((hex >> 8) & 255),
	linear(hex & 255)
];

export const skin = (layer: LayerName, hex: number): Skin => ({
	layer: LAYERS.indexOf(layer),
	span: SPAN[layer],
	tint: colour(hex)
});

/** The same stone, lighter or darker. */
export const dim = (s: Skin, by: number): Skin => ({
	...s,
	tint: [s.tint[0] * by, s.tint[1] * by, s.tint[2] * by]
});

export const GOLD = skin('plain', 0xd9a63a);
export const BRONZE = skin('plain', 0x3f4a3d);
export const COPPER = skin('copper', 0x7fa392);
export const DARK = skin('plain', 0x14151a);
/** The tint of glass is the light behind it at night. */
export const LEAD = skin('lead', 0xb98a4a);
export const PANES = skin('panes', 0xffc277);
export const CLOCK = skin('clock', 0x1b2436);
export const OAK = skin('planks', 0x4a3323);
