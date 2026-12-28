// The closed skins of hair that lie under all cards near by and are all there is of it further off:
// the volume on the scalp, what hangs from it, and a knot. Their strands are the same painted ones
// as on the cards, laid along the comb, so hair does not change as one walks up to it.
import { LIE, LIES, SHEET, SKIN_OF } from '../measured/hair-comb';
import { EDGE, STRAND } from '../measured/hair-grow';
import { GROUND, LOCKS } from '../measured/hair-locks';
import { COMB } from './comb.glsl';

/** How the ground closes: one strand after the other, the tallest first, and none outside the line. */
const CLOSES = { full: 2.3, least: 1, tall: 1.5, sharp: 1.6, first: 14 } as const;
const between = (x: number) => Math.min(Math.max(x, 0), 1);
/** The same sum as in the shader below, for the gates: `v` as told, `tall` the strand's height. */
export function groundCover(v: number, tall: number): number {
	const t = between((v * 0.03 - EDGE.from) / (EDGE.to - EDGE.from));
	const full = t * t * (3 - 2 * t);
	const { least, sharp, first } = CLOSES;
	const own = between((full * CLOSES.full - least + tall * CLOSES.tall) * sharp);
	return own * between(full * first);
}

/** Rounds of the picture of the ground in one turn of the comb: whole ones, or there is a seam. */
const [ONE, TWO] = [19, 16];
const picture = LOCKS.indexOf('ground');

