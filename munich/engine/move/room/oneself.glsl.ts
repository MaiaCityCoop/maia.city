// Somebody in the dark glass of a window: oneself, or whoever sits behind one. Glass doubles and
// blurs what it mirrors, and lamps hang over the head: a bright brow, two dark hollows, hair, a
// neck in its own shadow, and shoulders that slope away.

export const FIGURE = /* glsl */ `
/** \`on\` is metres right of the eyes and over them. rgb is what they send back of the light of the
 * room, w how much of the pixel they cover; \`soft\` is 0 for a sharp picture, 0.3 for a dull pane. */
vec4 figure(vec2 on, float soft, vec3 skin, vec3 hair, vec3 coat) {
	float aside = abs(on.x), blur = 0.06 * soft + 0.002;
	float wide = on.y > 0.0 ? 0.079 : mix(0.079, 0.048, smoothstep(0.0, -0.115, on.y));
	float head = smoothstep(1.0 + soft, 1.0 - soft, length(on / vec2(wide, 0.123)));
	float neck = smoothstep(0.05 + blur, 0.05 - blur, aside) * step(-0.22, on.y) * step(on.y, 0.0);
	float slope = -0.15 - 0.06 * smoothstep(0.05, 0.19, aside) - 0.2 * smoothstep(0.17, 0.25, aside);
	float body = smoothstep(-blur, blur, slope - on.y) * smoothstep(0.24 + blur, 0.24 - blur, aside);
	// Light from above and from both sides: the brow, the ridge of the nose, the cheeks.
	float lit = (0.62 + 0.55 * smoothstep(-0.1, 0.06, on.y)) * (1.0 - 0.45 * smoothstep(0.35, 1.0, aside / wide)) * (1.0 - 1.6 * on.x);
	lit *= 1.0 - 0.6 * smoothstep(1.4, 0.3, length(vec2(aside - 0.031, on.y - 0.002) / vec2(0.021, 0.014)));
	lit *= 1.0 - 0.35 * smoothstep(1.5, 0.3, length(vec2(on.x, on.y + 0.069) / vec2(0.028, 0.009)));
	float crop = smoothstep(0.045 - blur, 0.072 + blur, on.y + 0.3 * aside + 0.004 * sin(on.x * 170.0) + 0.12 * on.x);
	crop = max(crop, smoothstep(0.058 - blur, 0.066 + blur, aside) * smoothstep(-0.05 - blur, -0.03 + blur, on.y));
	vec3 seen = mix(skin * lit, hair * (0.5 + 5.0 * max(on.y, 0.0)), crop);
	// The chin throws its shadow on the neck.
	seen = mix(skin * mix(0.16, 0.34, smoothstep(-0.12, -0.19, on.y)), seen, head);
	float shoulder = 0.55 + 0.75 * smoothstep(0.09, 0.0, slope - on.y);
	seen = mix(seen, coat * shoulder, body * (1.0 - head));
	return vec4(seen, max(max(head, neck), body));
}
`;
