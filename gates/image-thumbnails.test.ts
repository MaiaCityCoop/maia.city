// An image artifact shows its picture. Each stored image (jpeg, png, webp) gets a thumbnail
// when it is added: a JPEG of at most 256 px, smaller than the original, turned upright by EXIF.
// Images stored before get theirs from the backfill pass; one that cannot be read keeps the file
// tile and is not tried again. In the browser, a link that expired is asked for once more, fresh.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readFileSync } from 'node:fs';
import { PhotonImage } from '@cf-wasm/photon/node';
import type { User } from '../api/identity';
import { nextSrc } from '../src/lib/blob-src';

let run: (name: string, input?: object) => Promise<any>;
let sql: (q: string, p?: unknown[]) => Promise<any[]>;
let backfill: () => Promise<{ made: number; none: number; left: number }>;
const fixture = useLocal('thumbs');
const admin: User = { id: 'u-img', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };

beforeAll(async () => {
	sql = fixture.sql;
	const ops = await import('../api/ops');
	const { backfillThumbnails } = await import('../api/ops/thumbnails');
	run = (name, input = {}) => ops.runOp(name, input, admin);
	backfill = () => backfillThumbnails(ops.contextFor(admin));
});

/** A noisy picture, so its original is large, as a photo's is. */
function pixels(width: number, height: number) {
	const data = new Uint8Array(width * height * 4);
	let seed = 7;
	for (let i = 0; i < data.length; i++) {
		seed = (seed * 1103515245 + 12345) & 0x7fffffff;
		data[i] = i % 4 === 3 ? 255 : (seed >> 8) & 255;
	}
	return { width, height, data };
}
const encode = (w: number, h: number, as: (i: PhotonImage) => Uint8Array) => {
	const img = new PhotonImage(pixels(w, h).data, w, h);
	const bytes = as(img);
	img.free();
	return bytes;
};
const jpegOf = (w: number, h: number) => encode(w, h, (i) => i.get_bytes_jpeg(90));
const pngOf = (w: number, h: number) => encode(w, h, (i) => i.get_bytes());
const webpOf = (w: number, h: number) => encode(w, h, (i) => i.get_bytes_webp());
/** One flat colour, 64 x 48: smaller than a thumbnail of it would be. */
const SMALL = (() => {
	const img = new PhotonImage(new Uint8Array(64 * 48 * 4).fill(200), 64, 48);
	const bytes = img.get_bytes();
	img.free();
	return bytes;
})();

