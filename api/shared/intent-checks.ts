// I-463: what verifying an intent's current commit showed, as intent.get answers it.
export type CheckResult = {
	gate: string | null;
	name: string | null;
	title: string;
	passed: boolean | null;
	value: number | null;
	rule: string | null;
	runner: string | null;
	baseline: number | null;
};
export type IntentChecks = {
	/** The general checks: every one of the verification but the intent's own. */
	total: number;
	state: 'waiting' | 'passed' | 'failed';
	at: string | null;
	snapshot: string | null;
	run: string | null;
	own: CheckResult[];
	/** How many general checks failed; `failed` names the first of them. */
	failures: number;
	failed: CheckResult[];
};
