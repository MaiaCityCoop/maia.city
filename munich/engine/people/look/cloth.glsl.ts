// Cloth: folds that gather where a joint bends and hang where nothing holds them, seams, hems,
// prints and stripes, the wear of denim, soles and laces.
export const CLOTH = /* glsl */ `
/** Round on top, wide between: cloth does not break like paper. */
float ridged(vec2 p) {
	float n = cityNoise(p) * 2.0 - 1.0;
	return 1.0 - sqrt(n * n + 0.05) * 0.976;
}
float seam(float d, float wide) { return 1.0 - smoothstep(wide * 0.4, wide, abs(d)); }
/** 0 in a valley to 1 on a ridge. Sleeves, legs and trunk each fold around their own middle. */
float foldsOf(vec3 r, float px, out float much) {
	bool arm = vLimb.x > 0.5 && vLimb.x < 1.5, leg = vLimb.x > 1.5;
	float side = sign(r.x);
	vec2 off = arm ? vec2(r.x - 0.19 * side, r.z - 0.01) : leg ? vec2(r.x - 0.09 * side, r.z) : r.xz;
	vec2 dir = off / max(length(off), 0.01);
	float s = vSeed * 23.0 + (arm ? side * 3.0 : leg ? side * 5.0 : 0.0);
	float bend = clamp(vLimb.y * 2.2, 0.0, 1.0);
	float wander = 2.2 * cityNoise(dir * 1.4 + vec2(s, r.y * 5.0));
	float hang = ridged(vec2(dir.x * 2.3 + s, dir.y * 2.3 + r.y * 1.9 + 0.25 * wander));
	float pull = ridged(vec2(r.y * 19.0 + dir.x * 1.6 + wander, dir.y * 1.5 + s));
	float small = ridged(vec2(r.y * 41.0 - dir.x * 2.6 + wander * 1.7, dir.y * 2.4 - s));
	float across, down;
	if (arm) {
		across = 0.35 + 1.1 * bend + 0.35 * smoothstep(1.0, 0.9, r.y);
		down = 0.45;
	} else if (leg) {
		across = 0.22 + 1.2 * bend + 0.7 * smoothstep(0.24, 0.06, r.y) + 0.5 * smoothstep(0.7, 0.82, r.y);
		down = 0.55;
	} else {
		float waist = 1.0 - smoothstep(0.0, 0.17, abs(r.y - 1.06));
		// Pulls from the armpit towards the chest.
		vec2 pit = vec2(abs(r.x) - 0.17, r.y - 1.34);
		float near = 1.0 - smoothstep(0.03, 0.17, length(pit));
		small = mix(small, ridged(vec2(atan(pit.x, -pit.y) * 3.2 + s, length(pit) * 5.0)), near);
		across = 0.2 + 0.75 * waist + 0.6 * near;
		down = 0.75 * smoothstep(1.42, 1.0, r.y) + 0.15;
	}
	// Creases finer than the picture are left out before they flicker.
	small = mix(0.5, small, 1.0 - smoothstep(0.12, 0.35, px * 41.0));
	pull = mix(0.5, pull, 1.0 - smoothstep(0.15, 0.45, px * 19.0));
	much = clamp(across + down, 0.0, 1.6);
	return (across * (pull * 0.65 + small * 0.35) + down * hang) / max(across + down, 0.01);
}
/** What is sewn, woven or printed: only on shirts and dresses, not under a coat. */
vec3 patterned(vec3 cloth, vec3 r) {
	float kind = fract(vSeed * 13.7);
	bool arm = vLimb.x > 0.5;
	float white = step(0.25, dot(cloth, vec3(0.33)));
	vec3 other = mix(vec3(0.62, 0.61, 0.58), vec3(0.035, 0.045, 0.08), white);
	if (kind < 0.1) return mix(cloth, other, step(0.6, fract(r.y * 34.0)));
	if (kind < 0.19) {
		vec2 q = vec2(atan(r.x, -r.z) * 5.0, r.y * 26.0);
		vec2 line = step(0.62, fract(arm ? vec2(r.z * 26.0, r.y * 26.0) : q));
		return cloth * (1.0 - 0.38 * line.x) * (1.0 - 0.38 * line.y);
	}
	if (kind < 0.27) {
		// Small flowers.
		vec2 q = vec2(atan(r.x, -r.z) * 5.5, r.y * 27.0);
		vec2 cell = floor(q);
		vec2 at = fract(q) - 0.3 - 0.4 * vec2(cityHash(cell), cityHash(cell + 7.0));
		return mix(cloth, mix(other, vec3(0.45, 0.16, 0.13), cityHash(cell + 3.0)), smoothstep(0.2, 0.14, length(at)));
	}
	if (kind < 0.38 && !arm && r.z < 0.0) {
		// A print on the chest: a few blocks and lines nobody can read.
		vec2 q = vec2(r.x, r.y - 1.29) / vec2(0.085, 0.05);
		float inside = step(max(abs(q.x), abs(q.y)), 1.0);
		float block = step(0.45, cityHash(vec2(floor(q.x * 5.0), floor(q.y * 1.5) + floor(vSeed * 90.0))));
		return mix(cloth, other, 0.85 * inside * block * step(0.15, fract(q.y * 1.5)));
	}
	if (kind < 0.62 && !arm && r.z < 0.0) {
		// Buttons down the front.
		float strip = seam(abs(r.x) - 0.014, 0.0022);
		float button = smoothstep(0.0052, 0.0042, length(vec2(r.x, (fract(r.y * 11.0) - 0.5) / 11.0)));
		standsOut += 0.0012 * step(abs(r.x), 0.014) + 0.001 * button;
		return mix(cloth * (1.0 - 0.35 * strip), other * 0.8 + 0.1, button);
	}
	return cloth;
}
vec3 topPaint(vec3 cloth, vec3 r, float px, bool open) {
	bool arm = vLimb.x > 0.5;
	float near = 1.0 - smoothstep(0.004, 0.012, px);
	if (vLimb.z > 0.5) cloth = patterned(cloth, r);
	float shoulder = seam(abs(r.x) - 0.176 - 0.12 * (r.y - 1.42), 0.004) * step(1.31, r.y) * step(r.y, 1.5);
	float flank = seam(r.z - 0.012, 0.003) * step(arm ? 2.0 : 0.13, abs(r.x));
	cloth *= 1.0 - near * (0.2 * shoulder + 0.15 * flank);
	standsOut -= near * 0.0012 * (shoulder + 0.5 * flank);
	if (open && r.z < 0.0) {
		// Lapels: open to a point above the waist, with an edge that lies on the shirt.
		float gap = (r.y - 1.17) * 0.2 - abs(r.x);
		float within = step(1.17, r.y);
		float lapel = seam(gap + 0.001, 0.008) * within;
		float fall = smoothstep(0.004, 0.0, -gap - 0.045 * smoothstep(1.17, 1.4, r.y)) * within;
		cloth = mix(cloth, vUnder * 0.95, within * smoothstep(0.0, 0.003, gap));
		cloth *= 1.0 - 0.5 * lapel;
		standsOut += 0.004 * fall * step(gap, 0.0);
		float edge = seam(r.x - 0.012, 0.004) * step(r.y, 1.17);
		float button = smoothstep(0.0095, 0.008, length(vec2(r.x + 0.004, (fract(r.y * 8.0) - 0.5) / 8.0))) * step(r.y, 1.17) * step(0.95, r.y);
		float pocket = seam(r.y - 0.985 + 0.1 * (abs(r.x) - 0.1), 0.006) * smoothstep(0.045, 0.055, abs(r.x)) * smoothstep(0.15, 0.14, abs(r.x));
		cloth *= 1.0 - 0.5 * edge - 0.45 * pocket;
		cloth = mix(cloth, vec3(0.03), 0.8 * button);
		standsOut -= 0.0015 * edge;
	}
	return cloth;
}
vec3 legPaint(vec3 cloth, vec3 r, float px) {
	float near = 1.0 - smoothstep(0.004, 0.012, px);
	float x = abs(r.x);
	bool denim = cloth.b > cloth.r * 1.35;
	float side = seam(r.z - 0.004, 0.0035) * step(0.1, x);
	float inner = seam(r.z - 0.004, 0.003) * step(x, 0.06);
	float fly = seam(x - 0.002, 0.004) * step(0.86, r.y) * step(r.z, 0.0);
	float pocket = seam(r.y - 1.0 + 0.55 * (x - 0.1), 0.004) * step(r.z, -0.02) * step(0.085, x) * step(0.94, r.y);
	float back = max(seam(max(abs(x - 0.075) - 0.05, abs(r.y - 0.9) - 0.055), 0.004), 0.0) * step(0.03, r.z);
	cloth *= 1.0 - near * (0.35 * side + 0.25 * inner + 0.4 * fly + 0.45 * pocket + 0.3 * back);
	standsOut -= near * 0.001 * (side + fly + pocket);
	if (denim) {
		float twill = strands(vec2((r.x + r.y) * 700.0, (r.y - r.x + r.z) * 120.0), px * 700.0);
		float worn = smoothstep(0.075, 0.0, abs(x - 0.095)) * step(r.z, -0.01) * (smoothstep(0.42, 0.52, r.y) * smoothstep(0.88, 0.7, r.y));
		cloth *= 1.0 + 0.25 * twill;
		cloth = mix(cloth, cloth * 1.35 + 0.015, 0.75 * worn);
	} else if (fract(vSeed * 9.1) > 0.55) {
		// Pressed trousers have a crease down the front.
		float crease = seam(x - 0.092, 0.006) * step(r.z, 0.0) * step(r.y, 0.8);
		standsOut += 0.003 * crease;
		cloth *= 1.0 + 0.12 * crease;
	}
	return cloth;
}
vec3 shoePaint(vec3 shoe, vec3 r) {
	float light = dot(shoe, vec3(0.33));
	bool sport = light > 0.12 || fract(vSeed * 17.3) > 0.45;
	float x = abs(abs(r.x) - 0.092 + r.z * 0.08);
	vec3 c = shoe * (0.9 + 0.2 * cityNoise(r.xz * 90.0));
	float laces = step(0.5, fract(r.z * 70.0)) * step(x, 0.014) * step(-0.095, r.z) * step(r.z, -0.025) * step(0.05, r.y);
	c = mix(c, sport ? vec3(0.62) : c * 0.6, 0.8 * laces);
	float sole = smoothstep(0.027, 0.0245, r.y);
	c = mix(c, sport ? vec3(0.6, 0.59, 0.56) : vec3(0.02), sole);
	c = mix(c, c * 0.35, seam(r.y - 0.027, 0.0025));
	gloss = sport ? 0.75 : 0.42;
	return c * (1.0 - 0.35 * smoothstep(0.012, 0.0, r.y));
}
vec3 clothPaint(vec3 cloth, vec3 r, float px) {
	float fade = 1.0 - smoothstep(0.02, 0.05, px), much;
	float fold = foldsOf(r, px, much);
	float weave = strands(r.xy * 480.0 + r.z * 390.0, px * 480.0);
	float worn = cityNoise(r.xy * 8.0 + r.z * 6.0 + vSeed * 7.0) - 0.5;
	bool trousers = vPaint > 2.5 && vPaint < 3.9;
	standsOut = fold * much * 0.0072 * fade + weave * 0.00025;
	// No dye is so black that a lit fold does not show.
	cloth = cloth * 0.97 + 0.011;
	cloth = trousers ? legPaint(cloth, r, px) : topPaint(cloth, r, px, vPaint > 11.5);
	gloss = 0.93;
	// Valleys see less sky than ridges.
	return cloth * (1.0 + 0.14 * weave + 0.08 * worn) * mix(1.0, 0.8 + 0.34 * fold, min(much, 1.0) * fade);
}
`;
