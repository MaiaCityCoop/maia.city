// The downloaded map rows, in the city's own frame.
import { readFileSync } from 'node:fs';
import { toLocal, type Pt } from '../city/geo';
import { CACHE } from './fetch';

type Geometry =
	| { type: 'Point'; coordinates: Pt }
	| { type: 'LineString'; coordinates: Pt[] }
	| { type: 'Polygon'; coordinates: Pt[][] }
	| { type: 'MultiPolygon'; coordinates: Pt[][][] }
	| { type: 'MultiLineString'; coordinates: Pt[][] };

export type Row = {
	id: string;
	geometry: Geometry;
	names?: { primary?: string } | null;
	subtype?: string | null;
	class?: string | null;
	[key: string]: unknown;
};

export const rows = (type: string): Row[] =>
	JSON.parse(readFileSync(`${CACHE}${type}.json`, 'utf8')) as Row[];

const local = (ring: Pt[]) => ring.map(([lon, lat]) => toLocal(lon, lat));

export function polygonsOf(g: Geometry): Pt[][][] {
	if (g.type === 'Polygon') return [g.coordinates.map(local)];
	if (g.type === 'MultiPolygon') return g.coordinates.map((p) => p.map(local));
	return [];
}
export function linesOfRow(g: Geometry): Pt[][] {
	if (g.type === 'LineString') return [local(g.coordinates)];
	if (g.type === 'MultiLineString') return g.coordinates.map(local);
	return [];
}
export const pointOf = (g: Geometry): Pt | null =>
	g.type === 'Point' ? toLocal(g.coordinates[0], g.coordinates[1]) : null;

/** A steady number in 0..1 from an id, so every bake gives the same city. */
export function hash(id: string, salt = 0): number {
	let h = 2166136261 ^ salt;
	for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
	h ^= h >>> 15;
	h = Math.imul(h, 2246822507);
	h ^= h >>> 13;
	return (h >>> 0) / 4294967296;
}
