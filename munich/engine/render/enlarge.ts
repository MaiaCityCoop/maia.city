// One drawn picture between its pixels, for a screen that has more of them than were drawn. Mixing
// the four nearest, as a browser does, turns the edge of a roof into a soft flight of stairs. Here
// each new pixel first asks which way the light changes around it. Along an edge it gathers far and
// wide, which takes the stairs out; across it only what is close counts, and what lies further off a
// little less than nothing, which keeps it sharp.
//
// It knows this one picture and nothing of the last. So it is for the places where the gathering
// (gather/) knows little of the last either: whoever moves, and where they have just been. Its twelve
// looks are spent there only.
//
// Every number comes from pictures of the small city against the same views drawn with sixteen times
// the looks at twice the size (market, roofs, shops, a street at night).
import { glsl } from './quad';

/** The pixels looked at, counted from the one up left of the place: the four around it, and the
 * eight that touch those. */
export const TAPS = [
	[0, -1],
	[1, -1],
	[-1, 0],
	[0, 0],
	[1, 0],
	[2, 0],
	[-1, 1],
	[0, 1],
	[1, 1],
	[2, 1],
	[0, 2],
	[1, 2]
] as const;
const FOUR = [
	[0, 0],
	[1, 0],
	[0, 1],
	[1, 1]
] as const;
const tap = (x: number, y: number) => TAPS.findIndex(([i, j]) => i === x && j === y);

const LOOK = {
	/** How soon a pixel counts less than nothing: at 1 from one pixel away. More is sharper. */
	keen: 1.22,
	/** In leaves and gravel, where light and dark have no direction, it is less keen. */
	calm: 0.75,
	/** On a clean edge: how long a step along it counts, and how long one across. */
	along: 0.4,
	across: 0.87,
	/** Changes of light smaller than this have no direction worth following. */
	faint: 9e-4
};

/** How much each of the twelve counts, from their brightness `y` and the place between the four.
 * Plain numbers only: the gate runs these very lines (gates/enlarge.test.ts). */
export const WEIGH = /* glsl */ `
void weigh(float fx, float fy, float y[12], out float w[12]) {
	// How much the light changes sideways, upwards and slantwise around the place: squares, so that
	// the two sides of a wire or a letter's stroke do not cancel each other out.
	float xx = 0.0, yy = 0.0, xy = 0.0, gx, gy, near;
	${FOUR.map(
		([i, j]) => `
	near = ${i ? 'fx' : '(1.0 - fx)'} * ${j ? 'fy' : '(1.0 - fy)'};
	gx = y[${tap(i + 1, j)}] - y[${tap(i - 1, j)}];
	gy = y[${tap(i, j + 1)}] - y[${tap(i, j - 1)}];
	xx += near * gx * gx;
	yy += near * gy * gy;
	xy += near * gx * gy;`
	).join('')}
	// Twice the angle at which it changes most, as a cosine and a sine; and how clear that is, 0 to 1.
	float turn = xx - yy, lean = 2.0 * xy;
	float size = sqrt(turn * turn + lean * lean);
	float clear = size / (xx + yy + ${glsl(LOOK.faint)});
	turn /= max(size, 1e-9);
	lean /= max(size, 1e-9);
	float along = mix(1.0, ${glsl(LOOK.along)}, clear), across = mix(1.0, ${glsl(LOOK.across)}, clear);
	// The square of a pixel's distance, with a step along the edge and one across of these lengths.
	float mean = 0.5 * (across * across + along * along), more = 0.5 * (across * across - along * along);
	float px = mean + more * turn, py = mean - more * turn, slant = 2.0 * more * lean;
	float high = max(max(y[3], y[4]), max(y[7], y[8])), low = min(min(y[3], y[4]), min(y[7], y[8]));
	float keen = ${glsl(LOOK.keen)} - ${glsl(LOOK.calm)} * (high - low) * (1.0 - clear);
	float dx, dy, far, bell;
	${TAPS.map(
		([i, j], k) => `
	dx = ${glsl(i)} - fx;
	dy = ${glsl(j)} - fy;
	far = px * dx * dx + py * dy * dy + slant * dx * dy;
	bell = max(1.0 - 0.25 * far, 0.0);
	bell *= bell;
	w[${k}] = (1.0 - keen * far) * bell * bell;`
	).join('')}
}`;

/** A picture between its pixels, `at` counted in them from its corner. */
export const ENLARGED = /* glsl */ `
${WEIGH}
vec3 enlarged(sampler2D from, vec2 at) {
	ivec2 last = textureSize(from, 0) - 1, p = ivec2(floor(at - 0.5));
	vec2 f = at - 0.5 - vec2(p);
	vec3 t[12];
	float y[12], w[12];
	${TAPS.map(
		([i, j], k) =>
			`t[${k}] = texelFetch(from, clamp(p + ivec2(${i}, ${j}), ivec2(0), last), 0).rgb; y[${k}] = dot(t[${k}], vec3(0.299, 0.587, 0.114));`
	).join('\n\t')}
	weigh(f.x, f.y, y, w);
	vec3 sum = vec3(0.0);
	float all = 0.0;
	for (int i = 0; i < 12; i++) { sum += t[i] * w[i]; all += w[i]; }
	// Never lighter or darker than the four around it: no rim along a roof, no glitter in leaves.
	vec3 low = min(min(t[3], t[4]), min(t[7], t[8])), high = max(max(t[3], t[4]), max(t[7], t[8]));
	return clamp(sum / all, low, high);
}`;
