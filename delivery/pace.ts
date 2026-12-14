// I-457: time goes into checks and installation, never into waiting for the clock.
import { LIVE_API_URL } from '../api/urls';

/** Prints how long each phase took, so the next second to save is measured, not guessed. */
export function stopwatch(log: (line: string) => void = console.log) {
	let from = performance.now();
	return (phase: string) => {
		const now = performance.now();
		log(`${((now - from) / 1000).toFixed(1)} s ${phase}`);
		from = now;
	};
}

/**
 * Asks Live to start its next step now. It carries no identity and no order: Live reads its own
 * state and decides. If nobody answers, Live's clock starts the same step within a minute.
 */
export async function wakeLive(send: typeof fetch = fetch) {
	try {
		const r = await send(LIVE_API_URL + '/jobs/advance', {
			method: 'POST',
			redirect: 'error',
			signal: AbortSignal.timeout(15_000)
		});
		console.log('Live asked for its next step:', r.status);
	} catch (error) {
		console.warn('Live not reached, its clock follows:', error instanceof Error ? error.name : '');
	}
}
