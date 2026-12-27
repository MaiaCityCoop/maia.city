// The Eisbach wave against what was measured in photographs and on the map: a closed outline, water
// that falls, a crest of the right height and width, and one shape for the card and the surfer.
import { grainTextures } from '../engine/eisbach/water/grain';
import type { Turn } from '../engine/part';
import { buildPeople } from '../engine/play/surf';
import { expect, test } from 'bun:test';
import type { Pt } from '../city/geo';
import {
	bedAt,
	BRIDGE,
	bridgeZ,
	DECK,
	eastAt,
	type Here,
	here,
	inPlace,
	landAt,
	MEASURED,
	OUTLINE,
	PERCH,
	QUEUES,
	rideAt,
	STRETCH,
	SURFACE_GLSL,
	surfaceAt,
	TREES,
	toWave,
	WATCHERS,
	WAVE,
	westAt,
	wavePoint,
	ZERO
} from '../engine/eisbach/plan';

/** The same dice every time. */
const dice = (n: number) => {
	const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
	return v - Math.floor(v);
};
/** A wet place of the stream, away from its walls. */
function wetSpot(n: number): Pt {
	const z = STRETCH.south + (STRETCH.north - STRETCH.south) * (0.02 + 0.96 * dice(n));
	const [west, east] = [westAt(z), eastAt(z)];
	return [west + (east - west) * (0.04 + 0.92 * dice(n + 0.5)), z];
}

/** Reads the small dialect of GLSL the plan is written in as JavaScript, to run the card's twin. */
function run(glsl: string, name: string): (x: number, z: number, time: number) => number[] {
	const code = glsl
		.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
		.replace(/^(?:float|vec4|vec2) (\w+)\(([^)]*)\) \{/gm, (_, fn, args: string) => {
			const names = args.split(',').map((a) => a.trim().split(' ').at(-1));
			return `function ${fn}(${names.join(', ')}) {`;
		})
		.replace(/\b(?:float|vec4|vec2) (\w+\s*=)/g, 'let $1')
		.replace(/\bvec4\(/g, 'four(')
		.replace(/\bvec2\(/g, 'two(');
	const head = `const {exp,sin,cos,sqrt,abs,min,max,pow} = Math;
		const clamp=(v,a,b)=>min(max(v,a),b), mix=(a,b,t)=>a+(b-a)*t;
		const smoothstep=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
		const four=(...a)=>a, two=(x,y)=>({x,y});`;
	return new Function(
		...['x', 'z', 'uTime'],
		`${head}${code}\nreturn ${name}({x, y: z}, uTime);`
	) as never;
}

test('the outline closes, turns once and holds the mapped width', () => {
	expect(OUTLINE[0]).toEqual(OUTLINE.at(-1)!);
	const area = OUTLINE.slice(1).reduce((sum, [x, z], i) => {
		const [px, pz] = OUTLINE[i]!;
		return sum + (px * z - x * pz) / 2;
	}, 0);
	// Between the bridge and z -730 the map's corners enclose 874 square metres.
	expect(Math.abs(area)).toBeGreaterThan(800);
	expect(Math.abs(area)).toBeLessThan(960);
	for (let i = 0; i < 100; i++) expect(inPlace(...wetSpot(i))).toBe(true);
	expect(inPlace(898, -690)).toBe(false);
	expect(inPlace(921, -690)).toBe(false);
	expect(inPlace(911, bridgeZ(911) + 1)).toBe(false);
});

test('the water falls downstream', () => {
	const mean = (z: number) => {
		let sum = 0;
		const [west, east] = [westAt(z), eastAt(z)];
		for (let i = 0; i < 80; i++)
			sum += surfaceAt(west + ((i % 8) + 1) * ((east - west) / 9), z, i * 0.37, still)!.level;
		return sum / 80;
	};
	const still = here();
	// Before the wave, right behind its heap, and at the end: lower each time.
	const marks = [-672, -692, -704, -716, -728].map(mean);
	for (let i = 1; i < marks.length; i++) expect(marks[i]!).toBeLessThan(marks[i - 1]!);
	for (let i = 0; i < 200; i++) {
		const [x, z] = wetSpot(i);
		expect(surfaceAt(x, z, i * 0.31, still)!.flowZ).toBeLessThan(-0.05);
	}
});

test('the card and the surfer stand on the same wave', () => {
	const twin = run(SURFACE_GLSL, 'eisbachSurface');
	const own: Here = here();
	let wet = 0;
	for (let i = 0; i < 200; i++) {
		// Half of the places around the wave itself, the rest along the whole stretch.
		const [x, z] = i % 2 ? wetSpot(i) : wavePoint(dice(i) * 14 - 6, dice(i + 0.3) * 9.6 - 4.2);
		const time = i * 0.713;
		const card = twin(x, z, time);
		if (!surfaceAt(x, z, time, own)) continue;
		wet++;
		expect(ZERO + card[0]!).toBeCloseTo(own.level, 2);
		expect(card[1]!).toBeCloseTo(own.foam, 2);
		expect(card[2]!).toBeCloseTo(own.glass, 2);
		expect(card[3]!).toBeCloseTo(Math.hypot(own.flowX, own.flowZ), 2);
	}
	expect(wet).toBeGreaterThan(190);
	const bed = run(SURFACE_GLSL, 'eisbachBed');
	for (let i = 0; i < 50; i++) {
		const [x, z] = wetSpot(i);
		expect(bed(x, z, 0) as unknown as number).toBeCloseTo(bedAt(x, z) - ZERO, 3);
	}
});

test('crest height and width lie within what was measured', () => {
	const spot = here();
	const [west, east] = [westAt(WAVE.at[1]), eastAt(WAVE.at[1])];
	expect(east - west).toBeGreaterThan(MEASURED.width[0]);
	expect(east - west).toBeLessThan(MEASURED.width[1]);
	const heights: number[] = [];
	for (let time = 0; time < 30; time += 0.5) {
		let [top, low] = [-99, 99];
		// Straight up the glassy face, from its foot to the crest.
		for (let u = -3; u < 4; u += 0.05) {
			const [x, z] = wavePoint(u, 0.6);
			const { level } = surfaceAt(x, z, time, spot)!;
			top = Math.max(top, level);
			low = Math.min(low, u < 1.5 ? level : 99);
		}
		heights.push(top - low);
	}
	expect(Math.min(...heights)).toBeGreaterThan(MEASURED.height[0]);
	expect(Math.max(...heights)).toBeLessThan(MEASURED.height[1]);
	// It breathes, and yet it stays where it is.
	expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.03);
	expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.25);
});