/** Needs painted() and strandTone() of cards.glsl.ts before it. */
export const UNDER = /* glsl */ `
${COMB}
/** Whether this is a closed skin of hair, and if it was wound or combed on the head or hangs. */
bool isSkin() { return isTuft() && (vCode / ${STRAND.under}) % 2 == 1 && !isBeard(); }
/** How squarely one looks at the surface here, 1 to 0 at the rim (skin.ts fills it). */
float faced = 1.0;
/** On which side of its parting a sheet lies here. */
float sideOf = 1.0;
/** Waves bend the comb itself, so strands, relief and light all follow them. In turns. */
float waved(vec2 at, int lies, float own, float px) {
	if (lies == ${LIES.curls}) return 0.0074 * (1.0 - smoothstep(0.0012, 0.0034, px)) * sin(at.y * 420.0 + 9.0 * cityNoise(vec2(at.y * 30.0 + own, combs(at, 60.0, px).x * 3.0)));
	float wave = combs(vec2(at.x, at.y * 11.0 + own), 30.0, px * 1.8).x * 0.008;
	if (lies != ${LIES.waves} && lies != ${LIES.perm}) return wave;
	// In short hair they are short as well: a set perm.
	float each = lies == ${LIES.waves} ? 0.08 : 0.044, far = lies == ${LIES.waves} ? 0.0065 : 0.0056;
	float turn = 6.2831853 * (at.y / each + 1.1 * combs(vec2(at.x, at.y * 5.0 + own), 16.0, px * 1.8).x);
	return wave + far * (1.0 - smoothstep(0.12, 0.34, px / each)) * sin(turn);
}
/** Where on the comb a place of a closed skin lies: turns, metres, and how deep between two rounds. */
vec3 skinAt(vec3 r, int what, int id) {
	if (what == ${SKIN_OF.knot}) return coilAt(r, id);
	if (what == ${SKIN_OF.volume}) return vec3(strandAt(r, id % ${LIE}), 0.0);
	vec2 from = SHEET_AT[(id % ${SHEET.wavy}) / ${SHEET.kind}];
	return vec3(from.x + (float(id % ${SHEET.kind}) + vLock.x) * from.y, 1.765 - r.y + length(vec2(r.x, max(r.z - 0.045, 0.0))), 0.0);
}
/** The picture of strands along the comb. Two copies take turns, or one would see it come round. */
vec4 strandsAlong(vec2 at, float shorter, float own, float px) {
	vec2 one = vec2(${ONE.toFixed(1)}, shorter * ${(1 / GROUND.tall).toFixed(3)}), two = vec2(${(-TWO).toFixed(1)}, 0.9 * one.y);
	// Where two ways of combing meet the place jumps: the picture must not blur there.
	vec2 most = 9.0 * px * vec2(1.77, 1.0);
	vec2 dx = clamp(vec2(acrossLean.x, dFdx(at.y)), -most, most), dy = clamp(vec2(acrossLean.y, dFdy(at.y)), -most, most);
	float turns = smoothstep(-0.12, 0.12, combs(vec2(at.x, at.y * 22.0 + own), 31.0, 0.0).x);
	return mix(painted(at * one + vSeed * vec2(3.0, 7.0), ${picture}, dx * one, dy * one),
		painted(at * two + vSeed * vec2(5.0, 11.0) + 0.37, ${picture}, dx * two, dy * two), turns);
}
/** The layer under the cards: thin at the line where hair begins, then closed. */
vec3 underPaint(vec3 hair, vec3 r, float px) {
	int what = (vCode / ${STRAND.width}) % 4, id = vCode / ${STRAND.id};
	int lies = what == ${SKIN_OF.volume} ? id / ${LIE} : what == ${SKIN_OF.sheet} && id >= ${SHEET.wavy} ? ${LIES.waves} : ${LIES.long};
	bool isShort = lies == ${LIES.short} || lies == ${LIES.perm};
	float own = floor(vSeed * 97.0) * 3.0;
	vec3 on = skinAt(r, what, id);
	vec2 at = vec2(on.x + (what == ${SKIN_OF.knot} ? 0.0 : waved(on.xy, lies, own, px)), on.y);
	acrossLean = vec2(dFdx(at.x), dFdy(at.x));
	// Once round the head the count begins anew.
	acrossLean -= floor(acrossLean + 0.5);
	vec4 s = strandsAlong(at, isShort ? 1.8 : 1.0, own, px);
	// Strands thinner than a pixel are one even tone, or combed hair would flicker from afar.
	float lean = max(length(acrossLean), 0.5 * px);
	vec4 calm = textureLod(uStrands, vec3(0.5, 0.5, ${picture}.0), 12.0);
	// Curls run every way, so theirs are thinner than a pixel much sooner.
	float fine_ = lies == ${LIES.curls} ? 2.6 : 1.0;
	s = mix(s, vec4(s.r, calm.gba), 0.85 * smoothstep(0.003, 0.009, fine_ * max(px, 0.35 * lean)));
	// Handfuls of strands stand up a little and leave furrows: that is what one sees from across a street.
	float runs_ = isShort ? 3.4 : 1.0;
	vec2 a = combs(vec2(at.x, at.y * 6.0 * runs_ + own), 40.0, lean), b = combs(vec2(at.x, at.y * 9.0 * runs_ + own + 5.0), 117.0, lean);
	if (lies == ${LIES.curls}) a = b = vec2(0.0);
	float pale = smoothstep(0.06, 0.4, hair.g), low = smoothstep(-0.42, 0.1, 0.45 * a.x + 0.5 * b.x);
	float deep = mix(mix(0.68, 0.84, pale), 1.0, low) * (1.0 - mix(0.55, 0.34, pale) * on.z);
	// Where a handful is two or three pixels wide its two sides would be light and dark spots.
	foldLean = (0.0011 * a.y + 0.0005 * b.y) * mix(1.0, 0.65, pale) * (1.0 - 0.75 * smoothstep(0.0022, 0.0055, px)) * acrossLean;
	float metres = vLock.y * 0.03, hangs_ = what == ${SKIN_OF.sheet} ? 1.0 : 0.0;
	// Seen from further off its line is one of handfuls, not of single hairs.
	metres += (0.006 * a.x + 0.005 * b.x) * (isShort ? 1.3 : 0.8) * step(0.0001, metres);
	float full = smoothstep(${EDGE.from.toFixed(4)}, ${EDGE.to.toFixed(4)}, metres);
	covered = clamp((full * ${CLOSES.full.toFixed(1)} - ${CLOSES.least.toFixed(1)} + ${CLOSES.tall.toFixed(1)} * s.b) * ${CLOSES.sharp.toFixed(1)}, 0.0, 1.0)
		* min(full * ${CLOSES.first.toFixed(1)}, 1.0);
	sideOf = sign(on.x);
	// The first strands over the forehead lie along the line where they begin: there it is uneven.
	float ragged = (cityNoise(vec2(at.y * 85.0, own)) + cityNoise(vec2(at.y * 260.0, own + 9.0)) - 1.0) * smoothstep(1.66, 1.7, r.y);
	// What hangs ends in handfuls of their own length, each of them closed to its tips.
	covered = mix(covered, smoothstep(0.22, 0.4, vLock.y + 0.55 * a.x + 0.5 * b.x + 0.5 * (s.b - 0.6) + 0.5 * ragged), hangs_);
	// At the rim one sees sky between strands.
	float open_ = 1.0 - smoothstep(0.02, 0.22, faced);
	covered *= smoothstep(0.0, 1.0, 1.0 - open_ * (0.62 - 0.5 * a.x - 1.1 * b.x - 1.2 * (s.b - 0.6)));
	if (covered < 0.12) discard;
	runs = vLock.zw;
	lets = 0.7 * vShade;
	skyHere = mix(0.35, 1.0, vShade) * mix(0.75, 1.0, deep);
	// Its inside, behind the neck, gets hardly any light.
	if (!gl_FrontFacing) skyHere *= 0.7;
	sleek = lies == ${LIES.curls} ? 0.0 : isShort ? 0.45 : 1.0;
	vec3 c = strandTone(hair, s, 1.0, 0.0) * (1.0 + dot(mix(vec2(0.1, 0.22), vec2(0.04, 0.1), pale), vec2(a.x, b.x)));
	return c * deep * mix(0.5, 1.0, vShade) + 0.004;
}
/** Which way strands run here, from root to tip, for the normal the light is given. */
vec3 strandFrom(vec3 n) {
	int what = (vCode / ${STRAND.width}) % 4;
	if (isSkin() && what != ${SKIN_OF.sheet}) return strandOver(n, what == ${SKIN_OF.volume});
	vec3 level = cross((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, n);
	level /= max(length(level), 1e-4);
	level = runs.x * level + runs.y * cross(n, level);
	return isSkin() ? strandDown(n, level, sideOf) : level;
}
`;
