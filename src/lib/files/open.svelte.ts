// Which shelf of the Artifacts page is open; it stays so while one looks at a file and comes back.
import type { FileType } from './files';

class Open {
	/** A type's files, the links, or null: all shelves at a glance. */
	shelf = $state<FileType | 'links' | null>(null);
	tag = $state<string | null>(null);

	go(shelf: FileType | 'links' | null, tag: string | null = null) {
		this.shelf = shelf;
		this.tag = tag;
	}
}
export const open = new Open();
