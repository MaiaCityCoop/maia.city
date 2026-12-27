// What boats, oars and jetty are made of. The order is what the shader counts by.
export const STUFF = {
	/** Outside planks: varnish above, bottom paint below the line, a number at the bow. */
	planks: 0,
	/** Inside planks and ribs: thinner varnish, dirt where shoes go. */
	inside: 1,
	/** Seats and other boards people sit on: worn pale in the middle. */
	seat: 2,
	/** Floorboards: grey, wet, trodden. */
	floor: 3,
	/** Gunwale and backrests: thick varnish, knocked off at the edges. */
	rail: 4,
	/** The stem: black paint. */
	stem: 5,
	/** Galvanised iron: rowlocks, rings, chains. */
	iron: 6,
	rope: 7,
	/** The oar's loom and blade: pale ash. */
	oar: 8,
	leather: 9,
	/** Water that stands in the bilge. */
	bilge: 10,
	/** Moulded plastic in the boat's own colour, and in its second one. */
	mould: 11,
	second: 12,
	/** Soft black plastic: rubbing strips, grips, pedals. */
	rubber: 13,
	/** Grey planks and beams of the jetty, and its square posts. */
	jetty: 14,
	post: 15,
	/** Painted wood of the hut: grey-green, white, and shingles on the roof. */
	hut: 16,
	white: 17,
	shingle: 18,
	/** A board with writing. */
	sign: 19,
	/** Dark openings. */
	dark: 20,
	/** Canvas: awnings, folded sunshades. */
	cloth: 21,
	/** The wheel housing of a pedal boat, which carries its number. */
	arch: 22,
	/** The lower planks outside: the boat's bottom paint, up to the edge of a plank. */
	under: 23
} as const;
export type Stuff = keyof typeof STUFF;
export const KINDS = Object.keys(STUFF).length;
