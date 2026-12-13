// PGlite (local, sessions, CI): server-sent events from the local API.
import type { LiveHandle, LiveStatus, LiveSubscription } from './types';

type Snapshot<Row> = { rows: Row[]; status: LiveStatus; error: string | null };

export function streamSubscription<Row>(
	first: Extract<LiveHandle, { kind: 'stream' }>,
	refetch: () => Promise<LiveHandle>
): LiveSubscription<Row> {
	let state: Snapshot<Row> = { rows: [], status: 'connecting', error: null };
	let xmax = 0n;
	const listeners = new Set<(s: Snapshot<Row>) => void>();
	const waiters = new Set<{ txid: bigint; resolve: () => void }>();
	let source: EventSource | undefined;
	let closed = false;

	const emit = (next: Partial<Snapshot<Row>>) => {
		state = { ...state, ...next };
		for (const l of listeners) l(state);
	};

	const open = (url: string) => {
		source = new EventSource(url);
		source.onmessage = (e) => {
			const msg = JSON.parse(e.data) as { rows: Row[]; xmax: string };
			xmax = BigInt(msg.xmax);
			emit({ rows: msg.rows, status: 'live', error: null });
			for (const w of waiters) if (w.txid < xmax) w.resolve(), waiters.delete(w);
		};
		source.onerror = async () => {
			// The capability expired or the API restarted: get a fresh one and reconnect.
			source?.close();
			if (closed) return;
			emit({ status: 'stale' });
			try {
				const h = await refetch();
				if (h.kind !== 'stream') throw new Error('live transport changed');
				setTimeout(() => !closed && open(h.url), 1000);
			} catch (err) {
				emit({ status: 'error', error: String(err) });
			}
		};
	};
	open(first.url);

	return {
		onChange(listener) {
			listeners.add(listener);
			listener(state);
			return () => listeners.delete(listener);
		},
		awaitTxId(txid, timeoutMs) {
			const t = BigInt(txid);
			if (t < xmax) return Promise.resolve();
			return new Promise((resolve, reject) => {
				const w = { txid: t, resolve };
				waiters.add(w);
				setTimeout(() => waiters.delete(w) && reject(new Error('timeout')), timeoutMs);
			});
		},
		close() {
			closed = true;
			source?.close();
			emit({ status: 'closed' });
		}
	};
}
