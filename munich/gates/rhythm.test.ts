// The shader draws a front's windows and rhythm.ts puts the mouldings around them. Both work out
// the same rows and columns, each in its own language: here the shader's text is run as a script
// and has to come to the same numbers.
import { expect, test } from 'bun:test';
import { dice } from '../engine/facades/dice';
import { RHYTHM } from '../engine/facades/glsl/rhythm';
import { readHouses } from '../engine/facades/houses';
import { frontsOf } from '../engine/facades/layout';
import { columnAt, floorAt, grand, pillarsOf, shellOf, shutterOf } from '../engine/facades/rhythm';
import { STYLES } from '../engine/facades/styles';
import { asset } from './read';

type Four = { x: number; y: number; z: number; w: number };
type Shader = {
	rhythm(seed: number): void;
	storeyAt(v: number): number;
	floorAt(k: number): number;
	columnAt(c: number): { x: number; y: number };
	grand(c: number): number;
	pillarAt(c: number): boolean;
	shellHigh(hy: number): number;
	stairs(): number;
	shutters(): boolean;
	set(rows: Four, size: Four, pane: Four, kind: Four): void;
};

/** GLSL as plain as this reads as a script once its types are taken out. */
function shader(): Shader {
	const TYPE = '(?:float|vec2|vec3|bool|void)';
	const script = RHYTHM.replace(
		new RegExp(`^${TYPE} (\\w+)\\(([^)]*)\\) \\{`, 'gm'),
		(_, name: string, args: string) => `function ${name}(${args.replace(/\w+ (\w+)/g, '$1')}) {`
	).replace(new RegExp(`\\b${TYPE}\\s+(?=\\w+\\s*[=;,])`, 'g'), 'let ');
	const tools = `
		const { floor, min, max, abs, sign } = Math;
		const clamp = (v, a, b) => min(max(v, a), b), step = (a, v) => (v < a ? 0 : 1);
		const mod = (a, b) => a - b * floor(a / b);
		const vec3 = (x, y = x, z = x) => ({ x, y, z }), vec2 = (x, y) => ({ x, y });
		const dice = (a, b, c) => vec3(...fall(a, b, c));
		let vRows, vSize, vPane, vKind;`;
	const out = `return { rhythm: (s) => { gCrown = 1; gBeat = 0; gStairs = -1; gShutters = false; rhythm(s); },
		storeyAt, floorAt, columnAt, grand, pillarAt, shellHigh, stairs: () => gStairs, shutters: () => gShutters,
		set: (r, s, p, k) => { vRows = r; vSize = s; vPane = p; vKind = k; } };`;
	return new Function('fall', `${tools}\n${script}\n${out}`)(dice) as Shader;
}

test('the shader and the mouldings agree on every row and column', () => {
	const glsl = shader();
	const near = (a: number, b: number, what: string) => {
		if (Math.abs(a - b) > 1e-6) throw new Error(`${what}: ${a} in the shader, ${b} here`);
	};
	const four = (x: number, y: number, z: number, w: number): Four => ({ x, y, z, w });
	let fronts = 0;
	for (const h of readHouses(asset('buildings').arrays)) {
		if (!h.core || STYLES.indexOf(h.style) > 2) continue;
		for (const { grid, length } of frontsOf(h)) {
			if (!grid.columns || !grid.storeys) continue;
			fronts++;
			const { columns, storeys, ground, storey, margin, bay, window, sill, depth, rhythm } = grid;
			glsl.set(
				four(columns, storeys, ground, storey),
				four(length, h.eaves - h.bottom, margin, bay),
				four(...window, sill, depth),
				four(STYLES.indexOf(h.style), h.seed, grid.first, 0)
			);
			glsl.rhythm(Math.floor(h.seed * 255));
			near(glsl.stairs(), rhythm.stairs, `stairs of ${h.i}`);
			expect(glsl.shutters()).toBe(rhythm.shutters);
			for (let k = 1; k <= storeys + 1; k++) {
				near(glsl.floorAt(k) + ground, floorAt(grid, k), `floor ${k} of ${h.i}`);
				if (k <= storeys)
					near(glsl.storeyAt(floorAt(grid, k) - ground + 0.5), k, `storey of ${h.i}`);
			}
			near(glsl.shellHigh(window[1]), shellOf(h, grid, window[1]), `shell of ${h.i}`);
			const pillars = new Set([...pillarsOf(grid, length)].map((p) => p.c));
			for (let c = 0; c <= columns; c++) expect(glsl.pillarAt(c)).toBe(pillars.has(c));
			for (let c = 0; c < columns; c++) {
				const { u, hx } = columnAt(grid, c);
				const own = glsl.columnAt(c);
				near(margin + (c + 0.5) * bay + own.x, u, `column ${c} of ${h.i}`);
				near(own.y, hx, `width of ${c} in ${h.i}`);
				if (c !== rhythm.stairs)
					near(glsl.grand(c), Number(grand(grid, c)), `gable ${c} of ${h.i}`);
				// A shutter never reaches the next window or its shutter.
				if (shutterOf(grid, hx)) expect(bay - 2 * hx - 4 * shutterOf(grid, hx)).toBeGreaterThan(0);
			}
		}
	}
	expect(fronts).toBeGreaterThan(5000);
});
