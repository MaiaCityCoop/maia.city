// The brim of a hat: a visor to the front, or a brim all round.
import type { Shape, V3 } from './shape';

export function brim(s: Shape, round: boolean, fine: boolean): void {
	const sides = fine ? 16 : 8;
	const rows = fine ? 3 : 1;
	const at = (i: number, k: number, lift: number): V3 => {
		const share = i / sides;
		const a = round ? share * Math.PI * 2 : Math.PI * (0.63 + 0.74 * share);
		const [x, z] = [Math.sin(a), Math.cos(a)];
		const edge = round ? 1 : Math.sin(share * Math.PI) ** 0.6;
		const out = (round ? 0.09 : 0.078) * k * edge;
		// A visor is bent over the brow, a brim waves a little.
		const bent = round ? 0.012 * Math.sin(a * 2 + 1) * k : -0.03 * x * x * (0.4 + k);
		return [
			x * (0.085 + out * (round ? 1 : 0.35)),
			1.7 + bent - (round ? 0.022 : 0.016) * k + lift,
			z * (0.108 + out) + 0.003
		];
	};
	for (const lift of [0.0012, -0.0012])
		for (let r = 0; r < rows; r++)
			for (let i = 0; i < sides; i++) {
				const [a, b] = [r / rows, (r + 1) / rows];
				const four: [V3, V3, V3, V3] = [
					at(i, a, lift),
					at(i, b, lift),
					at(i + 1, b, lift),
					at(i + 1, a, lift)
				];
				if (lift > 0) s.quad(...four);
				else s.quad(four[3], four[2], four[1], four[0]);
			}
}
