// Two who meet in an aisle both give way: the walker steps aside (throng.ts), and whoever is on a
// round swerves past them, with ten glasses or none. The same sum stands in code and in the shader,
// so nobody is drawn where they are not. No clock in here: it follows from the two places alone.

/** Metres kept between the two, and from how far ahead and behind she begins to swerve. */
const [ROOM, FULL, FROM] = [0.56, 0.35, 1.6] as const;
/** Two stand on one floor when no more than this lies between their feet. */
const FLOORS = 1.2;

/** The walker where they are on their own feet: the city's metres, and 1 while they are there. */
export const met = { value: { x: 0, y: 0, z: 0, w: 0 } };

/** Metres to her right that somebody steps who goes along `heading`; under 0 to her left. */
export function swerve(x: number, y: number, z: number, heading: number): number {
	const me = met.value;
	if (!me.w || Math.abs(me.y - y) > FLOORS) return 0;
	const [dx, dz] = [me.x - x, me.z - z];
	const ahead = Math.abs(dx * Math.sin(heading) - dz * Math.cos(heading));
	const beside = dx * Math.cos(heading) + dz * Math.sin(heading);
	const s = Math.min(Math.max((ahead - FULL) / (FROM - FULL), 0), 1);
	const need = ROOM * (1 - s * s * (3 - 2 * s)) - Math.abs(beside);
	return need > 0 ? (beside < 0 ? need : -need) : 0;
}

export const SWERVE = /* glsl */ `
uniform vec4 uMet;
float swerve(vec3 at, float heading) {
	vec3 to = uMet.xyz - at;
	if (uMet.w < 0.5 || abs(to.y) > ${FLOORS}) return 0.0;
	float ahead = abs(to.x * sin(heading) - to.z * cos(heading));
	float beside = to.x * cos(heading) + to.z * sin(heading);
	float need = ${ROOM} * (1.0 - smoothstep(${FULL}, ${FROM}, ahead)) - abs(beside);
	return need > 0.0 ? (beside < 0.0 ? need : -need) : 0.0;
}
`;
