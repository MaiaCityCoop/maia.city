// What makes each hall its own: one row per tent. Colours are 0xrrggbb.

/** Seven kinds of hall. */
export type Kind = 'rauten' | 'hops' | 'sky' | 'timber' | 'cosy' | 'crown' | 'water';
/** What the ceiling is: strips of cloth, lozenges, painted clouds, stars at night, or boards. */
export type Ceiling = 'strips' | 'rauten' | 'clouds' | 'stars' | 'boards';
/** What hangs between the columns. */
export type Drape = 'hops' | 'ribbons' | 'fir' | 'nets' | 'pennants';
export type Lamp = 'wheel' | 'globe' | 'lantern' | 'star';
export type Look = {
	kind: Kind;
	frame: 'timber' | 'steel';
	/** The wood of frame and boxes, the paint on rails and boards. */
	wood: number;
	paint: number;
	/** The two colours of the ceiling's cloth. */
	cloth: readonly [number, number];
	ceiling: Ceiling;
	drape: Drape;
	lamp: Lamp;
	/** Metres the ceiling of the nave hangs lower than the ridge would let it. */
	drop: number;
	/** Metres from one row of tables to the next, and how deep the balcony is. */
	pitch: number;
	balcony: number;
	/** Whether the rows run along the hall, two tables and a gap, or across it. */
	along: boolean;
	/** Strings of bulbs under every rib. */
	bulbs: boolean;
	/** The bandstand: where between the doors (0) and the kitchens (1), its radius, its height. */
	band: { at: number; r: number; y: number; sides: 8 | 32; over: 'roof' | 'wreath' | 'open' };
	/** Bays of counter on each side of the hall, under the balcony. */
	bar: number;
	/** How high the walls between the boxes are. */
	box: number;
};

const plain: Look = {
	...{ kind: 'rauten', frame: 'timber', wood: 0xb98a52, paint: 0x2f6fa8 },
	...{ cloth: [0xf4f1e8, 0x86b2d6], ceiling: 'strips', drape: 'ribbons', lamp: 'globe' },
	...{ drop: 0, pitch: 1.74, balcony: 6.6, bar: 3, box: 1.35, along: false, bulbs: false },
	band: { at: 0.5, r: 4.4, y: 1.6, sides: 32, over: 'wreath' }
};

/** By the tent's name in site.ts. */
export const LOOKS: Readonly<Record<string, Look>> = {
	// Forest green, hops from every beam, a golden stag over the band.
	'Zum Goldenen Hirschen': {
		...plain,
		...{ kind: 'hops', wood: 0x8a6238, paint: 0x2f5a3a, cloth: [0xe9e6cf, 0x5d8a55] },
		...{ drape: 'hops', lamp: 'wheel', along: true, bulbs: true },
		band: { at: 0.5, r: 4.6, y: 1.8, sides: 8, over: 'open' }
	},
	// Rafts: old wood, oars and ropes, lanterns.
	Isarflößer: {
		...plain,
		...{ kind: 'timber', wood: 0x6b4526, paint: 0x94663c, cloth: [0xe4dcc6, 0xd2c39c] },
		...{ ceiling: 'boards', drape: 'pennants', lamp: 'lantern', pitch: 1.8, box: 1.5 },
		band: { at: 0.5, r: 4.4, y: 1.6, sides: 8, over: 'roof' }
	},
	// Red and gold, a crown of lamps over the band.
	Kronenwirt: {
		...plain,
		...{ kind: 'crown', wood: 0xa87440, paint: 0xa5322b, cloth: [0xf3e7cb, 0xb8433a] },
		...{ drape: 'fir', lamp: 'wheel', along: true, bulbs: true },
		band: { at: 0.48, r: 4.6, y: 1.8, sides: 8, over: 'roof' }
	},
	// Small and cosy: a low ceiling, deep boxes, the band at the far end.
	'Zur Lindenalm': {
		...plain,
		...{ kind: 'cosy', wood: 0x9c6b3a, paint: 0x3b5f42, cloth: [0xf0e8d2, 0xc9d3b4] },
		...{ ceiling: 'boards', drape: 'hops', lamp: 'lantern', drop: 2.4, pitch: 1.84 },
		...{ balcony: 6.9, bar: 2, box: 1.9 },
		band: { at: 0.9, r: 3.4, y: 1.1, sides: 8, over: 'roof' }
	},
	// A night sky with golden stars.
	'Sieben Raben': {
		...plain,
		...{ kind: 'sky', wood: 0x7d5a38, paint: 0x274a73, cloth: [0x24406b, 0x1b2f55] },
		...{ ceiling: 'stars', drape: 'fir', lamp: 'star', along: true },
		band: { at: 0.5, r: 4.4, y: 1.6, sides: 8, over: 'roof' }
	},
	// Large, white and blue all over.
	Rautenburg: {
		...plain,
		...{ ceiling: 'rauten', bar: 3, pitch: 1.72, bulbs: true },
		band: { at: 0.5, r: 4.8, y: 1.8, sides: 32, over: 'wreath' }
	},
	// Blue sky with white clouds.
	Himmelsleiter: {
		...plain,
		...{ kind: 'sky', frame: 'steel', wood: 0xc79a62, paint: 0x9fc2dc },
		...{ cloth: [0x8fc0e4, 0xffffff], ceiling: 'clouds', drape: 'ribbons', lamp: 'star' },
		band: { at: 0.52, r: 4.4, y: 1.7, sides: 8, over: 'roof' }
	},
	Löwengrube: {
		...plain,
		...{ kind: 'crown', wood: 0x8f6230, paint: 0x5a2f22, cloth: [0xf2e3b4, 0xd9a83c] },
		...{ drape: 'hops', lamp: 'wheel', along: true },
		band: { at: 0.46, r: 4.2, y: 1.6, sides: 8, over: 'wreath' }
	},
	// Heavy beams of an old mill.
	Mühlrad: {
		...plain,
		...{ kind: 'timber', wood: 0x7a5230, paint: 0x9c6b40, cloth: [0xe6dcc0, 0xcdbb90] },
		...{ drape: 'hops', lamp: 'wheel', pitch: 1.8, box: 1.6, bulbs: true },
		band: { at: 0.54, r: 4.2, y: 1.5, sides: 8, over: 'roof' }
	},
	// Green water overhead, nets with glass balls.
	Fischerkönig: {
		...plain,
		...{ kind: 'water', frame: 'steel', wood: 0xb08a5c, paint: 0x2d5e66 },
		...{ cloth: [0xd6e8e2, 0x7fb3ae], drape: 'nets', lamp: 'globe', bar: 2 },
		band: { at: 0.5, r: 4, y: 1.5, sides: 32, over: 'open' }
	},
	'Zwei Türme': {
		...plain,
		...{ wood: 0xa67a48, paint: 0x7a2a22, cloth: [0xf6efe0, 0xa8483e], frame: 'steel' },
		...{ drape: 'ribbons', lamp: 'globe', along: true }
	},
	// The old coaching inn: dark boards, yellow lanterns, high-backed boxes.
	'Alte Post': {
		...plain,
		...{ kind: 'cosy', wood: 0x5a3c22, paint: 0xe2b53c, cloth: [0xe9d9a8, 0xd8c07c] },
		...{ ceiling: 'boards', drape: 'fir', lamp: 'lantern', drop: 1.6, pitch: 1.84 },
		...{ balcony: 6.8, bar: 2, box: 1.9 },
		band: { at: 0.5, r: 3.6, y: 1.2, sides: 8, over: 'roof' }
	}
};
