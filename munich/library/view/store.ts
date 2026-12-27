// Pictures of things, kept between visits in the browser's own store. Nothing is sent anywhere. A
// browser that keeps nothing (a private window) just draws them again.
const NAME = 'munich-library';
const TABLE = 'pictures';

const done = <T>(request: IDBRequest<T>): Promise<T> =>
	new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});

export class Store {
	private readonly open: Promise<IDBDatabase | null>;

	/** `print` stands for the code the pictures come from; older ones are thrown away. */
	constructor(private readonly print: string) {
		this.open = this.start().catch(() => null);
	}

	private async start(): Promise<IDBDatabase> {
		const request = indexedDB.open(NAME, 1);
		request.onupgradeneeded = () => request.result.createObjectStore(TABLE);
		const base = await done(request);
		const old = base.transaction(TABLE, 'readwrite').objectStore(TABLE);
		const keys = await done(old.getAllKeys());
		for (const key of keys) if (!String(key).startsWith(`${this.print}/`)) old.delete(key);
		return base;
	}

	async get(name: string): Promise<Blob | undefined> {
		const base = await this.open;
		if (!base) return;
		const table = base.transaction(TABLE).objectStore(TABLE);
		return done(table.get(`${this.print}/${name}`)).catch(() => undefined);
	}

	async keep(name: string, picture: Blob): Promise<void> {
		const base = await this.open;
		if (!base) return;
		const table = base.transaction(TABLE, 'readwrite').objectStore(TABLE);
		await done(table.put(picture, `${this.print}/${name}`)).catch(() => {});
	}
}
