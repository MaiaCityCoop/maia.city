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
	vec2 cell = floor(vec2((u - vSize.z) / vSize.w, (v - ground) / storey));
	float one = step(dice(vKind.y * 255.0 + cell.x, cell.y + 40.0, vKind.y * 9.0).z, share);
	float many = smoothstep(0.35, 1.0, max(fPx.x / vSize.w, fPx.y / storey));
	fGlow = mix(fGlow, vec3(1.0, 0.62, 0.3) * on * mix(one, share, many) * uNight * 0.75, k);
}

void windows(float u, float v, float seed, vec3 house, bool street, bool shop, bool work) {
	float kind = vKind.x;
	float n = vRows.x, storeys = vRows.y, ground = vRows.z, storey = vRows.w;
	float c = clamp(floor((u - vSize.z) / vSize.w), 0.0, n - 1.0);
	float k = v < ground ? 0.0 : clamp(floor((v - ground) / storey) + 1.0, 1.0, max(storeys, 1.0));
	if (k > storeys + 0.5 || k < vKind.z - 0.5 || (k < 0.5 && shop)) return;
	float base = k < 0.5 ? 0.0 : ground + (k - 1.0) * storey;
	float high = k < 0.5 ? ground : storey;
	vec2 h = vec2(vPane.x, min(vPane.y, (high - vPane.z - 0.3) * 0.5));
	vec2 p = vec2(u - vSize.z - (c + 0.5) * vSize.w, v - base - vPane.z - h.y);
	vec3 d = dice(seed + c, k + 40.0, seed * 0.035);
	bool entry = k < 0.5 && street && abs(c - floor(house.x * n)) < 0.5 && kind < 3.5;
	if (entry) {
		door(vec2(p.x, v), min(ground - 0.9, 3.1), d, house);
		return;
	}
	float arch = (kind > 5.5 && kind < 6.5) || (kind > 4.5 && kind < 5.5) || (kind < 0.5 && k < 0.5)
		? 1.0 : 0.0;
	if (arch > 0.5) {
		float r = hole(p, h + (kind > 5.5 ? 0.34 : 0.15), arch);
		fTone = mix(fTone, gTrim, r * 0.8);
		ledge(p.y, -h.y - 0.1, 0.1, 0.1, gTrim * 0.94, band(abs(p.x), -1.0, h.x + 0.2, fPx.x) * step(p.y, 0.0));
	} else if (kind < 2.5) surround(p, h, k < 0.5 ? 2.0 : kind, k, c, house);
	vec3 frame = kind > 2.5 && kind < 4.5 ? vec3(0.09, 0.095, 0.1)
		: house.z < 0.1 ? vec3(0.12, 0.07, 0.04) : house.z < 0.17 ? vec3(0.07, 0.11, 0.09) : vec3(0.72, 0.71, 0.67);
	float style = kind < 1.5 ? 0.0 : kind < 2.5 || kind > 6.5 ? 1.0 : 2.0;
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

void ornament(float u, float v, float seed, vec3 house, bool shop) {
	float kind = vKind.x;
	float storeys = vRows.y, ground = vRows.z, storey = vRows.w, len = vSize.x, high = vSize.y;
	if (kind < 0.5) {
		if (v < ground && !shop) joints(u, v, 1.05, 0.42, 0.34);
		// Corner stones, long and short in turn.
		float end = min(u, len - u);
		float long_ = mod(floor(v / 0.36), 2.0) < 0.5 ? 0.62 : 0.42;
		if (house.x < 0.35 && len > 6.0 && v > ground) {
			float on = band(end, -1.0, long_, fPx.x);
			fTone = mix(fTone, gTrim * 0.97, on);
			fTone *= 1.0 - 0.25 * on * bars(v, 0.36, 0.013, fPx.y);
		}
	}
	if (kind < 1.5 && storeys > 0.5) {
		ledge(v, ground - 0.14, 0.2, 0.13, gTrim, 1.0);
		if (kind < 0.5) {
			// Fine bands link the sills, or part the storeys, or both.
			float sills = ground + floor((v - ground - vPane.z + 1.2) / storey) * storey + vPane.z - 0.13;
			float floors = ground + floor((v - ground + 1.2) / storey) * storey - 0.08;
			if (house.x > 0.45) ledge(v, sills, 0.11, 0.07, gTrim, step(ground, sills) * step(sills, ground + storeys * storey));
			if (house.y > 0.5) ledge(v, floors, 0.11, 0.07, gTrim, step(ground + 0.5, floors) * step(floors, ground + (storeys - 0.5) * storey));
		}
	} else if (kind < 2.5 && storeys > 0.5 && house.y > 0.55)
		ledge(v, ground - 0.1, 0.09, 0.05, mix(fTone, gTrim, 0.6), 1.0);
	if (kind < 2.5 && !shop) {
		// A base of dressed stone keeps the splashes off the plaster.
		float top = 0.5 + 0.4 * house.z;
		float on = band(v, -9.0, top, fPx.y);
		fTone = mix(fTone, vec3(0.36, 0.34, 0.3) * (0.92 + 0.16 * texture2D(uGrain, vAt * 0.7).a), on);
		fTone *= 1.0 - 0.3 * on * bars(u, 1.2, 0.01, fPx.x);
		ledge(v, top - 0.07, 0.07, 0.04, vec3(0.4, 0.38, 0.34), 1.0);
	}
	if (kind < 2.5 && high > 6.0) ledge(v, high - 0.4, 0.4, 0.1, mix(fTone, gTrim, 0.7), 1.0);
}

void front() {
	float u = vAt.x, v = vAt.y;
	float kind = vKind.x, seed = vKind.y * 255.0;
	int flags = int(vKind.w + 0.5);
	bool shop = (flags & 1) != 0 && v < vRows.z;
	vec4 number_ = vec4(0.0);
	bool street = (flags & 2) != 0, work = (flags & 4) != 0 || (kind > 2.5 && kind < 4.5);
	vec3 house = dice(seed, 1.0, 5.0);
	vec3 plain = fTone;
	gTrim = house.z < 0.7 ? mix(fTone, vec3(0.72, 0.68, 0.6), 0.62) : fTone * vec3(0.72, 0.7, 0.68);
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
		if (vSize.x > 7.0 && kind < 2.5 && !shop) pipe(u, vSize.y, house);
	}
	if (street && k < 0.5 && kind < 5.5) {
		// The number of the house in blue enamel, on the last pier or beside the door.
		vec2 p = vec2(u - vSize.x + 0.3, v - 2.45);
		float on = box(p, vec2(0.14, 0.11)) * step(4.0, vSize.x);
		float which = floor(house.y * 15.99);
		vec4 plate = paper(p + vec2(0.15 - 0.3 * mod(which, 2.0), 0.15 - 0.3 * mod(floor(which / 2.0), 2.0)), 12.0 + floor(which / 4.0), 0.6);
		number_ = vec4(plate.rgb, on * plate.a);
	}
	if (k > 0.0) farFront(u, v, plain, k, work, vKind.z);
	if (shop) {
		if (k < 1.0) {
			vec3 tone = fTone, glow = fGlow;
			fTone = plain;
			shops(u, v, vSize.x, vRows.z, seed, house);
		}
		if (k > 0.0) shopsFar(v, vRows.z, k);
	}
	fTone = mix(fTone, number_.rgb, number_.a);
	fRough = mix(fRough, 0.25, number_.a);
}
`;
