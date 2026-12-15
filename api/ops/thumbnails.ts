// I-284: an image artifact's thumbnail, made once on the server from the stored image: at most
// 256 px on its longest side, a JPEG of a few KB, so the Artifacts list never loads an original.
// The one place it is made: when an image artifact is added (attach, in ./artifacts) and by the
// backfill pass (the thumbnails actor's tick, I-320) for images stored before. Anything it cannot read gives null,
// and the list shows the file tile.
import { storeBlob } from './blob-store';
import type { OpContext } from './registry';

/** The longest side of a thumbnail, in pixels. */
const THUMB_SIZE = 256;
/** Images claiming more pixels than this are not decoded (a few bytes can claim a huge canvas). */
const MAX_PIXELS = 50_000_000;
const QUALITY = 78;

// Photon (png, jpeg, webp, gif in one wasm module, no native binary for Neon Functions) is loaded
// at call time: compiling its 1.5 MB of wasm on import would slow every cold start of the API.
const photon = () => import('@cf-wasm/photon/node');

type Size = { width: number; height: number };
type Marker = { at: number; marker: number; len: number };

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u32be = (b: Uint8Array, i: number) => ((u16be(b, i) << 16) | u16be(b, i + 2)) >>> 0;
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const text = (b: Uint8Array, from: number, to: number) =>
	String.fromCharCode(...b.subarray(from, to));

/** A JPEG's segments up to its image data. */
function markers(b: Uint8Array): Marker[] {
	const out: Marker[] = [];
	for (let i = 2; i + 4 < b.length && b[i] === 0xff && b[i + 1] !== 0xda; ) {
		const len = u16be(b, i + 2);
		out.push({ at: i, marker: b[i + 1], len });
		i += 2 + len;
	}
	return out;
}

/** The canvas an image's header claims, read before decoding; null when it cannot be read. */
function claimedSize(b: Uint8Array): Size | null {
	if (b[0] === 0x89 && text(b, 1, 4) === 'PNG')
		return { width: u32be(b, 16), height: u32be(b, 20) };
	if (text(b, 0, 3) === 'GIF') return { width: b[6] | (b[7] << 8), height: b[8] | (b[9] << 8) };
	if (text(b, 0, 4) === 'RIFF' && text(b, 8, 12) === 'WEBP') return webpSize(b);
	if (b[0] === 0xff && b[1] === 0xd8) {
		const sof = markers(b).find((m) => m.marker >= 0xc0 && m.marker <= 0xcf && m.marker !== 0xc4);
		return sof ? { width: u16be(b, sof.at + 7), height: u16be(b, sof.at + 5) } : null;
	}
	return null;
}

function webpSize(b: Uint8Array): Size | null {
	const chunk = text(b, 12, 16);
	if (chunk === 'VP8X') return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
	if (chunk === 'VP8 ')
		return { width: (b[26] | (b[27] << 8)) & 0x3fff, height: (b[28] | (b[29] << 8)) & 0x3fff };
	if (chunk !== 'VP8L') return null;
	const v = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0;
	return { width: (v & 0x3fff) + 1, height: ((v >>> 14) & 0x3fff) + 1 };
}

/** EXIF orientation (1-8) of a JPEG, 1 when it has none: phones store photos turned. */
function orientationOf(b: Uint8Array): number {
	const app1 = markers(b).find((m) => m.marker === 0xe1 && text(b, m.at + 4, m.at + 8) === 'Exif');
	if (!app1) return 1;
	const t = app1.at + 10;
	const le = b[t] === 0x49;
	const u16 = (k: number) => (le ? b[k] | (b[k + 1] << 8) : u16be(b, k));
	const ifd = t + (le ? (u16(t + 4) | (u16(t + 6) << 16)) >>> 0 : u32be(b, t + 4));
	const entries = ifd + 2 <= b.length ? u16(ifd) : 0;
	for (let e = 0; e < entries && ifd + 14 + e * 12 <= b.length; e++) {
		const at = ifd + 2 + e * 12;
		if (u16(at) !== 0x0112) continue;
		const o = u16(at + 8);
		return o >= 1 && o <= 8 ? o : 1;
	}
	return 1;
}

/** Where source (x, y) of a w x h picture lands once an EXIF orientation is applied. */
const PLACE: ((x: number, y: number, w: number, h: number) => [number, number])[] = [
	(x, y) => [x, y],
	(x, y) => [x, y],
	(x, y, w) => [w - 1 - x, y],
	(x, y, w, h) => [w - 1 - x, h - 1 - y],
	(x, y, _w, h) => [x, h - 1 - y],
	(x, y) => [y, x],
	(x, y, _w, h) => [h - 1 - y, x],
	(x, y, w, h) => [h - 1 - y, w - 1 - x],
	(x, y, w) => [y, w - 1 - x]
];

