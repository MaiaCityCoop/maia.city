// The one question about water: what is under me here, at this second? Whoever floats, surfs, swims
// or wades asks waterAt() and nothing else. It is a function of place and time, so a film and a
// ride see the same river, and it allocates nothing: the answer is written into an object the
// caller keeps.
//
//   const here = still();                      // once, by whoever asks
//   if (waterAt(x, z, time, here)) boat.y = here.level;

/** Metres and metres a second, in the city's frame: x east, y up, z south. */
export type Water = {
	/** Height of the surface right now, waves included; the same zero as height(x, z). */
	level: number;
	/** From the surface down to the bed. A person stands in less than about 1.2. */
	depth: number;
	/** Where the water runs and how fast. */
	flowX: number;
	flowZ: number;
	/** The surface's normal, length 1. */
	up: [number, number, number];
};

/** Null on land. Without `out` the answer goes into one shared object, good until the next call. */
export type WaterAt = (x: number, z: number, time: number, out?: Water) => Water | null;

/** A fresh answer to be filled in, for whoever asks every frame. */
export const still = (): Water => ({ level: 0, depth: 0, flowX: 0, flowZ: 0, up: [0, 1, 0] });

const shared = still();

/** What the baked rivers and lakes answer; until a file is opened, only the two best known. */
let source: WaterAt = sketch;

export const waterAt: WaterAt = (x, z, time, out = shared) => source(x, z, time, out);

/** The water part calls this once its file is open; gates call it with a file of their own. */
export function answer(by: WaterAt | null): void {
	source = by ?? sketch;
}

/** The lake as an ellipse and the Eisbach's first 200 metres below its bridge, level and plain. */
function sketch(x: number, z: number, _time: number, out: Water = shared): Water | null {
	const lake = ((x - 1537) / 152) ** 2 + ((z + 2465) / 295) ** 2;
	const stream = z < -670 && z > -870 && Math.abs(x - 911) < 5;
	if (lake >= 1 && !stream) return null;
	out.level = stream ? (z > -676 ? -11.3 : -12) : -20.5;
	out.depth = stream ? 1.1 : Math.max(2 * (1 - lake), 0.1);
	out.flowX = 0;
	out.flowZ = stream ? -2.4 : 0;
	out.up[0] = 0;
	out.up[1] = 1;
	out.up[2] = 0;
	return out;
}
