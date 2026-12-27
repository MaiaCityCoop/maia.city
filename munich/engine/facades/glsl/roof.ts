// Roofs: courses of clay tiles, seams of slate-grey metal and green copper, gravel on flat decks.
// Their pattern follows from the slope alone, so a roof needs no picture coordinates.
export const ROOF = /* glsl */ `
void roofing(float cover, float seed) {
	vec3 n = normalize(vUpward);
	float lean = max(sqrt(max(1.0 - n.y * n.y, 0.0)), 0.05);
	vec2 across = normalize(vec2(-n.z, n.x) + 1e-5);
	// Along the eaves, and up the slope.
	vec2 at = vec2(dot(vCity.xz, across), vCity.y / lean);
	fPx = max(vec2(length(vec2(dFdx(at.x), dFdy(at.x))), length(vec2(dFdx(at.y), dFdy(at.y)))), 1e-4);
	float px = max(fPx.x, fPx.y);
	vec3 house = dice(seed, 3.0, 8.0);
	vec4 far = texture2D(uGrain, at * 0.031 + house.xy);
	vec4 mid = texture2D(uGrain, at * vec2(0.21, 0.13) + house.yz);
	vec4 run = texture2D(uGrain, vec2(at.x * 0.09, at.y * 0.02) + house.zx);
	if (lean < 0.12 && cover > 16.5) {
		// The flat top of a very deep house is never tiled.
		cover = 16.0;
		fTone = vec3(0.2, 0.19, 0.18);
	}
	if (cover < 16.5) {
		vec4 stones = texture2D(uGrain, vCity.xz * 1.9);
		vec4 wide = texture2D(uGrain, vCity.xz * 0.06 + house.xy);
		fTone *= 0.8 + 0.4 * wide.g + (stones.r - 0.5) * 0.5;
		fTone = mix(fTone, vec3(0.16, 0.19, 0.11), smoothstep(0.62, 0.85, wide.a) * 0.5);
		fRough = 0.95;
	} else if (cover < 17.5) {
		// Old roofs lie in beaver tails, small and dense, newer ones in pantiles.
		vec2 tile = house.z < 0.6 ? vec2(0.18, 0.165) : vec2(0.21, 0.32);
		float row = floor(at.y / tile.y);
		float shift = mod(row, 2.0) * 0.5;
		float up = fract(at.y / tile.y);
		vec3 d = dice(floor(at.x / tile.x + shift), row, seed);
		float fine = 1.0 - smoothstep(0.28, 0.75, max(fPx.x / tile.x, fPx.y / tile.y));
		// Every tile came out of the kiln a little different; a few were replaced last year.
		fTone *= 1.0 + (d.x - 0.5) * 0.36 * fine;
		fTone = mix(fTone, fTone * vec3(1.35, 1.12, 0.95), step(0.955, d.y) * fine);
		float coarse = 1.0 - smoothstep(0.3, 0.8, fPx.y / tile.y);
		float edge = bars(at.y, tile.y, 0.022, fPx.y);
		fTone *= 1.0 - 0.46 * edge * coarse - 0.07 * (1.0 - coarse);
		float side = bars(at.x + shift * tile.x, tile.x, 0.009, fPx.x);
		fTone *= 1.0 - 0.4 * side * fine;
		fLean.y = -0.35 * fine * smoothstep(0.0, 0.25, up);
		fTone *= 0.74 + 0.36 * far.g + 0.2 * mid.a;
		float moss = smoothstep(0.56, 0.86, run.b * 0.6 + mid.a * 0.4) * (0.35 + 0.35 * step(n.z, -0.2));
		fTone = mix(fTone, vec3(0.1, 0.095, 0.065), moss * 0.55);
		fRough = 0.86;
	} else {
		float every = cover < 18.5 ? 0.62 : 0.55;
		float seam = bars(at.x, every, 0.018, fPx.x);
		float fine = 1.0 - smoothstep(0.04, 0.12, fPx.x);
		float x = (fract(at.x / every + 0.5) - 0.5) * every;
		fTone *= 1.0 - 0.3 * seam;
		fLean.x = clamp(x / 0.02, -1.0, 1.0) * step(abs(x), 0.03) * fine * 0.8;
		float sheet = dice(floor(at.x / every + 0.5), floor(at.y / 2.4), seed).x;
		fTone *= 0.86 + 0.16 * far.g + 0.12 * (sheet - 0.5) + 0.14 * run.b;
		if (cover > 18.5) fTone = mix(fTone, vec3(0.13, 0.11, 0.08), smoothstep(0.6, 0.95, run.b) * 0.5);
		fRough = cover < 18.5 ? 0.55 : 0.68;
	}
}

/** Mouldings, zinc, awnings: whatever is modelled and needs no pattern of its own. */
void stuff(float kind, float seed) {
	vec4 g = texture2D(uGrain, vAt * 0.31 + seed * 0.013);
	if (kind < 8.5) weather(vAt.x, vAt.y, vAt.y + 3.0, dice(seed, 1.0, 5.0));
	else if (kind < 9.5) bricks(vAt.x, vAt.y);
	else if (kind < 10.5) fTone *= 0.9 + 0.2 * g.a;
	else if (kind < 11.5) {
		fTone *= 0.9 + 0.2 * g.a;
		fRough = 0.48;
	} else if (kind > 14.5) {
		// A hanging sign: the shop's name as large as it goes, upright boards read from the top down.
		vec2 p = (vAt - vSize.xy * 0.5) * vec2(-1.0, 1.0);
		vec2 h = vSize.xy * 0.5;
		bool tall = h.y > h.x * 1.5;
		if (tall) p = vec2(p.y, -p.x);
		float sells = floor(seed + 0.5);
		float high = min(0.5, (tall ? h.y : h.x) * 1.84 / max(nameWide(sells) * 8.0, 0.5));
		bool light = dot(fTone, vec3(0.33)) > 0.3;
		float edge = 1.0 - box(vAt - vSize.xy * 0.5, h - 0.03);
		vec3 ink = light ? vec3(0.03, 0.03, 0.04) : vec3(0.8, 0.77, 0.68);
		float letter = letters(p, sells, high);
		vec4 ware = vec4(0.0);
		if (h.y > h.x * 0.8 && !tall) {
			// A square one shows a piece of what is sold in a ring over the name.
			letter = letters(p + vec2(0.0, h.y * 0.68), sells, high);
			vec3 strip = stripOf(min(showOf(sells), 5.0));
			vec2 at = p - vec2(0.0, h.y * 0.22);
			float r = h.y * 0.62;
			ware = cutOut((at / r * 0.5 + vec2(sells * 1.37, 0.5)) * strip.z * vec2(0.9, 0.9), strip);
			ware.a *= 1.0 - smoothstep(r * 0.88, r * 0.9 + fPx.y, length(at));
			letter = max(letter, band(length(at), r * 0.92, r, fPx.y));
			ware.a *= step(0.5, showOf(sells));
		}
		fTone = mix(fTone, ware.rgb, ware.a);
		fTone = mix(fTone, ink, max(letter, edge * 0.7));
		fRough = 0.45;
		fGlow = (fTone * (light ? 0.5 : 0.1) + letter * ink * 0.6) * uNight;
	} else if (kind > 13.5) {
		// Leaves, and between them the heads of geraniums.
		vec4 a = texture2D(uGrain, vAt * 0.9 + seed * 0.013);
		vec4 b = texture2D(uGrain, vAt * 2.1 + seed * 0.029);
		fTone = mix(vec3(0.02, 0.045, 0.012), vec3(0.09, 0.17, 0.04), b.r);
		vec3 bloom = fract(seed * 0.13) < 0.7 ? vec3(0.5, 0.025, 0.02) : vec3(0.55, 0.16, 0.24);
		fTone = mix(fTone, bloom * (0.55 + 0.7 * b.a), smoothstep(0.5, 0.56, a.a * 0.55 + b.g * 0.2 + a.r * 0.28));
		fLean = (b.ra - 0.5) * 1.6;
		fRough = 0.8;
	} else if (kind > 12.5) {
		vec2 p = vAt - vec2(0.42, 0.65);
		float pane = box(p, vec2(0.34, 0.56));
		fTone = mix(fTone, vec3(0.03), pane);
		fGlass = pane;
		fRough = mix(0.5, 0.04, pane);
		fGlow = lampOf(fract(seed * 0.13)) * pane * uNight * 0.8 * step(fract(seed * 0.71), litShare(false));
	} else {
		float stripe = bars(vAt.x, 0.56, 0.14, fPx.x);
		fTone = mix(fTone, vec3(0.74, 0.7, 0.62), stripe * step(0.5, fract(seed * 0.37)));
	}
}
`;
