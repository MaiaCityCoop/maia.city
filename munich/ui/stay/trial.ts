// Every city on a phone is on trial. It leaves a mark before anything heavy begins and takes it away
// when somebody leaves; a mark that is still there the next time means that the browser closed the
// page. Which city opens then is decided in ladder.ts; here is only what is written down, and when.
import { isWeight, type Kept, type Mark } from './ladder';

const MARK = 'munich.trial';
/** The number says which city a phone has learnt this about: one that streams asks for far less, so
 * whatever fell before may try again. */
const KEPT = 'munich.ladder.2';
/** Milliseconds a city has to stand in front of somebody before it is trusted. */
export const TRUSTED = 20_000;

/** Where things are kept: the first that takes them. */
export type Shelves = readonly (Storage | undefined)[];

/** False if this browser keeps nothing. */
function write(shelves: Shelves, key: string, what: unknown): boolean {
	const text = JSON.stringify(what);
	for (const shelf of shelves) {
		try {
			shelf?.setItem(key, text);
			if (shelf?.getItem(key) === text) return true;
		} catch {
			// Full, or switched off: the next one may take it.
		}
	}
	return false;
}

function read(shelves: Shelves, key: string): string | null {
	for (const shelf of shelves) {
		try {
			const text = shelf?.getItem(key);
			if (text) return text;
		} catch {
			// The same.
		}
	}
	return null;
}

function erase(shelves: Shelves, key: string): void {
	for (const shelf of shelves) {
		try {
			shelf?.removeItem(key);
		} catch {
			// A browser that keeps nothing has nothing to take away.
		}
	}
}

function parsed(text: string | null): Record<string, unknown> | null {
	try {
		const told = JSON.parse(text ?? 'null');
		return told && typeof told === 'object' ? told : null;
	} catch {
		return null;
	}
}

/** The mark of the last opening, if it is still there. */
export function readMark(shelves: Shelves): Mark | null {
	const text = read(shelves, MARK);
	if (!text) return null;
	const { rung, when, screen, after, stood, late } = parsed(text) ?? {};
	return {
		// The version before this one wrote down only the name of a finer picture.
		rung: isWeight(rung) ? rung : 'full',
		when: typeof when === 'string' ? when : 'while opening the city',
		screen: typeof screen === 'string' ? screen : 'an older version',
		after: Number(after) || 0,
		late: Number(late) || 0,
		...(stood ? { stood: true } : {})
	};
}

export const eraseMark = (shelves: Shelves): void => erase(shelves, MARK);

export function readKept(shelves: Shelves): Kept {
	const { most, once, last } = (parsed(read(shelves, KEPT)) ?? {}) as Kept;
	return {
		...(isWeight(most) ? { most } : {}),
		...(isWeight(once) ? { once } : {}),
		...(last ? { last } : {})
	};
}

export const writeKept = (shelves: Shelves, kept: Kept): boolean => write(shelves, KEPT, kept);

type Tab = EventTarget & { hidden: boolean };

/** Keeps the mark for as long as the page is open and seen. What the browser closes behind another
 * page has not fallen, and an iPhone says goodbye even to whoever only turns to another app: so the
 * mark goes with every look away and comes back with the next. */
export class Trial {
	private on = true;
	private waiting?: ReturnType<typeof setTimeout>;
	private trusted?: () => void;
	private long = TRUSTED;
	private readonly heard = new AbortController();
	private readonly began = Date.now();

	constructor(
		private readonly shelves: Shelves,
		private mark: Mark,
		page: EventTarget = globalThis,
		private readonly tab: Tab = document
	) {
		const { signal } = this.heard;
		const turns = () => (this.tab.hidden ? this.rests() : this.goesOn());
		tab.addEventListener('visibilitychange', turns, { signal });
		page.addEventListener('pagehide', () => this.rests(), { signal });
		page.addEventListener('pageshow', turns, { signal });
		if (!tab.hidden) this.goesOn();
	}

	/** Still open, and not trusted yet. */
	get young(): boolean {
		return this.on && !this.mark.stood;
	}

	/** What is being done now, before it is done. */
	step(when: string): void {
		this.mark = { ...this.mark, when, after: Math.round((Date.now() - this.began) / 1000) };
		if (this.on && !this.tab.hidden) write(this.shelves, MARK, this.mark);
	}

	/** Everything is built: from now on it only has to go on standing. */
	stands(trusted: () => void, long = TRUSTED): void {
		this.step('soon after the city stood');
		this.trusted = trusted;
		this.long = long;
		this.waits();
	}

	/** Somebody leaves, or the page says itself what went wrong. */
	ends(): void {
		this.rests();
		this.on = false;
		this.heard.abort();
	}

	private rests(): void {
		clearTimeout(this.waiting);
		if (this.on) erase(this.shelves, MARK);
	}

	private goesOn(): void {
		if (!this.on) return;
		write(this.shelves, MARK, this.mark);
		this.waits();
	}

	private waits(): void {
		clearTimeout(this.waiting);
		if (!this.on || !this.trusted || this.tab.hidden) return;
		this.waiting = setTimeout(() => {
			this.mark = { ...this.mark, stood: true };
			this.step('after the city had stood for a while');
			this.trusted?.();
			this.trusted = undefined;
		}, this.long);
	}
}
