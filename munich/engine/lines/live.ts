// The door between the traffic and the boards at the stops. Whoever moves the trams and buses puts
// a function here that tells when they really come; without it the boards show the timetable.
import type { Kind, Stand } from '.';

export type Coming = {
	line: string;
	kind: Kind;
	/** What its sign says. */
	to: string;
	/** Seconds until it stands at the stop; below 0 while it is there. */
	in: number;
};
export const live: {
	next: ((stand: Stand) => Coming[]) | null;
	/** Seconds of the day as the traffic counts them. */
	now: (() => number) | null;
} = { next: null, now: null };
