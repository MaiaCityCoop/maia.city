// Water: ripples that run with the river or shiver on a pond, the green of the Isar, foam at weirs.
export const WATER = /* glsl */ `
void water(inout Ground g, int kind, vec2 at, vec2 uv, float shore, float px) {
	float t = uTime;
	float calm = smoothstep(0.6, 0.05, px);
	vec2 slope = vec2(0);
	float froth = 0.0;
	if (IS_RIVER) {
		// The pattern is carried along for a few seconds and fades out while a fresh one fades in,
		// so it follows every bend of the river and never tears.
		float speed = IS_FOAM ? 2.6 : 1.2;
		for (int i = 0; i < 2; i++) {
			float beat = t / 3.0 + 0.5 * float(i);
			float age = fract(beat), share_ = 1.0 - abs(2.0 * age - 1.0);
			vec2 p = at - vPaved.yz * speed * 3.0 * (age - 0.5) + floor(beat) * 7.3 + float(i) * 31.7;
			vec3 broad = wave(p * 0.55), fine = wave(p * 2.1 + broad.yz), curl = wave(p * 6.7 + t * 0.4);
			vec2 shiver = wave(p * 17.0 + curl.yz * 0.6).yz;
			slope += share_ * (broad.yz * 0.06 + (fine.yz * 0.08 + curl.yz * 0.06 + shiver * 0.045) * calm);
			froth += share_ * (fine.x * 0.5 + curl.x * 0.3 + swell(p * 13.0) * 0.2);
		}
	} else {
		vec2 breeze = at + uWind * t * 0.12;
		slope += wave(breeze * 1.6 + t * 0.35).yz * 0.05;
		slope += wave(breeze.yx * 3.7 - t * 0.5).zy * 0.045 * calm;
		slope += wave(breeze * 9.0 + t).yz * 0.02 * calm;
		if (IS_BASIN) slope += wave(at * 5.0 - vec2(t * 1.3, t)).yz * 0.05 * calm;
	}
	float bed = swell(at * 0.35) * 0.6 + swell(at * 1.3) * 0.4;
	float shallow = smoothstep(0.75, 0.1, shore) * 0.8 + 0.3 * smoothstep(0.55, 0.8, bed);
	vec3 pale = IS_BASIN ? vec3(0.3, 0.33, 0.31) : vec3(0.2, 0.235, 0.16);
	g.colour = mix(g.colour, pale, clamp(shallow, 0.0, 1.0) * 0.7);
	if (IS_BASIN) {
		// Light dances on a shallow floor.
		float net = abs(swell(at * 3.1 + vec2(t * 0.5, 0.0)) - swell(at.yx * 3.7 - vec2(0.0, t * 0.6)));
		g.colour *= 0.9 + 0.5 * smoothstep(0.09, 0.0, net) * calm;
	}
	float white = 0.0;
	if (IS_FOAM) white = 0.08 + 0.8 * smoothstep(0.44, 0.66, froth);
	else if (IS_RIVER) white = smoothstep(0.7, 0.82, froth) * 0.35 * smoothstep(0.35, 0.05, shore);
	g.colour = mix(g.colour, vec3(0.78, 0.83, 0.82), white);
	g.rough = mix(0.1 + 0.08 * (1.0 - calm), 0.8, white);
	g.slope = slope * (1.0 - 0.5 * white);
	g.pool = 1.0 - white;
}
`;
