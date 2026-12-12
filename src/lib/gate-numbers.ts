// The measured numbers of a gate (I-52): one helper draws every trend (the list's sparkline and
// the gate page's chart) and one formats every value. No runtime dependencies, so gates import it.

const round = (n: number) => +n.toFixed(2);

/**
 * SVG polyline points for `values` across a w x h box, oldest left, larger values higher.
 * `also` widens the scale (a limit drawn beside the values stays on the chart); `y` maps any
 * value onto the same scale. Null under two values; a flat series sits in the middle.
 */
export function chart(values: number[], w: number, h: number, also: number[] = []) {
	if (values.length < 2) return null;
	const all = [...values, ...also].filter(Number.isFinite);
	const min = Math.min(...all);
	const max = Math.max(...all);
	const y = (v: number) => (max === min ? round(h / 2) : round(h - ((v - min) / (max - min)) * h));
	const x = (i: number) => round((i / (values.length - 1)) * w);
	return { y, points: values.map((v, i) => `${x(i)},${y(v)}`).join(' ') };
}

/** A measured value as shown: integers as they are, others to at most 3 decimals, '-' for none. */
export function formatValue(v: number | string | null | undefined): string {
	if (v === null || v === undefined || v === '') return '-';
	const n = Number(v);
	if (!Number.isFinite(n)) return '-';
	return Number.isInteger(n) ? String(n) : String(+n.toFixed(3));
}

/** I-117: a trend is drawn only when it shows something: three values or more, not all equal. */
export const worthDrawing = (values: number[]): boolean =>
	values.length >= 3 && values.some((v) => v !== values[0]);

export type GateReading = {
	snapshot: string;
	pass: boolean;
	value: number;
	limit: number | null;
	commit_sha: string;
	at: string;
};

export const readingSource = (r: GateReading) => `Verified snapshot S-${r.snapshot}`;

export type GateHistory = {
	latest: GateReading | null;
	rule: string;
	baseline: number | null;
	verdicts: {
		id: string;
		commit_sha: string;
		ref: string;
		pr_number: number | null;
		value: number;
		limit_value: number;
		pass: boolean;
		judge: string;
		at: string;
		/** I-75: the run log, kept only for a failing verdict. */
		log_hash: string | null;
	}[];
};
