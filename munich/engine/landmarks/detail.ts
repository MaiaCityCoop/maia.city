// When a landmark shows its small parts: near enough to see them, and never further.
import type { Vector3 } from 'three';
import type { Quality } from '../part';
import type { Model } from './models/model';

/** Metres from a building's edge within which its small parts are drawn. */
const NEAR: Record<Quality, number> = { low: 60, medium: 110, high: 170 };

/** Metres to its edge. How high one stands counts for less: towers reach up to meet the eye. */
export const toEdge = (eye: Vector3, { at: [x, z], reach }: Model): number =>
	Math.hypot(eye.x - x, eye.y * 0.6, eye.z - z) - reach;

export const nearby = (eye: Vector3, model: Model, quality: Quality): boolean =>
	toEdge(eye, model) < Math.min(NEAR[quality], model.near ?? Infinity);
