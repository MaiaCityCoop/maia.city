// How Postmark proves its webhooks are Postmark's. The sync gives each webhook (and the
// inbound hook) HTTP basic auth whose password is derived from the server token both sides hold
// (POSTMARK_MAIL_KEY in CI, POSTMARK_SERVER_TOKEN in the API), so no further secret is needed.
// The receiving route (the inbox intent) compares it in constant time.
import { createHmac } from 'node:crypto';

export const WEBHOOK_USER = 'postmark';

export function postmarkWebhookAuth(serverToken: string) {
	const password = createHmac('sha256', serverToken)
		.update('maia.city postmark webhook')
		.digest('hex');
	return { Username: WEBHOOK_USER, Password: password };
}