/**
 * Turns RGBA pixels upright by an EXIF orientation and lays transparency on white (a JPEG keeps
 * none, and a transparent screenshot would turn black).
 */
function upright(data: Uint8Array, w: number, h: number, o: number) {
	const swap = o >= 5 && o <= 8;
	const W = swap ? h : w;
	const H = swap ? w : h;
	const place = PLACE[o] ?? PLACE[1];
	const out = new Uint8Array(W * H * 4);
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++) {
			const [X, Y] = place(x, y, w, h);
			const k = (y * w + x) * 4;
			const t = (Y * W + X) * 4;
			const a = data[k + 3] / 255;
			for (let c = 0; c < 3; c++) out[t + c] = Math.round(data[k + c] * a + 255 * (1 - a));
			out[t + 3] = 255;
		}
	return { data: out, width: W, height: H };
}

/**
 * A JPEG thumbnail of a stored image (png, jpeg, webp, gif: its first frame), or null when the
 * bytes are no image it can read or claim too large a canvas.
 */
async function makeThumbnail(bytes: Uint8Array) {
	const size = claimedSize(bytes);
	if (!size || size.width * size.height > MAX_PIXELS) return null;
	const { PhotonImage, resize, SamplingFilter } = await photon();
	const img = PhotonImage.new_from_byteslice(bytes);
	const scale = Math.min(1, THUMB_SIZE / Math.max(img.get_width(), img.get_height()));
	const w = Math.max(1, Math.round(img.get_width() * scale));
	const h = Math.max(1, Math.round(img.get_height() * scale));
	const small = resize(img, w, h, SamplingFilter.Triangle);
	const turned = upright(small.get_raw_pixels(), w, h, orientationOf(bytes));
	const out = new PhotonImage(turned.data, turned.width, turned.height);
	const jpeg = out.get_bytes_jpeg(QUALITY);
	for (const i of [img, small, out]) i.free();
	return { bytes: jpeg, type: 'image/jpeg' as const, width: turned.width, height: turned.height };
}

/**
 * The thumbnail blob of a stored image: one another artifact of the same bytes already has, a new
 * one, or the image itself when it is already smaller than a thumbnail would be. Null for a blob
 * that is no image or cannot be read.
 */
export async function thumbnailFor(ctx: OpContext, blobHash: string): Promise<string | null> {
	const [blob] = await ctx.db.query<{ content_type: string; known: string | null }>(
		`SELECT b.content_type,
		        (SELECT a.thumbnail_hash FROM artifact a
		          WHERE a.blob_hash = b.hash AND a.thumbnail_hash IS NOT NULL LIMIT 1) AS known
		 FROM blob b WHERE b.hash = $1`,
		[blobHash]
	);
	if (!blob?.content_type.startsWith('image/')) return null;
	if (blob.known) return blob.known;
	const bytes = await ctx.files.get(`blobs/${blobHash}`);
	// an image photon cannot read keeps the file tile: it is no error of the request that stored it
	const thumb = bytes && (await makeThumbnail(bytes).catch(() => null));
	if (!thumb) return null;
	// a small original is its own thumbnail: a smaller picture than it cannot be made
	return thumb.bytes.length < bytes.length ? storeBlob(ctx, thumb.bytes, thumb.type) : blobHash;
}

/**
 * Gives image artifacts stored without a thumbnail theirs, oldest first, until `budgetMs` is spent.
 * One that cannot be read is marked (meta.thumbnail = 'none') so it is not tried again. Counts out.
 */
export async function backfillThumbnails(ctx: OpContext, { budgetMs = 20_000, limit = 50 } = {}) {
	const started = Date.now();
	const rows = await ctx.db.query<{ id: string; blob_hash: string }>(
		`SELECT a.id, a.blob_hash FROM artifact a JOIN blob b ON b.hash = a.blob_hash
		 WHERE a.thumbnail_hash IS NULL AND b.content_type LIKE 'image/%'
		   AND coalesce(a.meta->>'thumbnail', '') <> 'none'
		 ORDER BY a.created_at, a.id LIMIT $1`,
		[limit]
	);
	const done: { id: string; thumb: string | null }[] = [];
	for (const r of rows) {
		if (Date.now() - started > budgetMs) break;
		done.push({ id: r.id, thumb: await thumbnailFor(ctx, r.blob_hash) });
	}
	await ctx.db.query(
		`UPDATE artifact a
		 SET thumbnail_hash = u.thumb,
		     meta = CASE WHEN u.thumb IS NULL THEN a.meta || '{"thumbnail":"none"}' ELSE a.meta END
		 FROM unnest($1::uuid[], $2::text[]) AS u(id, thumb) WHERE a.id = u.id`,
		[done.map((d) => d.id), done.map((d) => d.thumb)]
	);
	const made = done.filter((d) => d.thumb).length;
	return { made, none: done.length - made, left: rows.length - done.length };
}
