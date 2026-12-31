// What our storage holds, as the Artifacts page shows it: shelves by type, tags within them.
import type { IconName } from '../Icon.svelte';

export type FileType = 'image' | 'video' | 'audio' | 'code' | 'document' | 'other';
export type StoredFile = {
	hash: string;
	name: string | null;
	type: FileType;
	tags: string[];
	films: string[];
	size: number;
	content_type: string;
	created_at: string;
	/** The artifact it belongs to, if somebody put it on the list. */
	artifact: string | null;
	/** A link for an hour, to a picture, video or sound. */
	url: string | null;
};
export type Shelf = { type: FileType; tag: string | null; files: number; size: number };

export const TYPES: { type: FileType; name: string; icon: IconName }[] = [
	{ type: 'video', name: 'Videos', icon: 'play' },
	{ type: 'audio', name: 'Audio', icon: 'sound' },
	{ type: 'image', name: 'Images', icon: 'frame' },
	{ type: 'code', name: 'Code', icon: 'cube' },
	{ type: 'document', name: 'Documents', icon: 'note' },
	{ type: 'other', name: 'Other', icon: 'file' }
];
export const iconOf = (type: FileType) => TYPES.find((t) => t.type === type)?.icon ?? 'file';

const FORMATS: Record<string, string> = {
	'audio/mpeg': 'MP3',
	'audio/mp4': 'M4A',
	'image/jpeg': 'JPG',
	'image/svg+xml': 'SVG',
	'text/plain': 'Text',
	'text/markdown': 'Markdown',
	'text/typescript': 'TypeScript',
	'application/octet-stream': 'File'
};
/** "MP3", "PNG", "WASM": the format as people say it. */
export function formatOf(contentType: string) {
	const type = contentType.split(';')[0];
	return FORMATS[type] ?? type.split('/').at(-1)!.replace(/^x-/, '').toUpperCase();
}
/** An address of a file itself, in the place of an artifact's id. */
export const isHash = (id: string) => /^[0-9a-f]{64}$/.test(id);
export const isInvoice = (f: StoredFile) => f.tags.includes('Invoice');

export type Shelved = { type: FileType; name: string; icon: IconName; files: number; size: number };
/** The shelves that hold something, in our order, each with its tags. */
export const shelved = (rows: readonly Shelf[]): (Shelved & { tags: Shelf[] })[] =>
	TYPES.flatMap((t) => {
		const whole = rows.find((r) => r.type === t.type && r.tag === null);
		if (!whole) return [];
		const tags = rows.filter((r) => r.type === t.type && r.tag !== null);
		return [{ ...t, files: whole.files, size: whole.size, tags }];
	});
