// I-189: an account is one place an identity speaks from: a YouTube channel, an X or Instagram
// handle, a GitHub user, a website, or its Maia City account. This file is the one rule that turns
// a link into an account (its platform, the one URL it is kept under, and its handle), shared by
// the server (ingest, identity.link) and the Identities page. Plain TypeScript: no Svelte, no db.

export type Platform =
	| 'maia'
	| 'youtube'
	| 'x'
	| 'instagram'
	| 'tiktok'
	| 'linkedin'
	| 'github'
	| 'web';

export const PLATFORM_LABEL: Record<Platform, string> = {
	maia: 'Maia City',
	youtube: 'YouTube',
	x: 'X',
	instagram: 'Instagram',
	tiktok: 'TikTok',
	linkedin: 'LinkedIn',
	github: 'GitHub',
	web: 'Website'
};

export type Account = { platform: Platform; url: string; handle: string };

/** Hosts per platform, without www. or m. */
const HOSTS: [Platform, RegExp][] = [
	['youtube', /^(youtube\.com|youtu\.be)$/],
	['x', /^(x\.com|twitter\.com)$/],
	['instagram', /^instagram\.com$/],
	['tiktok', /^tiktok\.com$/],
	['linkedin', /^linkedin\.com$/],
	['github', /^github\.com$/]
];

/** Paths on a platform that are pages of the platform, not accounts. */
const NOT_ACCOUNTS =
	/^(watch|shorts|embed|results|feed|i|intent|home|search|explore|p|reel|reels|stories|settings|login|signup|about|share)$/i;

/** The account a link points at, or null when it names no account (a video, a post, a search). */
export function accountOf(link: string): Account | null {
	let u: URL;
	try {
		u = new URL(link);
	} catch {
		return null;
	}
	if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
	const host = u.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.)/, '');
	const parts = u.pathname.split('/').filter(Boolean);
	const platform = HOSTS.find(([, re]) => re.test(host))?.[0];
	if (!platform) return { platform: 'web', url: `https://${host}`, handle: host };
	const [first, second] = parts;
	if (!first || NOT_ACCOUNTS.test(first)) return null;
	switch (platform) {
		case 'youtube': {
			if (first.startsWith('@')) {
				const h = first.slice(1).toLowerCase();
				return { platform, url: `https://www.youtube.com/@${h}`, handle: `@${h}` };
			}
			if ((first === 'channel' || first === 'c' || first === 'user') && second)
				return {
					platform,
					url: `https://www.youtube.com/${first}/${second}`,
					handle: first === 'channel' ? second : second.toLowerCase()
				};
			return null;
		}
		case 'linkedin': {
			if ((first === 'in' || first === 'company') && second) {
				const h = second.toLowerCase();
				return { platform, url: `https://www.linkedin.com/${first}/${h}`, handle: h };
			}
			return null;
		}
		case 'tiktok': {
			if (!first.startsWith('@')) return null;
			const h = first.slice(1).toLowerCase();
			return { platform, url: `https://www.tiktok.com/@${h}`, handle: `@${h}` };
		}
		default: {
			const h = first.replace(/^@/, '').toLowerCase();
			if (!/^[a-z0-9._-]{1,64}$/.test(h)) return null;
			const site =
				platform === 'x' ? 'x.com' : platform === 'github' ? 'github.com' : 'www.instagram.com';
			return { platform, url: `https://${site}/${h}`, handle: platform === 'github' ? h : `@${h}` };
		}
	}
}

/** The identity kinds. An author read from a link has none until a person says which. */
export const KINDS = ['human', 'agent', 'coop'] as const;
export type IdentityKind = (typeof KINDS)[number];
export const KIND_LABEL: Record<IdentityKind, string> = {
	human: 'Human',
	agent: 'Agent',
	coop: 'Coop'
};
