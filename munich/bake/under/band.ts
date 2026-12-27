// The smoothest line that stays near given values: it bends as little as it can (least sum of
// squared second differences) and is pulled to value i with weight w[i]; weight 0 lets it run free.
// The same sum rounds the mapped corners of a track and draws its heights between two stations.
export function smoothest(values: ArrayLike<number>, w: ArrayLike<number>): Float64Array {
	const n = values.length;
	// The matrix has five bands; a, b and c are its diagonal and the two beside it.
	const [a, b, c] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
	const y = new Float64Array(n);
	for (let i = 0; i < n; i++) {
		a[i] = w[i]!;
		y[i] = w[i]! * values[i]!;
	}
	for (let i = 1; i < n - 1; i++) {
		a[i - 1]! += 1;
		a[i]! += 4;
		a[i + 1]! += 1;
		b[i - 1]! -= 2;
		b[i]! -= 2;
		c[i - 1]! += 1;
	}
	// Taken apart into L D Lᵀ in place, then solved forwards and backwards.
	for (let i = 0; i < n; i++) {
		const [d, e, f] = [a[i]!, b[i]!, c[i]!];
		if (i + 1 < n) {
			a[i + 1]! -= (e * e) / d;
			b[i + 1]! -= (e * f) / d;
			y[i + 1]! -= (e / d) * y[i]!;
		}
		if (i + 2 < n) {
			a[i + 2]! -= (f * f) / d;
			y[i + 2]! -= (f / d) * y[i]!;
		}
	}
	for (let i = n - 1; i >= 0; i--) {
		const e = i + 1 < n ? b[i]! * y[i + 1]! : 0;
		const f = i + 2 < n ? c[i]! * y[i + 2]! : 0;
		y[i] = (y[i]! - e - f) / a[i]!;
	}
	return y;
}
