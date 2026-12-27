// The rows and columns of a front, number for number as rhythm.ts lays them out for the mouldings.
export const RHYTHM = /* glsl */ `
/** Heights of the first floor, of those between and of the last; how high the last one's windows. */
vec3 gRise;
float gCrown = 1.0, gBeat = 0.0, gStairs = -1.0;
/** Wooden shutters folded back beside every window. */
bool gShutters = false;
/** To which side the other window of a pair stands, or 0: one hood lies over both. */
float gPair = 0.0;
/** What the joiner did here: chances of the whole house, and of one tenant's rooms. */
vec3 gJoin, gFlat;

void rhythm(float seed) {
	float kind = vKind.x, n = vRows.x, storeys = vRows.y, storey = vRows.w;
	gRise = vec3(storey);
	gJoin = dice(seed, 6.0, 21.0);
	if (kind > 2.5) return;
	vec3 a = dice(seed, 3.0, 11.0), b = dice(seed, 4.0, 12.0);
	if (storeys > 2.5) {
		float low = min(storey, 2.6);
		float top = max(storey * (1.0 - (kind < 1.5 ? 0.26 : 0.1) * a.y), low);
		float tall = kind < 0.5 ? 0.05 + 0.13 * a.x : kind < 1.5 ? 0.12 * a.x : 0.0;
		float first = min(storey * (1.0 + tall), storeys * storey - top - low * (storeys - 2.0));
		gRise = vec3(first, (storeys * storey - first - top) / (storeys - 2.0), top);
		if (kind < 1.5 && a.z > 0.45) gCrown = 1.1 - 0.42 * a.z;
	}
	bool old = kind < 1.5;
	if (n > 3.5) gBeat = old
		? (b.x < 0.36 ? 0.0 : b.x < 0.62 ? 1.0 : b.x < 0.82 ? 2.0 : 3.0)
		: (b.x < 0.3 ? 0.0 : b.x < 0.48 ? 1.0 : 4.0);
	else if (n > 2.5) gBeat = b.x < 0.4 ? 0.0 : !old ? 4.0 : b.x < 0.75 ? 2.0 : 3.0;
	else if (n > 1.5 && b.x < 0.35) gBeat = 1.0;
	if (kind > 1.5 && n > 4.5 && storeys > 2.5 && b.y < 0.5) gStairs = floor(n * (0.3 + 0.4 * b.z));
	gShutters = kind > 0.5 && storeys < 5.5 && gBeat < 0.5 && gJoin.y > (kind < 1.5 ? 0.62 : 0.8);
}

/** The storey at a height over the ground floor, and the height of a storey's floor over it. */
float storeyAt(float v) {
	float s = vRows.y, all = s * vRows.w;
	if (s < 2.5) return clamp(floor(v / vRows.w) + 1.0, 1.0, max(s, 1.0));
	return v < gRise.x ? 1.0 : v > all - gRise.z ? s : 2.0 + min(floor((v - gRise.x) / gRise.y), s - 3.0);
}
float floorAt(float k) {
	if (k < 1.5) return 0.0;
	return gRise.x + (min(k, vRows.y) - 2.0) * gRise.y + (k > vRows.y + 0.5 ? gRise.z : 0.0);
}

/** 1 for the windows that wear the gables. */
float grand(float c) {
	float n = vRows.x;
	if (gBeat < 0.5 || gBeat > 3.5) return 1.0;
	if (gBeat < 1.5) return 0.0;
	return gBeat < 2.5 ? step(abs(2.0 * c - n + 1.0), 1.5) : step(min(c, n - 1.0 - c), 0.5);
}

/** How far a column's windows stand off their place, and half their width. */
vec2 columnAt(float c) {
	float n = vRows.x, bay = vSize.w, hx = vPane.x;
	float i = min(c, n - 1.0 - c), odd = mod(i, 2.0);
	float most = max(bay * 0.5 - 0.22, hx);
	if (abs(c - gStairs) < 0.5) return vec2(0.0, min(hx * 0.66, most));
	if (gBeat > 0.5 && gBeat < 1.5) {
		float off = max(min(0.17 * bay, bay * 0.5 - hx - 0.17), 0.0);
		return vec2(-off * sign(2.0 * c - n + 1.0) * (odd > 0.5 ? -1.0 : 1.0), hx);
	}
	float wide = gBeat < 0.5 ? 1.0 : gBeat < 3.5 ? (grand(c) > 0.5 ? 1.34 : 0.94) : (odd > 0.5 ? 0.68 : 1.32);
	return vec2(0.0, min(hx * wide, most));
}

/** How high the shell over a window of the best floor may be, or 0, as shellOf in rhythm.ts. */
float shellHigh(float hy) {
	float room = gRise.x - vPane.z - 2.0 * hy - 0.42;
	return gJoin.x > 0.5 && room >= 0.25 ? min(room, 0.62) : 0.0;
}

/** Whether a flat pillar stands on the left of column c, as pillarsOf in rhythm.ts: both windows leave it room. */
bool pillarAt(float c) {
	float half_ = vSize.w * 0.5, at = vSize.z + c * vSize.w;
	if (at <= 0.3 || at >= vSize.x - 0.3) return false;
	vec2 left = columnAt(c - 1.0), right = columnAt(c);
	if (c > 0.5 && half_ - left.x - left.y < 0.44) return false;
	return c > vRows.x - 0.5 || half_ + right.x - right.y >= 0.44;
}

/** Chances of one window; rooms of one tenant lie side by side and share their lamp and cloth. */
vec3 roomOf(float seed, float c, float k) {
	vec3 d = dice(seed + c, k + 40.0, seed * 0.035);
	vec3 first = dice(seed, k, 31.0);
	gFlat = dice(seed + floor((c + floor(first.x * 3.0)) / (first.y < 0.5 ? 2.0 : 3.0)), k + 140.0, 5.0);
	if (d.x < 0.6) d.z = gFlat.z;
	return d;
}
`;
