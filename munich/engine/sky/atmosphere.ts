// How sunlight turns into a sky. Air scatters blue, haze scatters white, ozone eats a little orange
// (Rayleigh, Mie, Chappuis), and light that was scattered once is scattered again. The method is
// Sebastien Hillaire's (EGSR 2020): two small tables made once here, a sky drawn from them on the
// graphics card. The same sums run here in plain numbers, so gates can hold the sky to the truth.

export type Rgb = [number, number, number];

const EARTH = 6360e3;
const TOP = 6460e3;
/** Munich lies 520 m above the sea; the sky is computed for eyes just above its roofs. */
export const HOME = 560;

export const AIR = {
	earth: EARTH,
	top: TOP,
	rayleigh: [5.802e-6, 13.558e-6, 33.1e-6] as Rgb,
	rayleighHeight: 8000,
	/** Haze of a good day in the Alpine foreland: you see some 80 km. */
	mie: 2.7e-5,
	mieLoss: 3.0e-5,
	mieHeight: 1200,
	mieG: 0.78,
	/** A third more than the yearly mean, for a blue hour that is blue and not violet. */
	ozone: [0.95e-6, 2.6e-6, 0.12e-6] as Rgb,
	ground: 0.25
} as const;

/** Half the sun's width, in radians. */
const SUN_HALF = 0.00465;

export const T_SIZE = [128, 48] as const;
export const M_SIZE = [32, 16] as const;

const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};

type Tables = { through: Float32Array; again: Float32Array };
let tables: Tables | undefined;

/** Scattering (Rayleigh, haze) and loss per metre at a height, into `out` as r r r, m, l l l. */
function mediumAt(height: number, out: Float64Array): void {
	const thin = Math.exp(-height / AIR.rayleighHeight);
	const haze = Math.exp(-height / AIR.mieHeight);
	const ozone = Math.max(0, 1 - Math.abs(height - 25000) / 15000);
	for (let c = 0; c < 3; c++) {
		out[c] = AIR.rayleigh[c]! * thin;
		out[4 + c] = AIR.rayleigh[c]! * thin + AIR.mieLoss * haze + AIR.ozone[c]! * ozone;
	}
	out[3] = AIR.mie * haze;
}

/** Metres to the top of the air, or to the ground if the ray meets it first. */
function reachOf(r: number, mu: number): number {
	const ground = r * r * (mu * mu - 1) + EARTH * EARTH;
	if (mu < 0 && ground >= 0) return -r * mu - Math.sqrt(ground);
	return -r * mu + Math.sqrt(Math.max(r * r * (mu * mu - 1) + TOP * TOP, 0));
}

function buildThrough(): Float32Array {
	const [w, h] = T_SIZE;
	const out = new Float32Array(w * h * 4);
	const m = new Float64Array(7);
	const deep = Math.sqrt(TOP * TOP - EARTH * EARTH);
	for (let j = 0; j < h; j++) {
		const rho = (deep * j) / (h - 1);
		const r = Math.sqrt(rho * rho + EARTH * EARTH);
		for (let i = 0; i < w; i++) {
			const least = TOP - r;
			const d = least + (i / (w - 1)) * (rho + deep - least);
			const mu = d === 0 ? 1 : clamp(((TOP * TOP - r * r - d * d) / (2 * r * d) + 1) / 2) * 2 - 1;
			const loss = [0, 0, 0];
			const steps = 40;
			for (let s = 0; s < steps; s++) {
				const t = (d * (s + 0.5)) / steps;
				mediumAt(Math.max(Math.sqrt(t * t + 2 * r * mu * t + r * r) - EARTH, 0), m);
				for (let c = 0; c < 3; c++) loss[c]! += (m[4 + c]! * d) / steps;
			}
			for (let c = 0; c < 3; c++) out[(j * w + i) * 4 + c] = Math.exp(-loss[c]!);
			out[(j * w + i) * 4 + 3] = 1;
		}
	}
	return out;
}

function read(table: Float32Array, w: number, h: number, u: number, v: number, out: Rgb): void {
	const x = clamp(u) * (w - 1);
	const y = clamp(v) * (h - 1);
	const i = Math.min(Math.floor(x), w - 2);
	const j = Math.min(Math.floor(y), h - 2);
	const [fx, fy] = [x - i, y - j];
	const at = (j * w + i) * 4;
	for (let c = 0; c < 3; c++)
		out[c] =
			(table[at + c]! * (1 - fx) + table[at + 4 + c]! * fx) * (1 - fy) +
			(table[at + w * 4 + c]! * (1 - fx) + table[at + w * 4 + 4 + c]! * fx) * fy;
}

/** What is left of sunlight at a height, for the cosine of the sun's angle from the zenith. */
function throughAir(through: Float32Array, r: number, mu: number, out: Rgb): void {
	const deep = Math.sqrt(TOP * TOP - EARTH * EARTH);
	const rho = Math.sqrt(Math.max(r * r - EARTH * EARTH, 0));
	const d = Math.max(-r * mu + Math.sqrt(Math.max(r * r * (mu * mu - 1) + TOP * TOP, 0)), 0);
	const least = TOP - r;
	read(through, ...T_SIZE, (d - least) / Math.max(rho + deep - least, 1), rho / deep, out);
	const edge = -Math.sqrt(Math.max(1 - (EARTH / r) ** 2, 0));
	const seen = smooth(-SUN_HALF, SUN_HALF, mu - edge);
	for (let c = 0; c < 3; c++) out[c]! *= seen;
}

