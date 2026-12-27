// For the shader of the city's ground: where the stadium has laid its own, the city's makes room.
// Two grounds two centimetres apart would flicker into each other from a few hundred metres on.
import { OUTLINE } from './build/outline';
import { CENTRE, TURN } from './plan/frame';

/** 1 as long as the stadium's ground is there to be seen. */
export const stadiumSeam = { uStadiumThere: { value: 0 } };

const f = (v: number) => v.toFixed(4);
const [C, S] = [f(Math.cos(TURN)), f(Math.sin(TURN))];
const MANY = OUTLINE.length;

export const STADIUM_SEAM_GLSL = /* glsl */ `
uniform float uStadiumThere;
const vec2 STADIUM_RIM[${MANY}] = vec2[${MANY}](${OUTLINE.map(([x, z]) => `vec2(${f(x)}, ${f(z)})`).join(', ')});
bool atStadium(vec2 city) {
	vec2 off = city - vec2(${f(CENTRE[0])}, ${f(CENTRE[1])});
	if (uStadiumThere < 0.5 || dot(off, off) > 19600.0) return false;
	vec2 at = vec2(off.x * ${C} + off.y * ${S}, off.y * ${C} - off.x * ${S});
	bool inner = false;
	for (int i = 0, j = ${MANY - 1}; i < ${MANY}; j = i++) {
		vec2 a = STADIUM_RIM[i];
		vec2 b = STADIUM_RIM[j];
		if ((a.y > at.y) != (b.y > at.y) && at.x < (b.x - a.x) * (at.y - a.y) / (b.y - a.y) + a.x)
			inner = !inner;
	}
	return inner;
}
`;
