// The sky is held to what is known about the real one: measured daylight, twilight and colours,
// the Alps as they are seen from Munich, the stars over its latitude, and clouds that cover as much
// of the sky as the weather says and darken exactly the ground that lies behind them.
import { beforeAll, expect, test } from 'bun:test';
import { dayAt, newDay } from '../engine/sky/daylight';
import { readFileSync } from 'node:fs';
import { Matrix3, Scene, Vector3 } from 'three';
import { airFor } from '../engine/air';
import type { Air } from '../engine/part';
import { peakOf, skyline, SPREAD, SUMMITS } from '../engine/sky/alps';
import { type Rgb, skyRadiance, sunThrough } from '../engine/sky/atmosphere';
import { cloudAt, FIELD_GLSL, fieldOf, SPAN, type Stuff } from '../engine/sky/cloudfield';
import { readsAt, shadeOf } from '../engine/sky/cloudshadow';
import { Falling } from '../engine/sky/falling';
import { Light, moonAt } from '../engine/sky/light';
import { LAMPS } from '../engine/sky/walls';
import { Lightning, noStroke, strokeAt } from '../engine/sky/lightning';
import { cloudBlock, cloudMap } from '../engine/sky/noise';
import { Stars, starPlace, turnOfStars } from '../engine/sky/stars';
import { sky } from '../engine/sky/uniforms';
import { DAY, sunAt } from '../engine/sun';
import type { Season, Weather } from '../film/types';

const RAD = Math.PI / 180;
const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const WEATHERS: Weather[] = ['clear', 'cloudy', 'overcast', 'rain', 'storm', 'snow', 'fog'];
/** Sunlight above the air, in lux. */
const ABOVE = 128000;
const luma = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const towards = (up: number, turn: number): Rgb => [
	Math.cos(up * RAD) * Math.cos(turn * RAD),
	Math.sin(up * RAD),
	Math.cos(up * RAD) * Math.sin(turn * RAD)
];
const seen = (up: number, turn: number, sun: number) =>
	skyRadiance(towards(up, turn), towards(sun, 0), [0, 0, 0]);
/** Lux of the clear sky on level ground. */
const skyLux = (sun: number) => {
	let sum = 0;
	for (let i = 0; i < 10; i++)
		for (let j = 0; j < 20; j++) {
			const up = Math.asin(Math.sqrt((i + 0.5) / 10)) / RAD;
			sum += (luma(seen(up, j * 18 + 9, sun)) * Math.PI) / 200;
		}
	return sum * ABOVE;
};
const airOf = (season: Season, weather: Weather, hour: number): Air =>
	airFor(season, weather, hour, sunAt(DAY[season], hour));

let stuff: Stuff;
beforeAll(() => {
	stuff = { map: cloudMap(), block: cloudBlock() };
});

test('daylight is as strong as it is measured, from noon to the end of twilight', () => {
	const beam = (sun: number) => luma(sunThrough(560, Math.sin(sun * RAD), [0, 0, 0])) * ABOVE;
	// Clear-sky illuminance: some 100 klx from a high sun, half of it at 10 degrees.
	expect(beam(60)).toBeWithin(88_000, 112_000);
	expect(beam(10)).toBeWithin(35_000, 70_000);
	expect(skyLux(60)).toBeWithin(8_000, 20_000);
	// Sunset gives a few hundred lux, civil twilight ends at about 3.4, nautical near 0.01.
	expect(skyLux(0)).toBeWithin(400, 1_500);
	expect(skyLux(-6)).toBeWithin(1.5, 12);
	expect(skyLux(-12)).toBeLessThan(0.1);
});

test('the zenith is blue at noon and the horizon red where the sun sets', () => {
	const [r, g, b] = seen(89, 0, 60);
	// Chromaticity of a clear zenith: x and y both about 0.25 (some 15000 K and bluer).
	const x = 0.4124 * r + 0.3576 * g + 0.1805 * b;
	const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
	const z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
	expect(x / (x + y + z)).toBeWithin(0.22, 0.275);
	expect(y / (x + y + z)).toBeWithin(0.22, 0.285);
	const dusk = seen(1.5, 4, 0);
	expect(dusk[0]).toBeGreaterThan(dusk[1] * 2);
	expect(dusk[1]).toBeGreaterThan(dusk[2] * 2);
	// Away from the horizon the same sky is still blue, and near it brighter than overhead.
	expect(seen(60, 180, 5)[2]).toBeGreaterThan(seen(60, 180, 5)[0] * 1.5);
	expect(luma(seen(2, 90, 45))).toBeGreaterThan(luma(seen(80, 90, 45)) * 2);
});

