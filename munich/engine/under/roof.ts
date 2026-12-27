// While the city above is drawn, its picture takes a ceiling for a street without a sky and puts the
// light of sunny walls there (render/compose.ts). No such light comes down into a station, so its
// strength and its warm colour are taken back beforehand.
import { type Color, Vector3 } from 'three';

/** The colour every surface below is multiplied with, beside the strength in `uRoofed`. */
export const ROOF = { value: new Vector3(1, 1, 1) };
/** Height of the street over the eye: near it the picture sees the sky and puts less there. */
export const STREET = { value: 0 };

/**
 * What takes the walls' light back at a height of the room, on a surface that looks `up`. The share
 * of the sky follows skyOver() in render/ambient.ts: its first look goes about three metres far.
 */
export const ROOF_GLSL = /* glsl */ `
uniform vec3 uRoofTint;
uniform float uStreet;
vec3 roofBack(float y, float up) {
	float deep = (uToRoom * vec4(0.0, uStreet, 0.0, 1.0)).y - y;
	float steep = max(0.5, (deep - 0.6 * up) / 3.2), angle = atan(steep);
	float upright = 1.0 - (angle + 0.5 * sin(2.0 * angle)) / 1.5708;
	float open = mix(upright, 1.0 / (1.0 + steep * steep), max(up, 0.0)) * smoothstep(-0.9, -0.2, up);
	return 1.0 / mix(1.0 / (uRoofed * uRoofTint), vec3(1.0), open);
}
`;

const ROOFED = 'float roofed = 1.0 / mix(1.0 / uRoofed, 1.0, roomDown);';
/** Gives a room's surface that colour, wherever it does not look straight down (rooms/lit.glsl.ts). */
export function tinted(shader: { fragmentShader: string; uniforms: object }): void {
	const { fragmentShader: code } = shader;
	if (!code.includes(ROOFED)) throw new Error('the rooms have changed their roof');
	Object.assign(shader.uniforms, { uRoofTint: ROOF, uStreet: STREET });
	shader.fragmentShader = code
		.replace('void main() {', `${ROOF_GLSL}\nvoid main() {`)
		.replace(
			ROOFED,
			'vec3 roofed = 1.0 / mix(1.0 / roofBack(vRoom.y, roomNormal.y), vec3(1.0), roomDown);'
		);
}

/** Sets the colour for this frame and tells the strength; `walls` is what the picture puts there. */
export function underRoof(on: boolean, { r, g, b }: Color, street = 0): number {
	const grey = 0.21 * r + 0.72 * g + 0.07 * b;
	const back = (v: number) => (on ? grey / Math.max(v, grey * 0.2) : 1);
	ROOF.value.set(back(r), back(g), back(b));
	STREET.value = street;
	// At night only a part, or a stair's mouth, where some sky is seen, would glow.
	return on ? 1 / Math.max(grey, 0.3) : 1;
}
