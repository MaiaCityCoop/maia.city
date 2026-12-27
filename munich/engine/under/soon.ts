// Gets a station ready while its stairs are still some steps away, so that no frame has to wait:
// the pieces are made one a frame, and their shaders are compiled beside the running picture.
import type { Group } from 'three';

/** How the city compiles something and sends it to the card before it is seen. */
export type Ahead = (object: Group) => Promise<void>;

/** Longer than this nobody waits at the top of a stair, milliseconds. */
const PATIENCE = 1500;

/** Something to make; what it gives back is compiled. */
type Job = () => Group | null;

export class Soon {
	ahead?: Ahead | undefined;
	private readonly asked = new Map<Group, number>();
	private readonly done = new WeakSet<Group>();
	private readonly jobs: Job[] = [];

	constructor(private readonly clock: () => number = () => performance.now()) {}

	/** Something to make, and perhaps to compile, in a frame of its own. */
	add(...jobs: Job[]): void {
		this.jobs.push(...jobs);
	}

	/** Does the next thing on the list. */
	step(): void {
		const made = this.jobs.shift()?.();
		if (made) this.warm(made);
	}

	/** Has a group compiled, once; true when it can be shown without a stutter. */
	warm(group: Group): boolean {
		if (!this.ahead || this.done.has(group)) return true;
		const since = this.asked.get(group);
		if (since !== undefined) return this.clock() - since > PATIENCE;
		this.asked.set(group, this.clock());
		const over = () => {
			this.done.add(group);
			this.asked.delete(group);
		};
		this.ahead(group).then(over, over);
		return false;
	}
}