test('a lamp takes a coat for no paler at dusk than at midnight', () => {
	// The lamps read the colour of what they fall on off the picture, against a white wall there.
	const light = new Light(new Scene());
	const white = (hour: number) => {
		light.set(airOf('winter', 'clear', hour));
		return sky.uWhiteWall.value;
	};
	const night = white(23);
	expect(night).toBeWithin(0.08, 0.25);
	expect(white(17) / night).toBeWithin(1.6, 4);
	expect(white(12)).toBeGreaterThan(white(17));
});

test('in the lit city the moon draws no shadows one can walk by', () => {
	const light = new Light(new Scene());
	for (const season of SEASONS) {
		light.set(airOf(season, 'clear', 23));
		const moon = Math.max(...light.sun.color.toArray()) * light.sun.intensity;
		const around = light.open.g * (1 + LAMPS);
		// A street has some hundred times more light from its lamps than from the full moon; what is
		// left for the picture is a hint of it on the roofs.
		expect(moon).toBeLessThan(around * 1.6);
		// And no place between the lamps is black.
		expect(around).toBeGreaterThan(0.5);
	}
});

test('every season, weather and hour gives light a screen can show', () => {
	const light = new Light(new Scene());
	light.clouded = () => true;
	const sizes = { sun: 13, level: 14, fill: 4 };
	const bad: string[] = [];
	for (const season of SEASONS)
		for (const weather of WEATHERS)
			for (let hour = 0; hour <= 24; hour++) {
				light.set(airOf(season, weather, hour));
				const { sun, fill, level, exposure, dir } = light;
				const { uGrey, uFill, uLand, uBounce, uShine, uLow, uHigh, uThick } = sky;
				const colours = [uGrey, uFill, uLand, uBounce, uShine, uLow, uHigh].flatMap(({ value }) =>
					value.toArray()
				);
				const fine =
					[...colours, ...uThick.value.toArray(), sun.intensity, fill.intensity].every(
						(v) => Number.isFinite(v) && v >= 0
					) &&
					sun.intensity <= sizes.sun &&
					Math.max(level.r, level.g, level.b) <= sizes.level &&
					Math.min(uLand.value.r, uLand.value.g, uLand.value.b) > 0.01 &&
					exposure > 0.2 &&
					exposure < 0.75 &&
					Math.abs(dir.length() - 1) < 1e-6;
				if (!fine) bad.push(`${season} ${weather} ${hour}`);
			}
	expect(bad).toEqual([]);
});

test('light never jumps while a day passes', () => {
	const light = new Light(new Scene());
	light.clouded = () => true;
	let last = NaN;
	for (let hour = 0; hour <= 24; hour += 1 / 30) {
		light.set(airOf('summer', 'clear', hour));
		const now = (sky.uLand.value.g + 0.01) * light.exposure;
		if (hour > 0) expect(Math.abs(Math.log(now / last))).toBeLessThan(0.16);
		last = now;
	}
});

test('you see 100 to 200 m in fog, kilometres in rain, and to the Alps on a clear day', () => {
	const light = new Light(new Scene());
	const sight = (weather: Weather) => {
		light.set(airOf('autumn', weather, 12));
		const { x, y } = sky.uThick.value;
		// Koschmieder: what keeps 2 % of its contrast is just seen.
		return 3.912 / (y + x * 4.4e-5);
	};
	expect(sight('fog')).toBeWithin(100, 200);
	expect(sight('snow')).toBeWithin(600, 2_500);
	expect(sight('rain')).toBeWithin(3_000, 12_000);
	expect(sight('clear')).toBeGreaterThan(25_000);
});

test('clouds cover the share of the sky that the weather names, in eighths', () => {
	const share = (weather: Weather) => {
		const f = fieldOf(airOf('summer', weather, 12));
		expect(f.base).toBeWithin(600, 1_600);
		expect(f.top).toBeWithin(f.base + 500, 3_600);
		const step = (f.top - f.base) / 24;
		let covered = 0;
		for (let i = 0; i < 700; i++) {
			const [x, z] = [((i * 0.754877) % 1) * SPAN, ((i * 0.56984) % 1) * SPAN];
			let sum = 0;
			for (let k = 0; k < 24; k++) sum += cloudAt(stuff, f, x, f.base + (k + 0.5) * step, z);
			if (sum * step * f.dense > 0.7) covered++;
		}
		return (covered / 700) * 8;
	};
	expect(share('clear')).toBeWithin(0.4, 2);
	expect(share('cloudy')).toBeWithin(3, 5);
	for (const weather of ['overcast', 'rain', 'storm', 'snow'] as const)
		expect(share(weather)).toBeGreaterThan(7.5);
});

