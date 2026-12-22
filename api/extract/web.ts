// Any web page, and the adapter every other link falls back to. Metadata from Open Graph,
// Twitter card and <title>; the original is the page's main text (its <article>, else <main>,
// else <body>) as plain Markdown, without scripts, navigation, headers, footers and forms.
// No DOM library: tags are read with patterns, which is enough for metadata and readable text.
import { NetError, textOf } from './net';
import type { Adapter, Metadata } from './types';

const ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' ',
	mdash: '-',
	ndash: '-',
	hellip: '...',
	rsquo: "'",
	lsquo: "'",
	rdquo: '"',
	ldquo: '"'
};

export function decode(s: string): string {
	return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
		if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? all;
		const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
		return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : all;
	});
}

/** Every <meta> tag's property or name, lowercased, to its content. */
export function metaTags(html: string): Map<string, string> {
	const tags = new Map<string, string>();
	for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
		const attr = (name: string) =>
			new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(2).find(Boolean);
		const key = (attr('property') ?? attr('name'))?.toLowerCase();
		const content = attr('content');
		if (key && content && !tags.has(key)) tags.set(key, decode(content).trim());
	}
	return tags;
}

const DROP =
	/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe|template)\b[\s\S]*?<\/\1>/gi;

/** The page's readable text as Markdown: headings, paragraphs and list items, nothing else. */
export function readableText(html: string): string {
	const body =
		/<article\b[\s\S]*<\/article>/i.exec(html)?.[0] ??
		/<main\b[\s\S]*<\/main>/i.exec(html)?.[0] ??
		/<body\b[\s\S]*<\/body>/i.exec(html)?.[0] ??
		html;
	const text = body
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(DROP, '')
		.replace(/<h([1-6])\b[^>]*>/gi, (_, n: string) => `\n\n${'#'.repeat(Number(n))} `)
		.replace(/<li\b[^>]*>/gi, '\n- ')
		.replace(/<(br)\b[^>]*>/gi, '\n')
		.replace(/<\/(p|div|section|h[1-6]|ul|ol|blockquote|pre|table|tr)>/gi, '\n\n')
		.replace(/<[^>]+>/g, '');
	return decode(text)
		.split('\n')
		.map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim())
		.filter((l) => !/^(-|#+)$/.test(l))
		.join('\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

const absolute = (href: string | undefined, base: string) => {
	if (!href) return undefined;
	try {
		return new URL(href, base).href;
	} catch {
		return undefined;
	}
};

export function pageMetadata(html: string, url: string): Metadata {
	const m = metaTags(html);
	const title =
		m.get('og:title') ??
		m.get('twitter:title') ??
		decode(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').trim();
	const author = m.get('author') ?? m.get('article:author');
	const site = m.get('og:site_name') ?? new URL(url).hostname.replace(/^www\./, '');
	// A page credits a profile when its author is a link; otherwise the site speaks.
	const by = [
		author && /^https?:\/\//.test(author)
			? { name: author, url: author }
			: { name: site, url: new URL(url).origin }
	];
	return {
		title: title || new URL(url).hostname,
		blurb: m.get('og:description') ?? m.get('description') ?? m.get('twitter:description'),
		author,
		by,
		publishedAt: m.get('article:published_time'),
		thumbnailUrl: absolute(m.get('og:image') ?? m.get('twitter:image'), url),
		extra: { site }
	};
}

export const web: Adapter = {
	id: 'web',
	kind: 'article',
	match: (url) => url.protocol === 'http:' || url.protocol === 'https:',
	async read(url, ctx) {
		const page = await ctx.get(url.href, { accept: 'text/html,application/xhtml+xml' });
		if (page.status >= 400) throw new NetError(`unreachable: the site answered ${page.status}`);
		if (!/html/i.test(page.contentType)) {
			const name = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? '');
			return { metadata: { title: name || url.hostname }, source: null };
		}
		const html = textOf(page);
		const text = readableText(html);
		return {
			metadata: pageMetadata(html, page.url),
			source: text ? { text, via: 'page' } : null
		};
	}
};
