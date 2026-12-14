// What the address says about the Brain view. The router reads it on every page, so it stands apart
// from brain.ts, which comes with the view when it is opened (I-463).
export const KINDS = ['memories', 'beliefs', 'journal', 'notes', 'handoffs'] as const;
export type Kind = (typeof KINDS)[number];
/** I-114: screens beside the lists: the day-by-day log, an agent's questions, upkeep and settings. */
export const SCREENS = ['log', 'questions', 'hours', 'settings'] as const;
export type Screen = (typeof SCREENS)[number];

/** ?k=<kind> and ?m=<memory id> keep the open tab and memory in the URL. */
export function readBrainRoute(search: string): { kind: Kind | Screen; memory: string | null } {
	const p = new URLSearchParams(search);
	const k = p.get('k') as Kind | Screen | null;
	const known = k && ((KINDS as readonly string[]).includes(k) || SCREENS.includes(k as Screen));
	return { kind: known ? k : 'memories', memory: p.get('m') };
}
