// When a landmark shows its small parts: near enough to see them, and never further.
import type { Vector3 } from 'three';
import type { Quality } from '../part';
import type { Model } from './models/model';

/** Metres from a building's edge within which its small parts are drawn. */
const NEAR: Record<Quality, number> = { low: 60, medium: 110, high: 170 };

/** How high one stands counts for less, because towers reach up to meet the eye. */
export const nearby = (
	at: Vector3,
	{ at: [x, z], reach, near = Infinity }: Model,
	quality: Quality
): boolean => Math.hypot(at.x - x, at.y * 0.6, at.z - z) - reach < Math.min(NEAR[quality], near);
