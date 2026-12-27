// A value of a shot may stand still or move: then it is a list of marks, each a second of the shot
// and the value it has reached by then, and between two marks it glides with a soft start and end.
export type Marks<T> = readonly (readonly [second: number, value: T])[];
export type Moving<T> = T | Marks<T>;

const marked = <T>(value: Moving<T>): value is Marks<T> =>
	Array.isArray(value) && Array.isArray(value[0]);

const soft = (t: number) => t * t * (3 - 2 * t);

/** The two marks around a second and the share of the glide between them that is done. */
export function marksAt<T>(value: Moving<T>, second: number): { from: T; to: T; share: number } {
	if (!marked(value)) return { from: value, to: value, share: 0 };
	const next = value.findIndex(([at]) => at > second);
	if (next === 0) return { from: value[0]![1], to: value[0]![1], share: 0 };
	const [at, from] = value[next < 0 ? value.length - 1 : next - 1]!;
	if (next < 0) return { from, to: from, share: 0 };
	const [until, to] = value[next]!;
	return { from, to, share: soft((second - at) / (until - at)) };
}

export function numberAt(value: Moving<number>, second: number): number {
	const { from, to, share } = marksAt(value, second);
	return from + (to - from) * share;
}
