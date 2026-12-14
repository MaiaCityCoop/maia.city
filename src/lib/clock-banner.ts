// I-473: the clock cannot report its own stop, so /health says it on every read (null while the
// clock and its watcher run) and every signed-in board page shows it. Plain TypeScript for a gate.

/** Said when the page cannot read /health: silence would read as a running clock. */
export const UNREACHED = 'The API cannot be reached, so a stopped clock is not seen.';

/** What /health's body says: its stopped text, or null when there is none. */
export function clockBanner(health: unknown): string | null {
	const stopped = (health as { stopped?: unknown } | null)?.stopped;
	return typeof stopped === 'string' && stopped ? stopped : null;
}

/** The banner's text: the newest reading, or UNREACHED while the last read failed. */
export const bannerText = (read: { value?: string | null; error: string | null }) =>
	read.error ? UNREACHED : (read.value ?? null);