const phaseR = (cos: number) => (3 / (16 * Math.PI)) * (1 + cos * cos);
export function phaseM(cos: number, g: number = AIR.mieG): number {
	const g2 = g * g;
	return (
		(3 / (8 * Math.PI)) *
		(((1 - g2) * (1 + cos * cos)) / ((2 + g2) * (1 + g2 - 2 * g * cos) ** 1.5))
	);
}

/** Light scattered many times, for a sun height and a height in the air. */
function buildAgain(through: Float32Array): Float32Array {
	const [w, h] = M_SIZE;
	const out = new Float32Array(w * h * 4);
	const m = new Float64Array(7);
	const sun: Rgb = [0, 0, 0];
	const dirs = 32;
	const steps = 12;
	for (let j = 0; j < h; j++)
		for (let i = 0; i < w; i++) {
			const r = EARTH + 10 + (TOP - EARTH - 20) * (j / (h - 1)) ** 2;
			const muSun = (i / (w - 1)) * 2 - 1;
			const first = [0, 0, 0];
			const back = [0, 0, 0];
			for (let k = 0; k < dirs; k++) {
				const y = 1 - (2 * (k + 0.5)) / dirs;
				const flat = Math.sqrt(1 - y * y) * Math.cos(k * 2.399963);
				const far = reachOf(r, y);
				const seen = [1, 1, 1];
				for (let s = 0; s < steps; s++) {
					const t = (far * (s + 0.5)) / steps;
					const here = Math.sqrt(t * t + 2 * r * y * t + r * r);
					mediumAt(Math.max(here - EARTH, 0), m);
					const cos = (r * muSun + t * (flat * Math.sqrt(1 - muSun * muSun) + y * muSun)) / here;
					throughAir(through, here, cos, sun);
					for (let c = 0; c < 3; c++) {
						const kept = Math.exp((-m[4 + c]! * far) / steps);
						const part = ((m[c]! + m[3]!) / Math.max(m[4 + c]!, 1e-12)) * (1 - kept) * seen[c]!;
						first[c]! += (part * sun[c]!) / (4 * Math.PI);
						back[c]! += part;
						seen[c]! *= kept;
					}
				}
				if (y < 0 && r * r * (y * y - 1) + EARTH * EARTH >= 0) {
					throughAir(through, EARTH + 1, muSun, sun);
					for (let c = 0; c < 3; c++)
						first[c]! += (seen[c]! * sun[c]! * Math.max(muSun, 0) * AIR.ground) / Math.PI;
				}
			}
			for (let c = 0; c < 3; c++)
				out[(j * w + i) * 4 + c] = first[c]! / dirs / (1 - Math.min(back[c]! / dirs, 0.98));
			out[(j * w + i) * 4 + 3] = 1;
		}
	return out;
}

export function airTables(): Tables {
	if (tables) return tables;
	const through = buildThrough();
	tables = { through, again: buildAgain(through) };
	return tables;
}

/** Sunlight that reaches a height above the sea, of 1 above the air. `sine` of its altitude. */
export function sunThrough(height: number, sine: number, out: Rgb): Rgb {
	throughAir(airTables().through, EARTH + height, sine, out);
	return out;
}

/** The clear sky's radiance in a direction, for sunlight of 1 above the air. */
export function skyRadiance(dir: Rgb, sunDir: Rgb, out: Rgb, steps = 24): Rgb {
	const { through, again } = airTables();
	const r = EARTH + HOME;
	const far = reachOf(r, dir[1]);
	const m = new Float64Array(7);
	const sun: Rgb = [0, 0, 0];
	const more: Rgb = [0, 0, 0];
	const seen = [1, 1, 1];
	const cos = dir[0] * sunDir[0] + dir[1] * sunDir[1] + dir[2] * sunDir[2];
	const [pr, pm] = [phaseR(cos), phaseM(cos)];
	out[0] = out[1] = out[2] = 0;
	let from = 0;
	for (let s = 1; s <= steps; s++) {
		const to = far * (s / steps) ** 2;
		const t = (from + to) / 2;
		const length = to - from;
		from = to;
		const here = Math.sqrt(t * t + 2 * r * dir[1] * t + r * r);
		mediumAt(Math.max(here - EARTH, 0), m);
		const mu = (r * sunDir[1] + t * cos) / here;
		throughAir(through, here, mu, sun);
		const up = Math.sqrt(clamp((here - EARTH - 10) / (TOP - EARTH - 20)));
		read(again, ...M_SIZE, (mu + 1) / 2, up, more);
		for (let c = 0; c < 3; c++) {
			const kept = Math.exp(-m[4 + c]! * length);
			const light = (m[c]! * pr + m[3]! * pm) * sun[c]! + (m[c]! + m[3]!) * more[c]!;
			out[c]! += (seen[c]! * light * (1 - kept)) / Math.max(m[4 + c]!, 1e-12);
			seen[c]! *= kept;
		}
	}
	return out;
}
