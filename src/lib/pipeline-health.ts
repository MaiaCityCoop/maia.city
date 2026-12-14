// I-271: the Pipeline health card under the flows, from pipeline.health: each signal the watcher
// measures, its last value against its threshold. Plain TypeScript, so a gate reads it.

export type HealthSignal = {
	name: string;
	value: number | null;
	threshold: number;
	crossed: boolean;
	evidence: string;
	measured_at: string;
	recorded_at: string | null;
};
export type PipelineHealth = {
	window_hours: number;
	/** I-447: since when the clock or the watcher has not run; null while both do. */
	stopped: string | null;
	signals: HealthSignal[];
};

/** The card's first line when no signal speaks for itself. A stopped watcher calls nothing healthy. */
export function healthHead({ stopped, signals }: PipelineHealth) {
	if (stopped) return { text: stopped, bad: true };
	if (!signals.length || signals.some((s) => s.crossed)) return null;
	return { text: `All ${signals.length} signals are within their thresholds.`, bad: false };
}

/** One line per signal: crossed first, then the rest in the watcher's order. */
export function healthLines(h: PipelineHealth) {
	const rows = [...h.signals].sort((a, b) => Number(b.crossed) - Number(a.crossed));
	return rows.map((s) => ({
		name: s.name,
		crossed: s.crossed,
		why: s.evidence,
		text: `${s.name.replace(/_/g, ' ')}: ${s.value ?? '?'} (threshold ${s.threshold})`
	}));
}
