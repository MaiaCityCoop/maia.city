// Sun and sky through the holes in the pavement. The city's sun shines on every surface; below the
// street it only counts where the way to it leads up through a stairwell. The bake asks the same
// question for the sky, ray by ray.
import type { MeshPhysicalMaterial } from 'three';
import type { RoomKit, V2, V3 } from '../../rooms/contract';
import { tinted } from '../roof';
import type { Built } from './plain';
import { CLEAR, wellFrame } from './shape';

/** One stairwell to the street in the room's metres: its foot, its way up, and its hole. */
export type Opening = {
	foot: V2;
	up: V2;
	/** Metres from the foot at which the hole begins and ends, and half its width. */
	hole: number;
	run: number;
	half: number;
	/** Height of the pavement, and the ceiling's under which the shaft begins. */
	high: number;
	tall: number;
	/** The shaft's roof at the foot, and how it climbs. */
	roof: number;
	slope: number;
};

export function openingsOf({ wells, turn, floor }: Built): Opening[] {
	return wells.up
		.filter((w) => w.to === 'street')
		.map((w) => {
			const { at, up, run, slope, low, high } = wellFrame(w, turn, floor.y);
			return {
				...{ foot: at(0, 0), up, run, high, slope, hole: Math.min(w.hole, run - 1.5) },
				...{ half: w.wide / 2, tall: low + w.closes * slope, roof: low + CLEAR }
			};
		});
}

/** Whether a ray from a place in the room leaves it through this hole; the way points up. */
export function through(o: Opening, [x, y, z]: V3, [dx, dy, dz]: V3): boolean {
	if (dy < 0.01) return false;
	// A head over the pavement sees the whole sky.
	if (y > o.high - 0.05) return true;
	const on = (t: number): V2 => {
		const [a, b] = [x + dx * t - o.foot[0], z + dz * t - o.foot[1]];
		return [a * o.up[0] + b * o.up[1], a * -o.up[1] + b * o.up[0]];
	};
	const [along, aside] = on((o.high - y) / dy);
	if (along < o.hole || along > o.run + 0.4 || Math.abs(aside) > o.half) return false;
	// Lower down the shaft is as narrow, and it begins where the lower ceiling opens.
	const [first, side] = on(Math.max((o.tall - y) / dy, 0));
	return Math.abs(side) < o.half && first < o.run + 0.4;
}

const n = (v: number) => v.toFixed(3);
const code = (list: readonly Opening[]) => /* glsl */ `
float openSky(vec3 at) {
	vec3 way = uSunWay;
	if (way.y < 0.03) return 0.0;
	float sum = 0.0;
	${list
		.map(
			(o) => /* glsl */ `{
		vec2 up = vec2(${n(o.up[0])}, ${n(o.up[1])}), left = vec2(-up.y, up.x);
		vec2 from = at.xz - vec2(${n(o.foot[0])}, ${n(o.foot[1])});
		float far = max(${n(o.high)} - at.y, 0.0) / way.y;
		vec2 top = from + way.xz * far, mid = from + way.xz * max(${n(o.tall)} - at.y, 0.0) / way.y;
		// The sun is a disc: the further up the edge, the softer its shadow.
		float soft = 0.004 + far * 0.0047;
		float along = dot(top, up), aside = max(abs(dot(top, left)), abs(dot(mid, left)));
		sum += smoothstep(-soft, soft, along - ${n(o.hole)}) * smoothstep(-soft, soft, ${n(o.run + 0.4)} - along)
			* smoothstep(-soft, soft, ${n(o.half)} - aside);
	}`
		)
		.join('\n')}
	return min(sum, 1.0);
}
`;

const SHUT = 'vec3 roomSun = uSunCount > 0 ? sunIn(vRoom + roomNormal * 0.01) : vec3(0.0);';

/** Lets the sun through the openings onto a surface of the room. */
function sunny(m: MeshPhysicalMaterial, glsl: string): MeshPhysicalMaterial {
	const before = m.onBeforeCompile;
	const key = m.customProgramCacheKey();
	m.onBeforeCompile = (shader, renderer) => {
		before.call(m, shader, renderer);
		if (!shader.fragmentShader.includes(SHUT)) throw new Error('the rooms have changed their sun');
		shader.fragmentShader = shader.fragmentShader
			.replace('void main() {', `${glsl}\nvoid main() {`)
			.replace(SHUT, 'vec3 roomSun = vec3(openSky(vRoom + roomNormal * 0.01));');
		tinted(shader);
	};
	m.customProgramCacheKey = () => `${key} roof ${glsl}`;
	return m;
}

const LIT_HERE = 'vec3 roomLit = lightAt(vRoom, roomNormal);';
const SEEN_HERE = 'vec3 seenLight = lightAt(vRoom, roomWay);';
/**
 * Light over pi on the walls of a shaft between two floors and at its upper end, in lux; the lamps
 * hang overhead, so a step gets nearly twice as much, as the floor beside it does.
 */
export const IN_SHAFT = 36;
/**
 * The baked light of a floor ends at its ceiling. The stairs that lead on to the next floor belong
 * to it all the same, and up there they stand in the light of a shaft's lamps.
 */
const SHAFT = /* glsl */ `
uniform float uCandles;
vec3 inShaft(vec3 lit, float up) {
	float over = smoothstep(-0.7, 0.4, vRoom.y - uGridMin.y - uGridSize.y * uCell);
	return mix(lit, vec3(uCandles * ${IN_SHAFT.toFixed(1)} * max(1.0 + 0.75 * up, 0.35)), over);
}
`;

function shafted(m: MeshPhysicalMaterial): MeshPhysicalMaterial {
	const before = m.onBeforeCompile;
	const key = m.customProgramCacheKey();
	m.onBeforeCompile = (shader, renderer) => {
		before.call(m, shader, renderer);
		const { fragmentShader: code } = shader;
		if (!code.includes(LIT_HERE)) throw new Error('the rooms have changed their light');
		const own = code.includes('uniform float uCandles;')
			? SHAFT.replace('uniform float uCandles;', '')
			: SHAFT;
		shader.fragmentShader = code
			.replace('void main() {', `${own}\nvoid main() {`)
			.replace(LIT_HERE, `${LIT_HERE} roomLit = inShaft(roomLit, roomNormal.y);`)
			.replace(SEEN_HERE, `${SEEN_HERE} seenLight = inShaft(seenLight, roomWay.y);`);
		tinted(shader);
	};
	m.customProgramCacheKey = () => `${key} roof shaft`;
	return m;
}

/** The same kit; what it paints is also lit by the sun over the stairs, or by a shaft's lamps. */
export function openAir(kit: RoomKit, list: readonly Opening[]): RoomKit {
	if (kit.baking) return kit;
	if (!list.length) return { ...kit, surface: (s) => shafted(kit.surface(s)) };
	const glsl = code(list);
	return { ...kit, surface: (s) => sunny(kit.surface(s), glsl) };
}
