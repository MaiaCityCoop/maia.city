// One local frame for the whole city: metres east (x) and south (z) of Marienplatz, y up.
// The plane is tangent to the WGS84 ellipsoid there, so it is true to a few centimetres in 2 km.
export const ORIGIN = { lon: 11.5755, lat: 48.1374 } as const;

const phi = (ORIGIN.lat * Math.PI) / 180;
const M_PER_LAT = 111132.954 - 559.822 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi);
const M_PER_LON = 111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi) + 0.118 * Math.cos(5 * phi);

export type Pt = [number, number];
export type Box = { minX: number; minZ: number; maxX: number; maxZ: number };

export const toLocal = (lon: number, lat: number): Pt => [
	(lon - ORIGIN.lon) * M_PER_LON,
	(ORIGIN.lat - lat) * M_PER_LAT
];

export const toLonLat = (x: number, z: number): Pt => [
	ORIGIN.lon + x / M_PER_LON,
	ORIGIN.lat - z / M_PER_LAT
];

/** What is downloaded and drawn: the centre and enough city around it for a skyline. */
export const EXTENT = { west: 11.535, south: 48.1055, east: 11.615, north: 48.162 } as const;

/** The Altstadtring with the blocks on both sides of it: full detail. */
export const CORE: Box = { minX: -960, minZ: -1024, maxX: 960, maxZ: 896 };

/** The whole map, a little inside the extent so no edge is half downloaded. */
export const WORLD: Box = { minX: -2816, minZ: -2560, maxX: 2816, maxZ: 3328 };

export const inBox = (x: number, z: number, b: Box) =>
	x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
