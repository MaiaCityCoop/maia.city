// The one address check for a 'public' service. An address is read as bytes, and an IPv4
// address carried inside IPv6 (mapped ::ffff:0:0/96, compatible ::/96, NAT64 64:ff9b::/96, 6to4
// 2002::/16) is judged as the IPv4 address it reaches. egress() asks it for every address it dials
// (api/services/transport.ts), so no caller has a check of its own.
import { isIP } from 'node:net';

/** A refused destination: not on the public internet, or a link carrying credentials. */
export class NotPublic extends Error {
	constructor(why = 'not_public') {
		super(why);
	}
}

const v4Bytes = (ip: string) => ip.split('.').map(Number);

/** The 16 bytes of an IPv6 address (isIP(ip) === 6), a trailing dotted IPv4 part included. */
function v6Bytes(ip: string): number[] {
	let text = ip.toLowerCase();
	const dotted = /(\d+\.\d+\.\d+\.\d+)$/.exec(text)?.[1];
	if (dotted) {
		const [a, b, c, d] = v4Bytes(dotted);
		text = `${text.slice(0, -dotted.length)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
	}
	const [head, tail] = text.includes('::') ? text.split('::') : [text, undefined];
	const groups = (s: string | undefined) => (s ? s.split(':').map((g) => parseInt(g, 16)) : []);
	const front = groups(head);
	const back = groups(tail);
	const all =
		tail === undefined
			? front
			: [...front, ...Array(8 - front.length - back.length).fill(0), ...back];
	return all.flatMap((g) => [g >> 8, g & 0xff]);
}

function privateV4([a, b, c]: number[]): boolean {
	return (
		a === 0 || // this network
		a === 10 ||
		a === 127 ||
		a >= 224 || // multicast, reserved, broadcast
		(a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
		(a === 169 && b === 254) || // link-local, cloud metadata
		(a === 172 && b >= 16 && b <= 31) ||
		(a === 192 && b === 168) ||
		(a === 192 && b === 0 && (c === 0 || c === 2)) || // IETF protocol, TEST-NET-1
		(a === 198 && (b === 18 || b === 19)) || // benchmarking
		(a === 198 && b === 51 && c === 100) || // TEST-NET-2
		(a === 203 && b === 0 && c === 113) // TEST-NET-3
	);
}

const zero = (bytes: number[], from: number, to: number) => bytes.slice(from, to).every((x) => !x);

/** The IPv4 address an IPv6 address reaches, when it carries one. */
function embeddedV4(b: number[]): number[] | null {
	if (zero(b, 0, 10) && b[10] === 0xff && b[11] === 0xff) return b.slice(12); // mapped
	if (zero(b, 0, 12)) return b.slice(12); // compatible, :: and ::1 included
	if (b[0] === 0 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b && zero(b, 4, 12))
		return b.slice(12); // NAT64 well-known prefix
	if (b[0] === 0x20 && b[1] === 0x02) return b.slice(2, 6); // 6to4
	return null;
}

function privateV6(b: number[]): boolean {
	const v4 = embeddedV4(b);
	if (v4) return privateV4(v4);
	return (
		(b[0] & 0xfe) === 0xfc || // unique local fc00::/7 (fd00:ec2::254, the metadata address)
		(b[0] === 0xfe && (b[1] & 0xc0) >= 0x80) || // link-local fe80::/10, site-local fec0::/10
		b[0] === 0xff || // multicast
		(b[0] === 0 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b) || // NAT64 local-use 64:ff9b:1::/48
		(b[0] === 0x01 && zero(b, 1, 8)) || // discard 100::/64
		(b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x0d && b[3] === 0xb8) || // documentation
		(b[0] === 0x20 && b[1] === 0x01 && b[2] === 0 && b[3] === 0) // Teredo: hides its IPv4 address
	);
}

/** True only for an address on the public internet; a name or anything unreadable is not. */
export function isPublic(address: string): boolean {
	const ip = address.replace(/^\[|\]$/g, '');
	const kind = isIP(ip);
	if (kind === 4) return !privateV4(v4Bytes(ip));
	if (kind === 6) return !privateV6(v6Bytes(ip));
	return false;
}

/** Throws NotPublic unless the URL is http(s) without credentials and a literal address is public. */
export function assertPublicUrl(url: URL) {
	if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new NotPublic('not_http');
	if (url.username || url.password) throw new NotPublic('not_public: credentials in the link');
	const host = url.hostname.replace(/^\[|\]$/g, '');
	if (isIP(host) && !isPublic(host)) throw new NotPublic();
}
