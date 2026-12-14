// What a new delivery tool says to the person who signs it. The tool runs and judges every check, so
// it is signed alone; the checks themselves are on the release card (I-467).
export type Policy = {
	id: string;
	digest: string;
	base: string;
	runner: string;
	policy: string;
	mode: 'install' | 'tool';
	checks: number;
	/** The words for the hashes; the digest covers them too. */
	about: {
		intent: { name: string; title: string; description: string } | null;
		/** The delivery tool of today. */
		tool: string | null;
	};
};

/** What signing does. It never releases anything. */
export const effect = ({ checks }: Policy) =>
	`The new tool runs the same ${checks} checks. This releases nothing.`;

/** Live's refusal in words; null when no answer came, so nobody knows yet whether it was signed. */
export function refusal(code: string, status: number) {
	if (!code || status >= 500 || status === 408) return null;
	switch (code.split(':')[0]) {
		case 'delivery_busy':
			return 'A release is on its way. Sign this once it is live.';
		case 'no_passkeys':
		case 'not_your_passkey':
			return 'Sign in with the account that registered your passkey.';
		case 'bad_signature':
			return 'Live did not accept this passkey. Nothing was signed.';
		case 'stale_review':
		case 'stale_policy':
		case 'stale_policy_base':
		case 'policy_changed':
		case 'checks_travel':
		case 'no_challenge':
			return 'This change is no longer the one you read. Nothing was signed. Close it and review it again.';
		default:
			return 'Live refused this change. Nothing was signed.';
	}
}

/** The start of the digest, short enough to compare by eye with the trusted job's log. */
export const checkCode = (digest: string) => `code ${digest.slice(0, 4)} ${digest.slice(4, 8)}`;
