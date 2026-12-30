// What a surface that belongs to no shape is shown on: a ball and a slab. Eight numbers a corner,
// as the kernel takes them: where, its normal, uv.
type Mesh = { corners: Float32Array; faces: Uint32Array };

/** A sheet of squares, each corner where `at` puts it: across and up go from 0 to 1. */
function sheet(across: number, up: number, at: (u: number, v: number) => number[]): Mesh {
	const [corners, faces]: [number[], number[]] = [[], []];
	for (let j = 0; j <= up; j++)
		for (let i = 0; i <= across; i++) {
			corners.push(...at(i / across, j / up));
			if (!i || !j) continue;
			const n = j * (across + 1) + i;
			const below = n - across - 1;
			faces.push(n, n - 1, below, n - 1, below - 1, below);
		}
	return { corners: new Float32Array(corners), faces: new Uint32Array(faces) };
}
export const ball = (r = 0.5) =>
	sheet(64, 32, (u, v) => {
		const [turn, high] = [u * Math.PI * 2, (v - 0.5) * Math.PI];
		// Some surfaces read the light in a crown from uv.x: all of this lies in the open.
		const n = [Math.sin(turn) * Math.cos(high), Math.sin(high), Math.cos(turn) * Math.cos(high)];
		return [...n.map((x) => x * r), ...n, 0.6 + 0.4 * Math.abs(2 * u - 1), v];
	});
export const slab = (half = 0.8) =>
	sheet(16, 16, (u, v) => {
		return [(u - 0.5) * 2 * half, 0.02, (0.5 - v) * 2 * half, 0, 1, 0, 0.6 + 0.4 * u, v];
	});