test('the shadow map darkens the ground that lies behind a cloud, seen along the sun', () => {
	// The lookup in the materials is written elsewhere; if it changes, this map must follow.
	const surface = readFileSync(new URL('../engine/surface.ts', import.meta.url), 'utf8');
	expect(surface).toContain('at.xz + uSun.xz / max(uSun.y, 0.12) * (1200.0 - at.y)');
	const f = fieldOf(airOf('summer', 'cloudy', 15));
	let [lit, shaded] = [0, 0];
	for (const hour of [9, 12, 17]) {
		const sun = sunAt(DAY.summer, hour).dir;
		for (let i = 0; i < 160; i++) {
			const at = [((i * 0.754877) % 1) * 3000, (i % 5) * 20, ((i * 0.56984) % 1) * 3000] as const;
			// Straight from the ground towards the sun, in steps of its own.
			let sum = 0;
			const from = (f.base - at[1]) / sun[1];
			const step = (f.top - f.base) / sun[1] / 90;
			for (let k = 0; k < 90; k++) {
				const t = from + (k + 0.5) * step;
				sum += cloudAt(stuff, f, at[0] + sun[0] * t, at[1] + sun[1] * t, at[2] + sun[2] * t);
			}
			const loss = sum * step * f.dense;
			const map = shadeOf(stuff, f, sun, ...readsAt(at, sun));
			if (loss < 0.02) {
				lit++;
				expect(map).toBeLessThan(0.25);
			}
			if (loss > 8) {
				shaded++;
				expect(map).toBeGreaterThan(0.8);
			}
		}
	}
	expect(lit).toBeGreaterThan(60);
	expect(shaded).toBeGreaterThan(60);
});

test('the clouds that are drawn and the clouds that are measured here are one formula', () => {
	const numbers = (code: string) => {
		const found = code.match(/(?<![\w.])\d+(\.\d+)?(?![\w.])/g) ?? [];
		return [...new Set(found.map(Number))].sort((a, b) => a - b);
	};
	const drawn = numbers(FIELD_GLSL.slice(FIELD_GLSL.indexOf('float cloudAt(')));
	// Only the picture reads blurred copies of the noise, and its two spans are named here.
	const blur = [1.9, 4, 800, 3000, 12000];
	// The third channel of the map is .b there and 2 here.
	const plain = numbers(cloudAt.toString()).filter((n) => n !== 2);
	expect(drawn.filter((n) => !plain.includes(n) && !blur.includes(n))).toEqual([]);
	expect(plain.filter((n) => !drawn.includes(n))).toEqual([]);
	expect(plain.length).toBeGreaterThan(12);
});

test('the same second brings the same clouds and the same lightning', () => {
	expect(Bun.hash(cloudBlock())).toBe(Bun.hash(stuff.block));
	expect(Bun.hash(cloudMap())).toBe(Bun.hash(stuff.map));
	let [strokes, bright, wasDark] = [0, 0, true];
	for (let t = 0; t < 120; t += 1 / 60) {
		const a = strokeAt(t, 1, noStroke());
		expect(a).toEqual(strokeAt(t, 1, noStroke()));
		expect(a.power).toBeWithin(0, 1.0001);
		if (a.power > 0.3) bright++;
		if (a.power > 0.3 && wasDark) strokes++;
		wasDark = a.power < 0.02 || (wasDark && a.power <= 0.3);
	}
	// Some ten strokes a minute, each over within a few tenths of a second.
	expect(strokes).toBeWithin(12, 30);
	expect(bright / 60 / strokes).toBeLessThan(0.4);
	expect(strokeAt(3.4, 0, noStroke()).power).toBe(0);
});

test('the Alps stand where they are seen from Munich', () => {
	const peaks = SUMMITS.map(peakOf);
	const zugspitze = peaks.find((p) => p.name === 'Zugspitze')!;
	expect(zugspitze.away / 1000).toBeWithin(86, 94);
	expect(zugspitze.bearing).toBeWithin(207, 211);
	expect(zugspitze.rise).toBeWithin(0.9, 1.4);
	const ridge = skyline();
	const rise = (bearing: number) => {
		const cols = ridge.length / 4;
		const i = Math.floor(((bearing - SPREAD[0]) / (SPREAD[1] - SPREAD[0])) * cols) * 4;
		return Math.max(ridge[i]!, ridge[i + 2]!);
	};
	for (const p of peaks) if (p.bearing > 122) expect(rise(p.bearing)).toBeWithin(0.2, 1.9);
	expect(rise(SPREAD[0] + 0.1)).toBeLessThan(0.1);
});

