// I-473: the clock cannot report its own stop, so /health says it on every read (null while the
// clock and its watcher run) and every signed-in board page shows it. Plain TypeScript for a gate.

/** What the banner says, from /health's body: its stopped text, or null when there is none. */
export function clockBanner(health: unknown): string | null {
	const stopped = (health as { stopped?: unknown } | null)?.stopped;
	return typeof stopped === 'string' && stopped ? stopped : null;
}
