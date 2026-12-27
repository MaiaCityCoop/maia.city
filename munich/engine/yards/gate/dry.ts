// Tells the rain which gateway is around the eye, so that no drop falls inside: rain and snow are
// drawn over the finished picture and know nothing of roofs.
import { Vector2, Vector4 } from 'three';
import type { WayIn } from '../plan';

export const dry = {
	/** Where the way starts (x, z), and one metre along it. */
	uRoofAt: { value: new Vector4(0, 0, 1, 0) },
	/** Its length and half its width; 0 where no way is near. */
	uRoofSize: { value: new Vector2() }
};

/** GLSL: 0 for a drop at `p` that falls in the way, else 1. */
export const DRY = /* glsl */ `
uniform vec4 uRoofAt;
uniform vec2 uRoofSize;
float outOfDoors(vec3 p) {
	vec2 q = p.xz - uRoofAt.xy;
	float t = dot(q, uRoofAt.zw), s = abs(q.y * uRoofAt.z - q.x * uRoofAt.w);
	return t > 0.0 && t < uRoofSize.x && s < uRoofSize.y ? 0.0 : 1.0;
}`;

export function shelterAt(way: WayIn | undefined): void {
	if (way) dry.uRoofAt.value.set(...way.from, ...way.dir);
	dry.uRoofSize.value.set(way?.length ?? 0, way ? way.wide / 2 : 0);
}
