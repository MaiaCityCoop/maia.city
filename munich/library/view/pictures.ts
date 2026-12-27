// Small pictures of things, drawn once and then kept in the browser. Whoever comes back sees the
// wall at once: nothing of the 3D code is fetched before a picture is missing or something moves.
import type { Gallery } from './gallery';
import type { Size } from './studio';
import { Store } from './store';
import { nameOf, type Source, type Thing, type Wish } from './thing';

export class Pictures {
	private readonly store: Store;
	private readonly kept = new Map<string, Promise<string>>();

	constructor(
		source: Source,
		readonly gallery: () => Promise<Gallery>
	) {
		this.store = new Store(source.print);
	}

	/** The address of a thing's small picture: kept from last time, or drawn now, one by one. */
	of(thing: Thing, wish: Wish, size: Size): Promise<string> {
		const name = `${nameOf(thing, wish)}/${size.width}x${size.height}`;
		let address = this.kept.get(name);
		if (!address) {
			address = this.fetch(name, thing, wish, size);
			address.catch(() => this.kept.delete(name));
			this.kept.set(name, address);
		}
		return address;
	}

	private async fetch(name: string, thing: Thing, wish: Wish, size: Size): Promise<string> {
		const old = await this.store.get(name);
		if (old) return URL.createObjectURL(old);
		const gallery = await this.gallery();
		const blob = await gallery.picture(thing, wish, size);
		void this.store.keep(name, blob);
		return URL.createObjectURL(blob);
	}

	dispose(): void {
		for (const address of this.kept.values())
			void address.then((a) => URL.revokeObjectURL(a)).catch(() => {});
	}
}
