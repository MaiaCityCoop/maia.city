// The Alps on the southern horizon, as Munich sees them on a clear day: real summits at their real
// bearings, sunk behind the curve of the earth, joined by ridges. Bearings and heights follow from
// the summits' coordinates, so the Zugspitze stands where people look for it.
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import { ORIGIN, toLocal } from '../../city/geo';

type Summit = [name: string, lon: number, lat: number, metres: number];
export const SUMMITS: Summit[] = [
	['Hochstaufen', 12.8483, 47.755, 1771],
	['Watzmann', 12.9222, 47.5547, 2713],
	['Hochfelln', 12.5617, 47.7625, 1674],
	['Kampenwand', 12.3622, 47.7558, 1669],
	['Geigelstein', 12.3347, 47.7044, 1808],
	['Wilder Kaiser', 12.3022, 47.5633, 2344],
	['Wendelstein', 12.0122, 47.7008, 1838],
	['Rotwand', 11.9344, 47.6503, 1884],
	['Hinteres Sonnwendjoch', 11.9417, 47.5925, 1986],
	['Risserkogel', 11.8133, 47.6472, 1826],
	['Wallberg', 11.7936, 47.6628, 1722],
	['Guffert', 11.7897, 47.5456, 2194],
	['Rofanspitze', 11.7894, 47.4617, 2259],
	['Rossstein', 11.6856, 47.6358, 1698],
	['Brauneck', 11.5247, 47.6639, 1555],
	['Schafreuter', 11.4889, 47.5108, 2102],
	['Benediktenwand', 11.4661, 47.6531, 1801],
	['Birkkarspitze', 11.4375, 47.4114, 2749],
	['Jochberg', 11.3742, 47.6172, 1565],
	['Herzogstand', 11.3119, 47.6142, 1731],
	['Heimgarten', 11.2844, 47.6081, 1790],
	['Westliche Karwendelspitze', 11.2967, 47.4406, 2385],
	['Krottenkopf', 11.1953, 47.5414, 2086],
	['Dreitorspitze', 11.1222, 47.3986, 2682],
	['Alpspitze', 11.0497, 47.4294, 2628],
	['Zugspitze', 10.9853, 47.4211, 2962],
	['Kreuzspitze', 10.9172, 47.5253, 2185],
	['Hochplatte', 10.8406, 47.5517, 2082],
	['Säuling', 10.7547, 47.5347, 2047],
	['Hochvogel', 10.4372, 47.38, 2592]
];

const HOME = 520;
/** The earth's radius, larger by a seventh because air bends light down around it. */
const ROUND = 6371000 * 1.15;
const COLS = 2048;
/** The part of the horizon that is kept: bearings in degrees, clockwise from north. */
export const SPREAD = [112, 236] as const;

export type Peak = { name: string; bearing: number; away: number; rise: number };

/** Where a summit stands from Marienplatz: its bearing, distance and height over the horizon. */
export function peakOf([name, lon, lat, metres]: Summit): Peak {
	const east = (lon - ORIGIN.lon) * 111320 * Math.cos((((lat + ORIGIN.lat) / 2) * Math.PI) / 180);
	const north = -toLocal(ORIGIN.lon, lat)[1];
	const away = Math.hypot(east, north);
	const rise = Math.atan((metres - HOME - (away * away) / (2 * ROUND)) / away);
	return {
		name,
		bearing: ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360,
		away,
		rise: (rise * 180) / Math.PI
	};
}

const jag = (v: number) => {
	const s = Math.sin(v * 127.1) * 43758.5453;
	return s - Math.floor(s);
};
/** Broken lines on ever smaller scales, about -1..1: the crest between two summits. */
const crest = (bearing: number) => {
	let sum = 0;
	for (let i = 0, size = 0.5, scale = 2.1; i < 5; i++, size /= 2, scale *= 2.2) {
		const at = bearing * scale;
		const f = at - Math.floor(at);
		sum +=
			size *
			((jag(Math.floor(at) + i * 57) * (1 - f) + jag(Math.floor(at + 1) + i * 57) * f) * 2 - 1);
	}
	return sum;
};

