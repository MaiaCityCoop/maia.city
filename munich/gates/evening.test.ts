// The low sun of an evening: which walls it still reaches, what the panes throw back of the houses
// across the street, and that nothing in the shade is brighter than the open sky could make it. The
// shader's own text is run as a script here, so these numbers are the ones on the screen.
import { expect, test } from 'bun:test';
import { LIGHT, SHARE } from '../engine/facades/glsl/light';
import { ROOF } from '../engine/facades/glsl/roof';
import { STREET } from '../engine/facades/glsl/street';

type Sun = { x: number; y: number; z: number };
type Shader = {
	shadeUp(tall: number, gap: number, sun: Sun): number;
	paved(tall: number, gap: number, sun: Sun): number;
};
const { shadeUp, paved } = new Function(`
	const { min, max, abs } = Math, clamp = (v, a, b) => min(max(v, a), b);
	${STREET.replace(/^float (\w+)\(([^)]*)\)/gm, (_, name: string, args: string) => `function ${name}(${args.replace(/\w+ (\w+)/g, '$1')})`)}
	return { shadeUp, paved };`)() as Shader;

/** The sun `up` degrees high, `off` degrees away from square to the wall. */
function sun(up: number, off = 0): Sun {
	const [a, b] = [(up * Math.PI) / 180, (off * Math.PI) / 180];
	return { x: Math.cos(a) * Math.sin(b), y: Math.sin(a), z: Math.cos(a) * Math.cos(b) };
}

test('an evening sun only reaches the last metres of a wall across the street', () => {
	// Eighteen metres of house, a street of fifteen, the sun five degrees over the roofs.
	expect(shadeUp(18, 15, sun(5))).toBeGreaterThan(16);
	expect(paved(18, 15, sun(5))).toBe(0);
	// At noon in summer it comes down to the shops, and along the street it comes down at any hour.
	expect(shadeUp(18, 15, sun(64))).toBeLessThan(0);
	expect(shadeUp(18, 15, sun(5, 89.9))).toBeLessThan(0);
	expect(paved(18, 15, sun(5, 90))).toBeGreaterThan(0.9);
	expect(LIGHT).toContain('shadeUp(');
	expect(LIGHT).toContain('paved(');
});

test('a wall that stands free gets the light of the open sky and no more', () => {
	const given = [...ROOF.matchAll(/fSky \*= ([\d.]+)/g)].map((m) => Number(m[1]));
	for (const share of given) expect(share).toBeLessThanOrEqual(1);
	// The picture leaves its light alone, as it does under a house.
	expect(ROOF).toContain('fFree = 1.0');
	expect(SHARE).toContain('max(fInside, fFree)');
});

test('a lit window in a roof is a room, not a lamp', () => {
	const glow = ROOF.match(/fGlow = lampOf\([^;]*?uNight \* ([\d.]+)/);
	expect(Number(glow?.[1])).toBeLessThanOrEqual(0.4);
});
