// I-99: what looks like a credential never enters the shared brain, which every agent reads.
// Shapes of well-known keys, and a named assignment of a long value with a digit in it.
const SECRETS = [
	/-----BEGIN [A-Z ]*PRIVATE KEY-----/,
	/\bAKIA[0-9A-Z]{16}\b/,
	/\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/,
	/\bsk-[A-Za-z0-9_-]{20,}|\bnpg_[A-Za-z0-9]{10,}|\bAIza[\w-]{35}/,
	/\bxox[abprs]-[A-Za-z0-9-]{10,}/,
	/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/,
	/\bpolar_[a-z]{2,4}_[A-Za-z0-9_]{20,}|\bwhsec_[A-Za-z0-9+/=]{24,}/,
	/\bnapi_[A-Za-z0-9]{40,}|\bnrt_[a-z]+_[A-Za-z0-9]{40,}/,
	// A Postmark token is a bare UUID: only its name gives it away.
	/postmark[\w-]*(?:key|token)["'`\]]*\s*[:=,]\s*["'`]?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i,
	/\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]{3,}@/i,
	/(password|passwd|secret|api[_-]?key|token)["']?\s*[:=]\s*["']?(?=[^\s"']*\d)[^\s"']{12,}/i
];

/** True when any string anywhere in the value looks like a secret. */
export function holdsSecret(value: unknown): boolean {
	if (typeof value === 'string') return SECRETS.some((s) => s.test(value));
	if (value && typeof value === 'object') return Object.values(value).some(holdsSecret);
	return false;
}