/** The skyline: for every column the height in degrees and the distance in km, far and near range. */
export function skyline(cols = COLS): Float32Array {
	const out = new Float32Array(cols * 4);
	const peaks = SUMMITS.map(peakOf);
	const [from, to] = SPREAD;
	for (let i = 0; i < cols; i++) {
		const bearing = from + ((to - from) * (i + 0.5)) / cols;
		const rough = crest(bearing);
		for (const far of [true, false]) {
			let rise = 0;
			let away = 60;
			for (const p of peaks) {
				if (p.away > 72000 !== far) continue;
				const off = Math.abs(bearing - p.bearing);
				// A summit is a blunt tooth on a long range, not a cone on its own.
				const h =
					p.rise * (0.3 * Math.exp(-((off * 1.1) ** 1.4)) + 0.7 * Math.exp(-((off / 7) ** 2)));
				if (h <= rise) continue;
				rise = h;
				away = p.away / 1000;
			}
			const edge = Math.min(bearing - from, to - bearing, 8) / 8;
			const at = i * 4 + (far ? 0 : 2);
			out[at] = Math.max(rise * (1 + 0.3 * rough) * edge, 0);
			out[at + 1] = away;
		}
	}
	return out;
}

export function alpsTexture(): DataTexture {
	const texture = new DataTexture(skyline() as Float32Array<ArrayBuffer>, COLS, 1);
	texture.format = RGBAFormat;
	texture.type = FloatType;
	texture.minFilter = texture.magFilter = NearestFilter;
	texture.needsUpdate = true;
	return texture;
}

/** Lays the mountains over the sky; they are only as clear as the air lets them be. */
export const ALPS_GLSL = /* glsl */ `
uniform highp sampler2D uAlps;
vec2 alpsAt(float column, bool far) {
	float x = column * ${COLS}.0 - 0.5, f = fract(x);
	vec4 a = texelFetch(uAlps, ivec2(clamp(int(floor(x)), 0, ${COLS - 1}), 0), 0);
	vec4 b = texelFetch(uAlps, ivec2(clamp(int(floor(x)) + 1, 0, ${COLS - 1}), 0), 0);
	vec4 m = mix(a, b, f);
	return far ? m.xy : m.zw;
}
vec3 withAlps(vec3 behind, vec3 dir, vec3 lit, float clear) {
	if (dir.y > 0.03 || dir.y < -0.004 || clear <= 0.0) return behind;
	float bearing = degrees(atan(dir.x, -dir.z));
	if (bearing < 0.0) bearing += 360.0;
	float column = (bearing - ${SPREAD[0]}.0) / ${SPREAD[1] - SPREAD[0]}.0;
	if (column <= 0.0 || column >= 1.0) return behind;
	float up = degrees(asin(dir.y)), soft = max(fwidth(up), 0.002);
	for (int i = 0; i < 2; i++) {
		vec2 ridge = alpsAt(column, i == 0);
		float inside = smoothstep(-soft, soft, ridge.x - up) * clear;
		// Rock and forest below, snow towards the crest, all but lost in fifty miles of blue air.
		float high = clamp(up / max(ridge.x, 0.05), 0.0, 1.0);
		float snow = smoothstep(0.55, 0.95, high + 0.25 * (fract(sin(floor(column * 900.0) * 12.9) * 4375.5) - 0.5));
		vec3 rock = mix(vec3(0.05, 0.065, 0.06), vec3(0.62, 0.66, 0.72), i == 0 ? snow : snow * 0.25) * lit;
		// Their feet stand in the valley haze, which hides them first.
		float over = smoothstep(-0.15, 0.7, up / max(ridge.x, 0.3));
		vec3 kept = exp(-ridge.y * vec3(0.010, 0.0145, 0.023)) * over;
		behind = mix(behind, rock * kept + behind * (1.0 - kept) * mix(vec3(1.0), vec3(0.84, 0.89, 0.95), over), inside);
	}
	return behind;
}`;
