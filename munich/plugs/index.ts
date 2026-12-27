// All plugs of the city. Opening a mix loads just the plugs it names, and building it happens out of
// sight while the old one goes on. A plug that fails gives way to the city's own.
import { type Choices, type Spot, slotsIn, stands } from './choice';
import { type Built, Chosen, type Loaded } from './chosen';
import { BUDGET, type Cost, type Facts, fit, NOTHING, type Slot } from './slot';

/** Loaders by path, '…/<slot>/<name>.json', as find.ts finds them in the folder. */
export type Files = Record<string, () => Promise<any>>;
/** Fetches one plug by its path, '<slot>/<name>'. */
export type Fetch = (path: string) => Promise<{ default: Facts }>;

const listed = (files: Files): Fetch => {
	const byPath = new Map(
		Object.entries(files).map(([path, load]) => [path.match(/[^/]+\/[^/]+(?=\.json$)/)![0], load])
	);
	return async (path) => {
		const load = byPath.get(path);
		if (!load) throw new Error('is not here');
		return load();
	};
};

/**
 * Plugs by their address, so a new one needs no new page, and those of a branch can be tried on the
 * live city. Whatever comes from there is numbers and words, and fit() looks at it first.
 */
export const served =
	(base: string): Fetch =>
	async (path) => {
		if (!/^[\w-]+(\.[\w-]+)*\/[\w-]+$/.test(path)) throw new Error('is no name of a plug');
		const got = await fetch(`${base}/${path}.json`);
		if (!got.ok) throw new Error(`is not at ${base}`);
		return { default: await got.json() };
	};

export const why = (error: unknown) => (error instanceof Error ? error.message : String(error));

type How = {
	/** The most a mix may ask for, and what the city asks for beside the things built here. */
	may?: Cost;
	rest?: Cost;
	/** Hears of all trouble. A tool that films lets it throw, so no wrong picture leaves the house. */
	say?: (trouble: string) => void;
	/** Milliseconds a file may take to arrive. */
	wait?: number;
};

export class Plugs {
	/** All that is built and still held by some mix. */
	readonly built = new Set<Built>();
	readonly rest: Cost;
	readonly say: (trouble: string) => void;
	private readonly may: Cost;
	private readonly wait: number;
	private readonly fetch: Fetch;
	private readonly loaded = new Map<string, Promise<Loaded>>();

	constructor(files: Files | Fetch, { may, rest, say, wait }: How = {}) {
		this.fetch = typeof files === 'function' ? files : listed(files);
		this.may = may ?? BUDGET;
		this.rest = rest ?? NOTHING;
		this.say = say ?? console.warn;
		this.wait = wait ?? 20_000;
	}

	/** Loads what the choices name. For a plug that fails the city's own stands, whatever was before. */
	async open(layers: readonly Choices[], spot: Spot = {}): Promise<Chosen> {
		const loaded = new Map<string, Loaded>();
		const jobs = slotsIn(layers).map(async (slot) => {
			const name = stands(layers, slot, spot);
			if (!name) return;
			const got = await this.load(`${slot}/${name}`).catch((error) => {
				this.say(`${slot}/${name} ${why(error)}`);
			});
			if (got) loaded.set(slot, got);
		});
		await Promise.all(jobs);
		return new Chosen(this, loaded);
	}

	/**
	 * Opens a mix and builds it out of sight. When that fails or asks for too much, the city's own is
	 * built instead: what a second shows never hangs on what was shown before it.
	 */
	async build(
		layers: readonly Choices[],
		spot: Spot,
		work: (next: Chosen) => Promise<void>
	): Promise<Chosen> {
		const next = await this.open(layers, spot);
		try {
			await work(next);
			const over = next.over(this.may);
			// What people have read and sealed is history: it is shown as it was, too heavy ones as well.
			if (over && !next.sealed) throw new Error(over);
			if (over) this.say(over);
			return next;
		} catch (error) {
			next.drop();
			if (!layers.length) throw error;
			this.say(why(error));
			return this.build([], {}, work);
		}
	}

	private load(path: string): Promise<Loaded> {
		let job = this.loaded.get(path);
		if (!job) {
			this.loaded.set(path, (job = this.unpack(path)));
			// What did not arrive is asked for again the next time.
			job.catch(() => this.loaded.delete(path));
		}
		return job;
	}

	private async unpack(path: string): Promise<Loaded> {
		const late = new Promise<never>((_, no) =>
			AbortSignal.timeout(this.wait).addEventListener('abort', () =>
				no(new Error(`did not arrive in ${this.wait / 1000} s`))
			)
		);
		const facts = (await Promise.race([this.fetch(path), late])).default;
		const fitted = new Map<Slot<any>, unknown>();
		return (slot) => {
			if (!fitted.has(slot)) {
				fitted.set(slot, undefined);
				try {
					fitted.set(slot, fit(slot, facts));
				} catch (error) {
					this.say(`${path} ${why(error)}`);
				}
			}
			return fitted.get(slot);
		};
	}
}