test('the face is glass, its broken end and the heap behind are white, and the white dissolves', () => {
	const spot = here();
	const foam = (u: number, v: number) => {
		let sum = 0;
		for (let i = 0; i < 40; i++) sum += surfaceAt(...wavePoint(u, v), i * 0.9, spot)!.foam;
		return sum / 40;
	};
	expect(foam(0.6, 0)).toBeLessThan(0.12);
	expect(foam(-0.4, 5.2)).toBeGreaterThan(0.55);
	expect(foam(4.6, 0)).toBeGreaterThan(0.75);
	expect(foam(11, 0)).toBeGreaterThan(0.25);
	expect(foam(11, 0)).toBeLessThan(0.65);
	expect(foam(32, 0)).toBeLessThan(0.08);
});

test('the same second is the same water, and nobody stands in it', () => {
	const [a, b] = [here(), here()];
	expect(surfaceAt(911, -684, 12.5, a)).toEqual(surfaceAt(911, -684, 12.5, b)!);
	const people = [...QUEUES.west, ...QUEUES.east, ...WATCHERS];
	expect(people.length).toBeGreaterThan(20);
	for (const p of people) expect(inPlace(p.at[0], p.at[1])).toBe(false);
	// Whoever stands on the ground touches it; deck, seat and bridge carry the others.
	const carried = [DECK.top, PERCH.top, BRIDGE.footway] as number[];
	for (const { at, h } of people)
		if (!carried.includes(h)) expect(Math.abs(landAt(...at) - ZERO - h)).toBeLessThan(0.12);
	for (const [x, z] of TREES) {
		expect(inPlace(x, z)).toBe(false);
		expect(landAt(x, z)).toBeGreaterThan(ZERO);
	}
	for (let time = 0; time < 40; time += 0.7) {
		const { x, z } = rideAt(time);
		const [u, v] = toWave(x, z);
		expect(Math.abs(v)).toBeLessThan(5);
		expect(Math.abs(u)).toBeLessThan(4);
		expect(surfaceAt(x, z, time, a)!.glass).toBeGreaterThan(0.25);
	}
});

test('at the wave everybody grows in their turn, and no picture is drawn between two of them', async () => {
	const sleep = globalThis.setTimeout;
	let [naps, pieces] = [0, 0];
	globalThis.setTimeout = ((...a: Parameters<typeof sleep>) => {
		naps++;
		return sleep(...a);
	}) as typeof sleep;
	// The city's queue takes as many pieces between two pictures as there is time for.
	const turn: Turn = async (work) => {
		const all = work();
		let step = all.next();
		for (; !step.done; step = all.next()) pieces++;
		return step.value;
	};
	try {
		(await buildPeople({ turn })).dispose();
		const people = pieces;
		await grainTextures(turn);
		// Whoever is small and quick to grow would not need any of this: there are dozens of them.
		expect([naps, people > 20, pieces > people]).toEqual([0, true, true]);
	} finally {
		globalThis.setTimeout = sleep;
	}
});