/** A JPEG with an EXIF orientation (6: the camera was turned; shown turned 90 degrees). */
function withOrientation(bytes: Uint8Array, o: number) {
	const tiff = [
		0x4d,
		0x4d,
		0,
		42,
		0,
		0,
		0,
		8,
		0,
		1,
		0x01,
		0x12,
		0,
		3,
		0,
		0,
		0,
		1,
		0,
		o,
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		0
	];
	const body = [...Buffer.from('Exif\0\0'), ...tiff];
	const app1 = [0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
	return new Uint8Array([...bytes.subarray(0, 2), ...app1, ...bytes.subarray(2)]);
}

/** The width and height of a stored thumbnail. */
const sizeOf = (hash: string) => {
	const img = PhotonImage.new_from_byteslice(
		readFileSync(`/tmp/maia-thumbs-${process.pid}/blobs/${hash}`)
	);
	const size = [img.get_width(), img.get_height()];
	img.free();
	return size;
};

const put = async (bytes: Uint8Array, contentType: string) =>
	(await run('blob.put', { base64: Buffer.from(bytes).toString('base64'), contentType }))
		.hash as string;

async function addImage(bytes: Uint8Array, type: string, title: string) {
	const blob_hash = await put(bytes, type);
	const { id } = await run('artifact.add', { kind: 'image', title, blob_hash });
	return (await run('artifact.library')).find((r: any) => r.id === id);
}

const thumbOf = async (hash: string) => {
	const [b] = await sql('SELECT size::int AS size, content_type FROM blob WHERE hash = $1', [hash]);
	return b as { size: number; content_type: string };
};

test('a stored jpeg, png and webp each get a JPEG thumbnail of at most 256 px, smaller than the original', async () => {
	for (const [bytes, type, w, h] of [
		[jpegOf(1600, 1200), 'image/jpeg', 256, 192],
		[pngOf(900, 600), 'image/png', 256, 171],
		[webpOf(1200, 800), 'image/webp', 256, 171]
	] as const) {
		const row = await addImage(bytes, type, `Picture ${type}`);
		expect(row.thumbnail_hash, type).toMatch(/^[0-9a-f]{64}$/);
		expect(row.thumbnail_url, type).toBeTruthy();
		const thumb = await thumbOf(row.thumbnail_hash);
		expect(thumb.content_type).toBe('image/jpeg');
		expect(thumb.size).toBeLessThan(bytes.length);
		expect(thumb.size).toBeLessThan(40_000);
		expect(sizeOf(row.thumbnail_hash), type).toEqual([w, h]);
	}
});

test('an image already smaller than a thumbnail is its own', async () => {
	const row = await addImage(SMALL, 'image/png', 'Small');
	expect(row.thumbnail_hash).toBe(row.blob_hash);
});

test('a phone photo stored turned (EXIF orientation 6) gets an upright thumbnail', async () => {
	const row = await addImage(withOrientation(jpegOf(1600, 1200), 6), 'image/jpeg', 'Turned');
	expect(sizeOf(row.thumbnail_hash)).toEqual([192, 256]);
});

test('images stored before get theirs from the backfill; an unreadable one is tried once', async () => {
	const old = await addImage(jpegOf(800, 600), 'image/jpeg', 'Stored before thumbnails');
	await sql('UPDATE artifact SET thumbnail_hash = NULL WHERE id = $1', [old.id]);
	const broken = await addImage(new TextEncoder().encode('not a picture'), 'image/png', 'Broken');
	expect(broken.thumbnail_hash).toBeNull();
	const notes = await put(new TextEncoder().encode('# notes'), 'text/markdown');
	const { id: doc } = await run('artifact.add', {
		kind: 'doc',
		title: 'notes.md',
		blob_hash: notes
	});

	const first = await backfill();
	expect(first.made).toBe(1);
	expect(first.none).toBe(1);
	const rows = await run('artifact.library');
	expect(rows.find((r: any) => r.id === old.id).thumbnail_hash).toMatch(/^[0-9a-f]{64}$/);
	expect(rows.find((r: any) => r.id === broken.id).thumbnail_hash).toBeNull();
	expect(rows.find((r: any) => r.id === doc).thumbnail_hash).toBeNull();
	expect(await backfill()).toEqual({ made: 0, none: 0, left: 0 });
});

test('a picture whose link expired is asked for once more, fresh, then falls back', async () => {
	const asked: string[] = [];
	const fresh = async (h: string) => (asked.push(h), `https://files.example/${h}?fresh`);
	expect(await nextSrc('abc', 1, fresh)).toBe('https://files.example/abc?fresh');
	expect(await nextSrc('abc', 2, fresh)).toBeNull();
	expect(asked).toEqual(['abc']);
	const failing = async () => Promise.reject(new Error('not_found'));
	expect(await nextSrc('abc', 1, failing)).toBeNull();
});

test('the list, the viewer and the chat show stored images the one way (BlobImage)', () => {
	const src = (f: string) => readFileSync(`src/lib/${f}`, 'utf8');
	expect(src('ArtifactLibrary.svelte')).toMatch(/<BlobImage[\s\S]*?hash=\{r\.thumbnail_hash\}/);
	// The viewer shows every file through the one Preview.
	expect(src('ArtifactView.svelte')).toMatch(/<Preview\s+hash=\{r\.blob_hash\}/);
	expect(src('files/Preview.svelte')).toMatch(/kind === 'image'\}\s*<BlobImage \{hash\}/);
	expect(src('ChatImages.svelte')).toMatch(/<BlobImage hash=\{img\.hash\}/);
	for (const f of [
		'ArtifactLibrary.svelte',
		'ArtifactView.svelte',
		'files/Preview.svelte',
		'ChatImages.svelte'
	])
		expect(src(f), f).not.toMatch(/<img /);
});
