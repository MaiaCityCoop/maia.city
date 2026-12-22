// The account system's side of onboarding (live, api/auth.ts). A passkey account starts
// with a placeholder address (<id>@passkey.invalid); Better Auth's emailOTP change-email flow puts
// a verified email on the same user. The token then carries it, so every environment (next) knows
// the person is at level 2 without accounts of its own. The code mail goes out through live's
// Postmark server; the level 2 mail is next's own (api/ops/onboarding.ts).

const PLACEHOLDER = /@passkey\.invalid$/;

/** The claims a verified, real email adds to live's JWT; nothing otherwise. */
export function emailClaims(user: { email?: string | null; emailVerified?: boolean | null }) {
	if (!user.emailVerified || !user.email || PLACEHOLDER.test(user.email)) return {};
	return { email: user.email, email_verified: true as const };
}

/**
 * emailOTP's sender: the code goes out by the email-code flow's actor, through the op
 * mail.code run as the account system's declared principal: no person, no role to act with.
 */
export async function sendCode(data: { email: string; otp: string; type: string }) {
	// Loaded at call time: the ops import this module's index (levels), so a static import is a cycle.
	const { runSystem } = await import('../ops');
	await runSystem('accounts', 'mail.code', { email: data.email, otp: data.otp });
}
