// What avenMAIA is doing, for the chat: her tool calls (search, execute) as the real ops
// they run, with enough of each call's input to read what it touches.

export type CallView = { op: string; detail: string };

const MAX_DETAIL = 80;

/** A short, readable summary of an op's input: its scalar fields, first few, trimmed. */
export function inputDetail(input: unknown): string {
	if (!input || typeof input !== 'object') return '';
	const parts = Object.entries(input as Record<string, unknown>)
		.filter(([, v]) => v !== null && ['string', 'number', 'boolean'].includes(typeof v))
		.slice(0, 3)
		.map(([k, v]) => {
			const s = String(v).replace(/\s+/g, ' ');
			return `${k}: ${s.length > 40 ? `${s.slice(0, 39)}...` : s}`;
		});
	const detail = parts.join(', ');
	return detail.length > MAX_DETAIL ? `${detail.slice(0, MAX_DETAIL - 3)}...` : detail;
}

/** The ops one tool call runs: a search, or each op of an execute with its input. */
export function describeCall(tool: string, args: string): CallView[] {
	let parsed: { query?: unknown; calls?: { op?: unknown; input?: unknown }[] } | null = null;
	try {
		parsed = JSON.parse(args || '{}');
	} catch {
		// Cut off or malformed: fall back to the op names it mentions.
		const ops = [...args.matchAll(/"op"\s*:\s*"([\w.]+)"/g)].map((m) => m[1]);
		return ops.length ? ops.map((op) => ({ op, detail: '' })) : [{ op: tool, detail: '' }];
	}
	if (tool === 'search') {
		const q = typeof parsed?.query === 'string' ? parsed.query.trim() : '';
		return [{ op: 'search', detail: q ? `"${q.slice(0, 60)}"` : 'all ops' }];
	}
	const calls = Array.isArray(parsed?.calls) ? parsed.calls : [];
	if (!calls.length) return [{ op: tool, detail: '' }];
	return calls.map((c) => ({
		op: typeof c.op === 'string' ? c.op : tool,
		detail: inputDetail(c.input)
	}));
}

/**
 * What an answer changed, from its steps' op results, never from her text. Null for
 * steps saved before the results were recorded, where the chat cannot know.
 */
export function changeLine(steps: { changed?: string[] }[] = []): string | null {
	if (steps.some((s) => !s.changed)) return null;
	const changes = steps.flatMap((s) => s.changed ?? []);
	return changes.length ? `Changed: ${changes.join(', ')}.` : 'Nothing was changed.';
}
