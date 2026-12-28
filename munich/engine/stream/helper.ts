// A worker one asks by name: `hire` gives the page an object whose questions are answered by objects
// of the same kind in another thread, one for each part of the city that is built there. Lists of
// numbers change hands without a copy. Where no worker may run, or it does not start, the same
// objects work on the page.

import type { Asked } from '../parcel';

export type Helper<T> = { ask: { [K in keyof T]: Asked<T[K]> }; end(): void };
type Question = { n: number; who: string; what: string; given: unknown[] };
type Answer = { n: number; done?: unknown; failed?: string };
type Any = Record<string, (...given: unknown[]) => unknown>;

/** The memory of every list in an answer, each once. */
export function listsIn(it: unknown, found = new Set<ArrayBuffer>()): ArrayBuffer[] {
	if (ArrayBuffer.isView(it)) found.add(it.buffer as ArrayBuffer);
	else if (it && typeof it === 'object') for (const one of Object.values(it)) listsIn(one, found);
	return [...found];
}

type Door = {
	onmessage: ((e: MessageEvent<Question>) => void) | null;
	postMessage(answer: Answer, lists: Transferable[]): void;
};
/** The worker's side: answers one question after the other. */
export function serve(all: object, door = globalThis as unknown as Door): void {
	door.onmessage = async ({ data: { n, who, what, given } }) => {
		try {
			const done = await (all as Record<string, Any>)[who]![what]!(...given);
			door.postMessage({ n, done }, listsIn(done));
		} catch (error) {
			door.postMessage({ n, failed: String(error) }, []);
		}
	};
}

/** The page's side. `here` makes the objects that do the work if there is no worker; it is asked for
 * them no sooner than that, so a page may fetch them then. */
export function hire<T extends object>(
	address: string | undefined,
	here: () => T | Promise<T>
): Helper<T> {
	const waiting = new Map<
		number,
		{ question: Question; done: (v: unknown) => void; no: (e: Error) => void }
	>();
	let n = 0;
	let own: Promise<Record<string, Any>> | undefined;
	let worker: Worker | undefined;
	const alone = async ({ who, what, given }: Question) => {
		own ??= (async () => (await here()) as unknown as Record<string, Any>)();
		// What did not come over the net is asked for again by the next question.
		own.catch(() => (own = undefined));
		return (await own)[who]![what]!(...given);
	};
	/** Until its first answer nothing is lost if it cannot start: the page does all of it. */
	let answered = false;
	const give = () => {
		worker?.terminate();
		worker = undefined;
		for (const [k, { question, done, no }] of [...waiting]) {
			waiting.delete(k);
			if (answered) no(new Error('the helper stopped'));
			else
				Promise.resolve()
					.then(() => alone(question))
					.then(done, no);
		}
	};
	try {
		if (address) worker = new Worker(address);
	} catch {
		worker = undefined;
	}
	if (worker) {
		worker.onerror = give;
		worker.onmessage = ({ data }: MessageEvent<Answer>) => {
			answered = true;
			const asked = waiting.get(data.n);
			waiting.delete(data.n);
			if (data.failed) asked?.no(new Error(data.failed));
			else asked?.done(data.done);
		};
	}
	const put = async (who: string, what: string, given: unknown[]) => {
		const question = { n: n++, who, what, given };
		if (!worker) return alone(question);
		return new Promise((done, no) => {
			waiting.set(question.n, { question, done, no });
			worker!.postMessage(question);
		});
	};
	const asks = (who: string) =>
		new Proxy(
			{},
			{
				get:
					(_, what: string) =>
					(...given: unknown[]) =>
						put(who, what, given)
			}
		);
	const ask = new Proxy({}, { get: (_, who: string) => asks(who) }) as Helper<T>['ask'];
	return { ask, end: () => worker?.terminate() };
}
