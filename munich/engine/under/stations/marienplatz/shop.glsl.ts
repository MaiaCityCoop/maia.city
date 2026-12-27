// What one sees through a shop's window: a lit room behind the glass, found by following the eye's
// ray to its back wall, floor and sides. Nothing of it is built, so forty windows cost one call.
import { NOISE } from '../finish.glsl';

/** Metres: depth and height of the room behind, and from one kind of shop to the next. */
export const [DEEP, HIGH, WIDE] = [3.4, 2.62, 7.5];

export const SHOP_HEAD = /* glsl */ `
${NOISE}
/** Goods on boards: rows of things, each with its own size, shape and colour, dark gaps between.
 * 0 bread, 1 flowers, 2 papers, 3 fruit, 4 keys and shoes. */
vec3 goods(vec2 at, float kind, float blur) {
	bool bread = kind < 0.5, flower = kind > 0.5 && kind < 1.5, paper = kind > 1.5 && kind < 2.5;
	bool fruit = kind > 2.5 && kind < 3.5, soft3 = bread || flower || fruit;
	float board = fruit ? 0.42 : bread ? 0.38 : flower ? 0.52 : 0.31;
	float row = floor(at.y / board), high = fract(at.y / board) * board;
	// A few things of the same kind stand side by side, then the next kind begins.
	float size = bread ? 0.17 : flower ? 0.13 : fruit ? 0.085 : paper ? 0.21 : 0.12;
	float across = at.x / size + dice(vec2(row, kind)) * 7.0;
	float one = floor(across), sort = floor(one / (fruit ? 7.0 : flower ? 3.0 : paper ? 1.0 : 4.0));
	vec3 luck = vec3(dice(vec2(sort, row)), dice(vec2(sort + 31.0, row)), dice(vec2(sort, row + 57.0)));
	float own = dice(vec2(one, row + 9.0));
	vec3 tint = bread ? mix(vec3(0.36, 0.17, 0.06), vec3(0.62, 0.39, 0.16), luck.x)
		: flower ? mix(mix(vec3(0.6, 0.06, 0.12), vec3(0.75, 0.7, 0.62), luck.y), mix(vec3(0.7, 0.42, 0.05), vec3(0.4, 0.12, 0.42), luck.z), step(0.5, luck.x))
		: fruit ? mix(mix(vec3(0.5, 0.1, 0.04), vec3(0.62, 0.36, 0.05), luck.y), mix(vec3(0.16, 0.27, 0.05), vec3(0.6, 0.52, 0.1), luck.z), step(0.5, luck.x))
		: paper ? mix(vec3(0.62, 0.6, 0.55), vec3(luck.x, luck.y * 0.7, luck.z) * 0.8, 0.62)
		: mix(vec3(0.05, 0.045, 0.04), vec3(0.3, 0.2, 0.12), luck.x);
	tint *= 0.75 + 0.5 * own;
	vec2 in01 = vec2((fract(across) - 0.5) * size, high);
	float tall = (fruit ? 0.13 : bread ? 0.12 : flower ? 0.4 : paper ? 0.27 : 0.12) * (0.88 + 0.14 * own);
	float edge = soft3 ? length(vec2(in01.x / (size * 0.54), (high - tall * 0.42) / (tall * 0.6))) - 1.0
		: max(abs(in01.x) - size * 0.46, high - tall) / size * 2.0;
	float soft = max(blur / size * 2.0, 0.02);
	float here = smoothstep(soft, -soft, edge);
	float turned = paper ? 1.0 : 1.0 - 0.45 * smoothstep(0.1, 0.5, abs(in01.x) / size);
	float lit = turned * (0.55 + 0.6 * smoothstep(0.0, tall, high));
	// Stalks in their buckets, and a picture under the title of every paper.
	if (flower) {
		float leaf = dice(floor(vec2(at.x, high) * 45.0));
		tint = high < 0.14 ? vec3(0.12, 0.13, 0.13) : mix(tint, vec3(0.05, 0.13, 0.03), step(leaf, high < 0.24 ? 0.85 : 0.35));
	}
	if (paper && blur < 0.04) {
		vec2 page = vec2(in01.x / size + 0.5, high / tall);
		if (page.y > 0.78 && page.y < 0.92 && abs(page.x - 0.5) < 0.38) tint = vec3(0.85, 0.84, 0.8) * step(0.35, own) + 0.02;
		else if (page.y < 0.62) tint *= 0.4 + 1.1 * cloudy(page * 4.0 + luck.xy * 40.0);
	}
	float deep = smoothstep(0.0, board * 0.8, high);
	vec3 seen = mix(vec3(0.16, 0.145, 0.12) * (1.0 - 0.6 * deep), tint * lit, here);
	// The board, its front edge pale, a price tag under every kind.
	float front = smoothstep(blur, -blur, abs(high - board + 0.016) - 0.014);
	float tag = step(abs(fract(across / 4.0) - 0.5) * 4.0 * size, 0.035);
	return mix(seen, mix(vec3(0.5, 0.47, 0.41), vec3(0.85), tag), front);
}
/** The room behind the pane at \`at\`, with its lamps' light in it. */
vec3 shopSeen(vec3 at, vec3 way, vec3 n) {
	vec3 u = vec3(n.z, 0.0, -n.x);
	float along = dot(at, u);
	vec3 d = vec3(dot(way, u), way.y, max(-dot(way, n), 0.02));
	float unit = floor(along / ${WIDE.toFixed(1)});
	// The same sum as kindOf() below, so that the name over the window is that of the goods.
	float kind = mod(unit * 2.0 + floor(dot(at, n) * 0.2), 5.0);
	float x = fract(along / ${WIDE.toFixed(1)}) * ${WIDE.toFixed(1)};
	vec3 far = vec3((d.x > 0.0 ? ${WIDE.toFixed(1)} - x : -x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x),
		(d.y > 0.0 ? ${HIGH.toFixed(2)} - at.y : -at.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y), ${DEEP.toFixed(1)} / d.z);
	float t = min(far.x, min(far.y, far.z));
	vec3 p = vec3(x, at.y, 0.0) + d * t;
	float blur = 0.004 + 0.0016 * length(at - uRoomEye) + 0.002 * t;
	vec3 warm = kind < 0.5 || kind > 2.5 ? vec3(1.0, 0.86, 0.66) : vec3(1.0, 0.95, 0.86);
	vec3 seen;
	if (t == far.y) {
		if (d.y > 0.0) {
			vec2 lamp = abs(fract(p.xz / vec2(1.25, 1.1)) - 0.5) * vec2(1.25, 1.1);
			seen = vec3(0.6) + 5.0 * smoothstep(0.07 + blur, 0.05 - blur, length(lamp));
		} else seen = vec3(0.4, 0.36, 0.3) * (0.8 + 0.2 * dice(floor(p.xz / 0.4))) * (0.55 + 0.45 * p.z / ${DEEP.toFixed(1)});
	} else if (p.y > 2.12) seen = vec3(0.7, 0.68, 0.62);
	else seen = goods(vec2(t == far.x ? p.z : p.x, p.y), kind, blur);
	// The counter in front of the shelves: a front of boards or steel, a glass case on it, a till.
	float c = 1.5 / d.z;
	vec3 q = vec3(x, at.y, 0.0) + d * c;
	if (c < t && q.y < 1.22 && q.x > 0.7 && q.x < ${(WIDE - 1.7).toFixed(1)}) {
		bool wood = kind < 0.5 || kind > 2.5;
		float seam = smoothstep(0.006 + blur, 0.0, abs(fract(q.x / 0.62) - 0.5) * 0.62);
		vec3 front = (wood ? vec3(0.2, 0.115, 0.06) * (0.8 + 0.35 * cloudy(q.xy * vec2(3.0, 40.0))) : vec3(0.22, 0.23, 0.24))
			* (0.55 + 0.45 * smoothstep(0.0, 0.8, q.y)) * (1.0 - 0.6 * seam) * (q.y < 0.1 ? 0.25 : 1.0);
		if (q.y < 0.86) seen = front;
		else if (q.y < 0.9) seen = vec3(0.5, 0.48, 0.44);
		else if (q.x > ${(WIDE - 2.5).toFixed(1)}) seen = q.y < 1.16 && abs(q.x - ${(WIDE - 2.1).toFixed(1)}) < 0.2 ? vec3(0.035, 0.037, 0.04) : seen;
		else {
			seen = mix(goods(vec2(q.x * 1.1, q.y - 0.9), kind, blur) * 1.3, seen, 0.22);
			seen += 0.35 * smoothstep(0.008 + blur, 0.0, abs(q.y - 1.21));
		}
	}
	// Lamps under the ceiling light the shelves from above, and the corners stay darker.
	return seen * warm * (0.62 + 0.5 * smoothstep(0.0, 2.2, p.y)) * (0.75 + 0.25 * smoothstep(0.0, 0.5, min(p.x, ${WIDE.toFixed(1)} - p.x)));
}
`;

export const SHOP = /* glsl */ `
	vec3 shopFace = normalize(uTurnRoom * inverseTransformDirection(normal, viewMatrix));
	shine = shopSeen(vRoom, normalize(vRoom - uRoomEye), shopFace) * 74.0;`;

/** What the shop number `unit` along a wall sells; `off` is the wall's own distance from the middle. */
export const kindOf = (unit: number, off: number): number =>
	(((unit * 2 + Math.floor(off * 0.2)) % 5) + 5) % 5;
