// The ways a Munich house can look, as numbers: how far apart its windows stand and how large they
// are. The bake picks a style for every building, the engine lays its walls out by it.
export const STYLES = [
	'rich',
	'plain',
	'rebuilt',
	'stone',
	'glass',
	'brick',
	'solemn',
	'shed'
] as const;
export type Style = (typeof STYLES)[number];

/** What a roof is covered with. */
export const COVERS = ['deck', 'tile', 'slate', 'copper'] as const;
export type Cover = (typeof COVERS)[number];

export type Look = {
	/** Metres from one window's middle to the next. */
	bay: number;
	window: [width: number, height: number];
	/** From the floor to the window. */
	sill: number;
	storey: number;
	ground: number;
	/** Wall left free at both ends, at least. */
	end: number;
	/** How deep the panes sit behind the wall. */
	depth: number;
};

export const LOOKS: Record<Style, Look> = {
	// 1860 to 1910: tall windows, high rooms.
	rich: {
		bay: 2.75,
		window: [1.12, 2.02],
		sill: 0.78,
		storey: 3.7,
		ground: 4.4,
		end: 0.75,
		depth: 0.24
	},
	// The older burgher's house.
	plain: {
		bay: 2.45,
		window: [1.04, 1.72],
		sill: 0.85,
		storey: 3.35,
		ground: 4.0,
		end: 0.7,
		depth: 0.2
	},
	// Put up again after the war: the same rhythm, less of everything.
	rebuilt: {
		bay: 2.45,
		window: [1.2, 1.5],
		sill: 0.9,
		storey: 3.05,
		ground: 3.8,
		end: 0.7,
		depth: 0.15
	},
	// Department stores and offices of the 1950s to 1970s.
	stone: {
		bay: 2.4,
		window: [1.62, 1.85],
		sill: 0.85,
		storey: 3.5,
		ground: 4.4,
		end: 0.5,
		depth: 0.28
	},
	glass: {
		bay: 1.5,
		window: [1.4, 2.7],
		sill: 0.35,
		storey: 3.55,
		ground: 4.4,
		end: 0.25,
		depth: 0.06
	},
	brick: {
		bay: 3.1,
		window: [1.25, 1.95],
		sill: 0.85,
		storey: 3.7,
		ground: 4.3,
		end: 0.9,
		depth: 0.26
	},
	// Churches, gates and palaces: few, tall, round-headed windows.
	solemn: {
		bay: 5.2,
		window: [1.7, 5.4],
		sill: 2.6,
		storey: 9.5,
		ground: 9.5,
		end: 1.4,
		depth: 0.45
	},
	shed: {
		bay: 3.2,
		window: [1.1, 0.9],
		sill: 1.1,
		storey: 2.9,
		ground: 3,
		end: 0.8,
		depth: 0.1
	}
};
