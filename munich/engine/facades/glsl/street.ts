// The street before a wall, as far as its panes need to know it: how deep the sun gets down between
// two rows of houses. `sun` is seen from the wall: along it, up, and out of it.
export const STREET = /* glsl */ `
/** Up to what height the houses on one side, so tall, keep the other side in the shade. */
float shadeUp(float tall, float gap, vec3 sun) {
	return tall - gap * max(sun.y, 0.0) / max(abs(sun.z), 0.004);
}

/** How much of the ground between the two rows the sun reaches. */
float paved(float tall, float gap, vec3 sun) {
	return clamp(1.0 - tall * abs(sun.z) / max(gap * sun.y, 1e-4), 0.0, 1.0);
}
`;
