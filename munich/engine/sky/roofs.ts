// Tells the rain which trams and buses have a room drawn in them, so that no drop falls through
// their roofs: rain and snow are drawn over the finished picture and know nothing of a vehicle.
import { Vector4 } from 'three';

/** Both vehicles whose rooms may be drawn at once, four bodies each. */
export const ROOFS = 8;
/** Metres more than the shell on each side: a streak is longer than the drop it comes from. */
const [ALONG, OVER, UNDER] = [0.3, 0.12, 0.35];

const none = () => ({ value: Array.from({ length: ROOFS }, () => new Vector4()) });
export const roofs = {
	/** The middle of a body on the ground (x, z), and one metre ahead of it. */
	uCarAt: none(),
	/** Half its length, half its width, and the heights between which it is dry; 0 for none. */
	uCarSize: none()
};
let count = 0;

/** GLSL: 0 for a drop at `p` under the roof of such a body, else 1. */
export const ROOFED = /* glsl */ `
uniform vec4 uCarAt[${ROOFS}], uCarSize[${ROOFS}];
float outOfCars(vec3 p) {
	for (int i = 0; i < ${ROOFS}; i++) {
		vec4 at = uCarAt[i], size = uCarSize[i];
		if (size.x <= 0.0) return 1.0;
		vec2 q = p.xz - at.xy;
		if (abs(dot(q, at.zw)) < size.x && abs(q.y * at.z - q.x * at.w) < size.y && p.y > size.z && p.y < size.w)
			return 0.0;
	}
	return 1.0;
}`;

type At = { x: number; y: number; z: number; fx: number; fy: number; fz: number };
type Shell = { length: number; width: number; height: number };

/** Forgets the roofs of the last frame. */
export function noRoofs(): void {
	count = 0;
	roofs.uCarSize.value[0]!.set(0, 0, 0, 0);
}

/** Keeps one body dry in this frame. */
export function roofOver({ x, y, z, fx, fy, fz }: At, { length, width, height }: Shell): void {
	if (count >= ROOFS) return;
	const k = 1 / Math.max(Math.hypot(fx, fz), 1e-6);
	const rise = (Math.abs(fy) * length) / 2;
	roofs.uCarAt.value[count]!.set(x, z, fx * k, fz * k);
	const size = roofs.uCarSize.value;
	size[count]!.set(length / 2 + ALONG, width / 2, y - UNDER - rise, y + height + OVER + rise);
	count++;
	size[count]?.set(0, 0, 0, 0);
}

/** What the shader does, for gates. */
export function dryAt(x: number, y: number, z: number): boolean {
	const { uCarAt, uCarSize } = roofs;
	return uCarSize.value.slice(0, count).some((size, i) => {
		const at = uCarAt.value[i]!;
		const [dx, dz] = [x - at.x, z - at.y];
		const [along, aside] = [dx * at.z + dz * at.w, dz * at.z - dx * at.w];
		return Math.abs(along) < size.x && Math.abs(aside) < size.y && y > size.z && y < size.w;
	});
}
