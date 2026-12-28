// Long lines as the page's script holds them: the first point, then the way to each next one, in
// whole centimetres. The numbers are small and alike, so they pack to less than half.

/** x, z, x, z ... in metres, as steps. */
export function stepsOf(flat: readonly number[]): number[] {
	const whole = flat.map((metres) => {
		const n = Math.round(metres * 100);
		if (n / 100 !== metres) throw new Error(`${metres} is finer than a centimetre`);
		return n;
	});
	return whole.map((n, i) => (i < 2 ? n : n - whole[i - 2]!));
}

/** And back. */
export function flatOf(steps: readonly number[]): number[] {
	const whole = [...steps];
	for (let i = 2; i < whole.length; i++) whole[i]! += whole[i - 2]!;
	return whole.map((n) => n / 100);
}
