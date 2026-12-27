// Towards the light that throws the shadows: the sun, or the moon at night. The frame tells only
// the sun; the city's one lamp is found in the scene it shines on.
import { DirectionalLight, type Object3D, Vector3 } from 'three';
import type { Frame } from '../part';

export const lamp = { uLamp: { value: new Vector3(0, 1, 0) } };

export function followLamp(from: Object3D, frame: Frame): void {
	const { value } = lamp.uLamp;
	const scene = from.parent;
	for (const child of scene?.children ?? [])
		if (child instanceof DirectionalLight && child.castShadow) {
			value.copy(child.position).sub(child.target.position).normalize();
			return;
		}
	value.set(...frame.sun.dir);
}
