// Puts a front together, by its style: plaster, ornament, windows, door and shops, then the fade.
export const FRONT = /* glsl */ `
const float CROWN = 0.5;

/** The glass and frames of a whole front as the eye sees them once a window is a pixel or two. */
void farFront(float u, float v, vec3 plain, float k, bool work, float first) {
	float n = vRows.x, storeys = vRows.y, ground = vRows.z, storey = vRows.w;
	float across = bars(u - vSize.z - vSize.w * 0.5, vSize.w, vPane.x, fPx.x)
		* band(u, vSize.z, vSize.z + n * vSize.w, fPx.x);
	float from = first < 0.5 ? ground : ground + (first - 1.0) * storey;
	float up = bars(v - ground - vPane.z - vPane.y, storey, vPane.y, fPx.y)
		* band(v, from, ground + storeys * storey, fPx.y);
	if (first < 0.5) up = max(up, band(v, vPane.z, vPane.z + 2.0 * vPane.y, fPx.y));
	float on = across * up * step(0.5, n);
	bool glazed = vKind.x > 3.5 && vKind.x < 4.5;
	fTone = mix(fTone, mix(plain, vec3(0.13, 0.13, 0.125), on), k);
	fGlass = mix(fGlass, on * (glazed ? 0.95 : 0.7), k);
	fRough = mix(fRough, mix(0.9, 0.3, on), k);
	fSun = mix(fSun, 1.0 - 0.55 * on, k);
	fSky = mix(fSky, 1.0 - 0.25 * on, k);
	fLean *= 1.0 - k;
	// One room in the pixel is lit or not; many rooms shine as their average.
	float share = litShare(work);
	vec2 cell = vec2(floor((u - vSize.z) / vSize.w), v < ground ? 0.0 : storeyAt(v - ground));
	float one = step(roomOf(vKind.y * 255.0, cell.x, cell.y).z, share);
	float many = smoothstep(0.35, 1.0, max(fPx.x / vSize.w, fPx.y / storey));
	fGlow = mix(fGlow, vec3(1.0, 0.62, 0.3) * on * mix(one, share, many) * uNight * 0.75, k);
}

/** The colour of a house's window frames: most are white, not all. */
vec3 joinery(float kind) {
	if (kind > 2.5 && kind < 4.5) return vec3(0.09, 0.095, 0.1);
	float j = gJoin.x * (kind < 1.5 ? 1.0 : 1.4);
	if (j < 0.13) return vec3(0.12, 0.068, 0.036);
	if (j < 0.26) return vec3(0.045, 0.1, 0.085);
	if (j < 0.34) return vec3(0.1, 0.105, 0.11);
	return mix(vec3(0.72, 0.71, 0.67), vec3(0.6, 0.56, 0.47), step(0.8, j));
}

void windows(float u, float v, float seed, vec3 house, bool street, bool shop, bool work) {
	float kind = vKind.x;
	float n = vRows.x, storeys = vRows.y, ground = vRows.z;
	float c = clamp(floor((u - vSize.z) / vSize.w), 0.0, n - 1.0);
	vec2 own = columnAt(c);
	gPair = sign(own.x);
	bool stairs = abs(c - gStairs) < 0.5;
	// The landings of a staircase lie half way between the floors, and so do its windows.
	if (stairs && v > ground && (v -= 0.5 * gRise.y) < ground) return;
	float k = v < ground ? 0.0 : storeyAt(v - ground);
	if (k > storeys + 0.5 || k < vKind.z - 0.5 || (k < 0.5 && shop) || (stairs && k > storeys - 0.5)) return;
	float base = k < 0.5 ? 0.0 : ground + floorAt(k);
	float high = k < 0.5 ? ground : k < 1.5 ? gRise.x : k > storeys - 0.5 ? gRise.z : gRise.y;
	float tall = k > storeys - 0.5 ? gCrown : k > 0.5 && k < 1.5 && storeys > 2.5 ? high / gRise.y : 1.0;
	vec2 h = vec2(own.y, min(vPane.y * tall, (high - vPane.z - 0.3) * 0.5));
	vec2 p = vec2(u - vSize.z - (c + 0.5) * vSize.w - own.x, v - base - vPane.z - h.y);
	if (stairs && k > 0.5) {
		p.y += h.y - vPane.y;
		h.y = vPane.y * 0.72;
	}
	vec3 d = roomOf(seed, c, k);
	bool entry = k < 0.5 && street && abs(c - floor(house.x * n)) < 0.5 && kind < 3.5;
	if (entry) {
		door(vec2(p.x, v), vec2(0.72 + d.x * 0.2, min(ground - 0.9, 3.1) * 0.5), d, house);
		return;
	}
	float arch = (kind > 5.5 && kind < 6.5) || (kind > 4.5 && kind < 5.5) || (kind < 0.5 && k < 0.5)
		? 1.0 : 0.0;
	if (arch > 0.5) {
		float r = hole(p, h + (kind > 5.5 ? 0.34 : 0.15), arch);
		fTone = mix(fTone, gTrim, r * 0.8);
		ledge(p.y, -h.y - 0.1, 0.1, 0.1, gTrim * 0.94, band(abs(p.x), -1.0, h.x + 0.2, fPx.x) * step(p.y, 0.0));
	} else if (kind < 2.5) {
		surround(p, h, k < 0.5 ? 2.0 : kind, k, c, house);
		if (k > 0.5 && !stairs) shutters(p, h);
	}
	vec3 frame = joinery(kind);
	float style = kind < 1.5 ? (gJoin.z < 0.7 ? 0.0 : 1.0) : kind < 2.5 || kind > 6.5 ? (gJoin.z < 0.28 ? 2.0 : 1.0) : 2.0;
	vec4 size = vec4(vSize.w * 0.5, -h.y - vPane.z, high - vPane.z - h.y - 0.3, 4.6);
	window(p, h, vPane.w, arch, style, frame, size, d, work);
	if (kind > 5.5 && kind < 6.5) {
		// Church glass: lead between small panes, and no room to look into.
		float on = hole(p + fRay * vPane.w, h, 1.0) * hole(p, h, 1.0);
		vec2 q = p + fRay * vPane.w;
		float lead = max(bars(q.x, 0.24, 0.012, fPx.x), bars(q.y, 0.34, 0.012, fPx.y));
		fTone = mix(fTone, mix(vec3(0.03, 0.04, 0.05), vec3(0.01), lead), on);
		fGlow *= 1.0 - on;
		fGlass = mix(fGlass, 0.45, on);
	}
}

/** Flat pillars between two bays, where both windows leave them room, as pillarsOf in rhythm.ts. */
void pillars(float u, float v) {
	float ground = vRows.z, top = ground + vRows.y * vRows.w - 0.3, from = ground + 0.12;
	float c = floor((u - vSize.z) / vSize.w + 0.5), x = u - vSize.z - c * vSize.w;
	if (c < -0.5 || c > vRows.x + 0.5 || !pillarAt(c)) return;
	float on = band(v, from, top, fPx.y);
	float flat_ = band(abs(x), -1.0, 0.2, fPx.x) * on;
	fTone = mix(fTone, gTrim, flat_);
	fLean *= 1.0 - flat_;
	fLean.x += sign(x) * band(abs(x), 0.17, 0.2, fPx.x) * on * 0.9 * (1.0 - smoothstep(0.02, 0.06, fPx.x));
	// The side away from the sun keeps a narrow shade.
	float dark = band(-x * sign(fSunAt.x), 0.2, 0.2 + 0.07 * min(abs(fSunAt.x) / max(fSunAt.z, 0.2), 2.0), fPx.x);
	fSun *= 1.0 - 0.8 * dark * on * step(0.0, fSunAt.z);
	// A plain head and foot on each.
	float ends = band(v, top - 0.2, top, fPx.y) + band(v, from, from + 0.18, fPx.y);
	fTone = mix(fTone, gTrim * 1.05, band(abs(x), -1.0, 0.25, fPx.x) * ends);
}

/** Lines drawn into the plaster while it was wet: grooves round the first floor. */
void relieved(float u, float v, vec3 house) {
	float ground = vRows.z;
	float fine = 1.0 - smoothstep(0.02, 0.06, fPx.y);
	if (house.z > 0.28 && house.z < 0.6) {
		float t = fract((v - ground) / 0.44) * 0.44;
		float on = band(v, ground, ground + gRise.x - 0.35, fPx.y);
		float cut = band(t, -1.0, 0.035, fPx.y) * on;
		fTone *= 1.0 - 0.42 * cut;
		fLean.y += fine * on * (band(t, 0.035, 0.06, fPx.y) * -0.9 + band(t, 0.405, 0.44, fPx.y) * 0.9);
	}
	if (vKind.x < 0.5 && house.x > 0.2 && house.x < 0.82) pillars(u, v);
}

/** A base of dressed stone keeps the splashes off the plaster. */
void plinth(float u, float v, vec3 house) {
	float top = 0.5 + 0.4 * house.z;
	float on = band(v, -9.0, top, fPx.y);
	fTone = mix(fTone, vec3(0.36, 0.34, 0.3) * (0.92 + 0.16 * texture2D(uGrain, vAt * 0.7).a), on);
	fTone *= 1.0 - 0.3 * on * bars(u, 1.2, 0.01, fPx.x);
	ledge(v, top - 0.07, 0.07, 0.04, vec3(0.4, 0.38, 0.34), 1.0);
}

void ornament(float u, float v, float seed, vec3 house, bool shop) {
	float kind = vKind.x;
	float storeys = vRows.y, ground = vRows.z, storey = vRows.w, len = vSize.x, high = vSize.y;
	if (kind < 0.5) {
		if (v < ground && !shop) joints(u, v, 1.05, 0.42, 0.34);
		// Corner stones, long and short in turn.
		float end = min(u, len - u);
		float long_ = mod(floor(v / 0.36), 2.0) < 0.5 ? 0.62 : 0.42;
		if (house.x < 0.2 && len > 6.0 && v > ground) {
			float on = band(end, -1.0, long_, fPx.x);
			fTone = mix(fTone, gTrim * 0.97, on);
			fTone *= 1.0 - 0.25 * on * bars(v, 0.36, 0.013, fPx.y);
		}
	}
	if (kind < 1.5 && storeys > 1.5) relieved(u, v, house);
	if (kind < 1.5 && storeys > 0.5) {
		ledge(v, ground - 0.14, 0.2, 0.13, gTrim, 1.0);
		if (kind < 0.5) {
			// Fine bands link the sills, or part the storeys, or both.
			float sills = ground + floorAt(storeyAt(v - ground - vPane.z + 1.2)) + vPane.z - 0.13;
			float floors = ground + floorAt(storeyAt(v - ground + 1.2)) - 0.1;
			if (house.x > 0.45) ledge(v, sills, 0.11, 0.07, gTrim, step(ground, v));
			if (house.y > 0.25) ledge(v, floors, 0.29, 0.18, gTrim, step(ground + 0.5, floors));
		}
	} else if (kind < 2.5 && storeys > 0.5 && house.y > 0.55)
		ledge(v, ground - 0.1, 0.09, 0.05, mix(fTone, gTrim, 0.6), 1.0);
	if (kind < 2.5 && !shop) plinth(u, v, house);
	if (kind < 2.5 && high > 6.0) ledge(v, high - 0.4, 0.4, 0.1, mix(fTone, gTrim, 0.7), 1.0);
}

void front() {
	float u = vAt.x, v = vAt.y;
	float kind = vKind.x, seed = floor(vKind.y * 255.0 + 0.5);
	int flags = int(vKind.w + 0.5);
	bool shop = (flags & 1) != 0 && v < vRows.z;
	vec4 number_ = vec4(0.0);
	bool street = (flags & 2) != 0, work = (flags & 4) != 0 || (kind > 2.5 && kind < 4.5);
	vec3 house = dice(seed, 1.0, 5.0);
	vec3 plain = fTone;
	rhythm(seed);
	// Many a rich house wears one paint from top to bottom, its mouldings too: only their shade shows.
	gTrim = kind < 0.5 && gJoin.z < 0.62 ? fTone * 1.06 + 0.01
		: house.z < 0.7 ? mix(fTone, vec3(0.72, 0.68, 0.6), 0.62) : fTone * 0.8;
	float blur = max(fPx.x / (vSize.w * 0.3), fPx.y / (vRows.w * 0.3));
	float k = smoothstep(0.55, 1.25, blur);
	weather(u, v, vSize.y, house);
	plain = fTone;
	if (k < 1.0) {
		if (kind > 4.5 && kind < 5.5) bricks(u, v);
		else if (kind > 5.5 && kind < 6.5) joints(u, v, 1.15, 0.52, 0.22);
		else if (kind > 2.5 && kind < 3.5) {
			joints(u - vSize.z, v - vRows.z, vSize.w * 0.5, vRows.w * 0.5, 0.3);
		} else if (kind > 3.5 && kind < 4.5) {
			float slab = band(mod(v - vRows.z, vRows.w), -1.0, vPane.z - 0.05, fPx.y);
			fGlass = 0.5 * slab;
			fRough = 0.2;
		}
		ornament(u, v, seed, house, shop);
		if (vRows.x > 0.5) windows(u, v, seed, house, street, shop, work);
		if (vSize.x > 7.0 && kind < 2.5 && !shop) pipe(u, house);
	}
	if (street && k < 0.5 && kind < 5.5 && (flags & 16) == 0) {
		// The number of the house in blue enamel, on the last pier or beside the door.
		float by = shop && gateWide() > 0.0 ? 1.2 + 0.87 : 0.3;
		vec2 p = vec2(house.y < 0.5 && by > 1.0 ? u - by : u - vSize.x + by, v - (by > 1.0 ? 2.05 : 2.45));
		float on = box(p, vec2(0.14, 0.11)) * step(4.0, vSize.x);
		float which = floor(fract(house.y * 7.3 + house.x * 3.1) * 15.99);
		vec4 plate = paper(p + vec2(0.15 - 0.3 * mod(which, 2.0), 0.15 - 0.3 * mod(floor(which / 2.0), 2.0)), 12.0 + floor(which / 4.0), 0.6);
		number_ = vec4(plate.rgb, on * plate.a);
	}
	if (k > 0.0) farFront(u, v, plain, k, work, vKind.z);
	if (shop) {
		if (k < 1.0) {
			fTone = plain;
			if (kind < 0.5) joints(u, v, 1.05, 0.42, 0.34);
			if (kind < 2.5) plinth(u, v, house);
			shops(u, v, vSize.x, vRows.z, seed, house);
		}
		if (k > 0.0) shopsFar(v, vRows.z, k, plain);
	}
	fTone = mix(fTone, number_.rgb, number_.a);
	fRough = mix(fRough, 0.25, number_.a);
}
`;
