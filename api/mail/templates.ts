// Every mail Maia City sends, as code. Plain text only: no tracking, no remote images.
// Each template is a pure function of its values; api/mail sends what it returns.
export type Templates = {
	otp: { otp: string };
	level2: { name: string };
	invite: { inviter: string; expiresAt: string; url: string };
};
export type TemplateName = keyof Templates;
export type Rendered = { subject: string; text: string };

const SIGN = '\n\navenMAIA, for Maia City\nhttps://maia.city';

export const templates: { [K in TemplateName]: (v: Templates[K]) => Rendered } = {
	otp: ({ otp }) => ({
		subject: `Your Maia City code: ${otp}`,
		text: `Your code is ${otp}.\n\nEnter it in Maia City to add this email to your account. It works for 5 minutes. If you did not ask for it, ignore this mail.${SIGN}`
	}),
	level2: ({ name }) => ({
		subject: 'You are in: welcome to Maia City',
		text: `Hello ${name},\n\nyour email is verified and your sign-up is done.\n\nWhich startup builds the tomorrow you want to live in? Nominate it for the Solarpunk League, as many as you like.${SIGN}`
	}),
	invite: ({ inviter, expiresAt, url }) => ({
		subject: `${inviter} invites you to Maia City`,
		text: `${inviter} invites you to become a citizen of Maia City.\n\nThe invitation holds for 24 hours, until ${expiresAt}. Sign in with your passkey, add this email, and become a citizen here:\n${url}${SIGN}`
	})
};
