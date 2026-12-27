// The last step of signing in: from a passkey that worked to somebody who is inside.

/** When a token ends, in seconds. Its middle part is base64url, which atob alone cannot read. */
export function expiryOf(token: string): number {
	const middle = token.split('.')[1]!.replaceAll('-', '+').replaceAll('_', '/');
	return (JSON.parse(atob(middle)) as { exp: number }).exp;
}

/** Asks who is there right after signing in. Without an answer the form would only come back, as if
 * the passkey had been wrong; so it says what happened. */
export async function arrive<T>(boot: () => Promise<T>): Promise<T> {
	try {
		return await boot();
	} catch (why) {
		console.warn('signed in, but not let in:', why);
		throw new Error('Your passkey worked, but the city did not answer. Try again in a moment.');
	}
}
