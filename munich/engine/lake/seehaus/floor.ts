// The height everything in the garden stands on: a finger of gravel over the lake's own ground, and
// the slabs of the terrace.
import { groundAt } from '../place';
import { inside } from './plan';
import { FLOOR, TERRACE } from './site';

/** Top of the terrace's slabs. */
export const SLABS = FLOOR - 0.02;
export const gravelAt = (x: number, z: number): number => groundAt(x, z) + 0.03;
export const floorAt = (x: number, z: number): number =>
	inside(TERRACE, x, z) ? SLABS : gravelAt(x, z);
