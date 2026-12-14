// Live and the local preview enforce the same reviewed thresholds.
export type Op = '>=' | '<=' | '==' | '>' | '<';
export type Rule = { op: Op; target: number };

export function parseRule(rule: string): Rule {
	const m = /^(>=|<=|==|>|<) (-?[0-9.]+)$/.exec(rule.trim());
	if (!m || !Number.isFinite(Number(m[2]))) throw new Error(`bad rule: ${rule}`);
	return { op: m[1] as Op, target: Number(m[2]) };
}

/** Which way is stricter: lower values for <= and <, higher for >= and >, none for ==. */
export const direction = (op: Op): 'lower' | 'higher' | 'exact' =>
	op === '<=' || op === '<' ? 'lower' : op === '>=' || op === '>' ? 'higher' : 'exact';

/** The value a measurement is held to: the rule's target, tightened by the baseline. */
export function limitFor(rule: Rule, baseline: number | null, tolerance = 0): number {
	if (baseline == null) return rule.target;
	const d = direction(rule.op);
	if (d === 'lower') return Math.min(rule.target, baseline * (1 + tolerance));
	if (d === 'higher') return Math.max(rule.target, baseline * (1 - tolerance));
	return rule.target;
}

export function compare(value: number, op: Op, limit: number): boolean {
	switch (op) {
		case '<=':
			return value <= limit;
		case '<':
			return value < limit;
		case '>=':
			return value >= limit;
		case '>':
			return value > limit;
		case '==':
			return value === limit;
	}
}

/** Judges one value: the limit it was held to and whether it passed. */
export function judgeValue(rule: string, value: number, baseline: number | null, tolerance = 0) {
	const r = parseRule(rule);
	const limit = limitFor(r, baseline, tolerance);
	// I-207: a strict rule held to its baseline must still accept the baseline it reached.
	const op = limit === r.target ? r.op : r.op === '<' ? '<=' : r.op === '>' ? '>=' : r.op;
	return { limit, pass: Number.isFinite(value) && compare(value, op, limit) };
}

type Held = { runner: string; rule: string; tolerance: number };
/** A version that would accept what the one before it rejects, by its rule, slack or runner. */
export const isLooserCheck = (next: Held, prev: Held) =>
	next.runner !== prev.runner ||
	isLooser(next.rule, prev.rule) ||
	Number(next.tolerance) > Number(prev.tolerance);

/** True if `value` is strictly better than `baseline` in the rule's direction. */
export function improves(rule: string, value: number, baseline: number | null): boolean {
	const d = direction(parseRule(rule).op);
	if (d === 'exact') return false;
	if (baseline == null) return true;
	return d === 'lower' ? value < baseline : value > baseline;
}

/** True if `next` would accept something `prev` rejects: a looser rule. */
export function isLooser(next: string, prev: string): boolean {
	const a = parseRule(prev);
	const b = parseRule(next);
	// I-207: an exact rule accepts one value; it is looser only if prev rejects that value.
	if (b.op === '==') return !compare(b.target, a.op, a.target);
	const da = direction(a.op);
	if (da !== direction(b.op)) return true;
	if (da === 'lower')
		return b.target > a.target || (b.target === a.target && a.op === '<' && b.op === '<=');
	if (da === 'higher')
		return b.target < a.target || (b.target === a.target && a.op === '>' && b.op === '>=');
	return b.target !== a.target;
}