test('the stars turn around the pole of this latitude, and the moon follows the sun', () => {
	const at = (ra: number, dec: number, day: number, utc: number) => {
		const v = new Vector3(...starPlace(ra, dec)).applyMatrix3(turnOfStars(day, utc, new Matrix3()));
		return {
			up: Math.asin(v.y) / RAD,
			bearing: ((Math.atan2(v.x, -v.z) / RAD + 540) % 360) - 180
		};
	};
	for (const utc of [0, 7, 15]) {
		const pole = at(2.53, 89.26, DAY.winter, utc);
		expect(Math.abs(pole.up - 48.14)).toBeLessThan(1);
		expect(Math.abs(pole.bearing)).toBeLessThan(1.5);
	}
	// Vega stands almost overhead on a July midnight; Sirius culminates at 25 degrees in the south.
	expect(at(18.616, 38.78, DAY.summer, 22.3).up).toBeGreaterThan(75);
	const sirius = at(6.752, -16.72, DAY.winter, 21.9);
	expect(Math.abs(sirius.bearing)).toBeGreaterThan(170);
	expect(sirius.up).toBeWithin(24, 26.5);
	for (const season of SEASONS) {
		const [sun, moon] = [sunAt(DAY[season], 22), moonAt(DAY[season], 22)];
		const apart = Math.acos(sun.dir.reduce((n, v, i) => n + v * moon.dir[i]!, 0)) / RAD;
		expect(apart).toBeWithin(110, 165);
		expect(moon.altitude).toBeGreaterThan(5);
	}
});

test('the moon shines when it is up, and only then', () => {
	const light = new Light(new Scene());
	for (const season of ['spring', 'summer', 'autumn', 'winter'] as Season[])
		for (let hour = 0; hour < 24; hour++) {
			const air = airFor(season, 'clear', hour, sunAt(DAY[season], hour));
			light.set({ ...air, season, hour });
			const { value } = sky.uMoonGlow;
			if (light.moon.altitude < -1.5) expect(value).toBe(0);
			else if (light.moon.altitude > 3) expect(value).toBeGreaterThan(0.6);
			if (light.now.altitude < -12 && light.moon.altitude > 3) expect(value).toBeGreaterThan(3);
		}
});

test('what falls and flashes stays within the budget', () => {
	const falling = new Falling();
	const lightning = new Lightning();
	const stars = new Stars();
	const bolt = lightning.mesh.geometry.getAttribute('power').count / 3;
	expect(falling.drops * 2 + bolt).toBeWithin(20_000, 60_000);
	expect(stars.points.geometry.getAttribute('position').count).toBeWithin(300, 1_000);
	for (const it of [falling, lightning, stars]) it.dispose();
});

test('the light of the sky is never violet, not even around sunrise', () => {
	// Measured skylight follows the row of daylight colours: the bluer it is, the less red it has.
	const day = newDay();
	for (let altitude = -7; altitude <= 60; altitude += 0.5) {
		const [r, g, b] = dayAt(altitude, day).sky;
		expect([altitude, (r / g) * (b / g) ** 0.62 < 1.13]).toEqual([altitude, true]);
	}
	// The blue hour stays blue.
	const [r, , b] = dayAt(-6, day).sky;
	expect(b / r).toBeGreaterThan(4);
});

test('the light walls send back is weighed against the sky as the city gets it, clouds and all', () => {
	// What the picture of the sky (environment.ts) sheds on level ground, added up pixel by pixel.
	const shed: [Season, Weather, number, Rgb][] = [
		['autumn', 'clear', 9.2, [1.16, 1.33, 1.94]],
		['summer', 'clear', 13, [1.85, 2.39, 3.77]],
		['autumn', 'cloudy', 9.2, [1.75, 1.76, 2.09]],
		['summer', 'cloudy', 13, [2.48, 2.81, 3.75]],
		['winter', 'clear', 15.8, [0.97, 0.99, 1.3]]
	];
	const light = new Light(new Scene());
	light.clouded = () => true;
	for (const [season, weather, hour, real] of shed) {
		light.set(airFor(season, weather, hour, sunAt(DAY[season], hour)));
		const { r, g, b } = light.open;
		[r, g, b].forEach((v, i) => expect(Math.abs(v / real[i]! - 1)).toBeLessThan(0.12));
		// In deep shade the walls' light is warm, not brown.
		const back = sky.uWalls.value;
		expect((back.b * real[2]) / (back.r * real[0])).toBeGreaterThan(0.5);
	}
});
