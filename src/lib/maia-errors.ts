// What the chat says when a turn fails: one plain sentence, never a route or a code, and
// whether the typed message is put back to be sent again.
const SAID: Record<string, { text: string; keep: boolean }> = {
	ai_busy: {
		text: 'avenMAIA is busy right now; your message is kept, send it again in a moment.',
		keep: true
	},
	ai_unavailable: {
		text: 'avenMAIA is not connected in this environment (she runs on live).',
		keep: true
	},
	unverified_answer: { text: 'An answer failed verification, so nothing was done.', keep: true },
	// She may already have acted: sending it again could do it twice.
	stream_broken: {
		text: 'The connection dropped while avenMAIA worked; check the board for what she did.',
		keep: false
	}
};

export const chatError = (code: string) =>
	SAID[code] ?? {
		text: 'avenMAIA could not answer; your message is kept, send it again.',
		keep: true
	};
