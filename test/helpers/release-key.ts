import { isoCBOR } from '@simplewebauthn/server/helpers';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import type { Local } from './local';
const sha = (data: string | Buffer) => createHash('sha256').update(data).digest();

// Local ES256 authenticator. The assertion follows the browser format and is
// verified by the production WebAuthn code against the registered public key.
export async function register(sql: Local['sql'], user: string, id = 'test-snapshot-key') {
	const { config } = await import('../../api/config');
	const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
	const { x, y } = publicKey.export({ format: 'jwk' });
	const cose = isoCBOR.encode(
		new Map<number, number | Buffer>([
			[1, 2],
			[3, -7],
			[-1, 1],
			[-2, Buffer.from(x!, 'base64url')],
			[-3, Buffer.from(y!, 'base64url')]
		])
	);

	await sql(
		'CREATE TABLE IF NOT EXISTS passkey(id text primary key,"publicKey" text,"userId" text,"credentialID" text,counter int,transports text)'
	);
	await sql(
		'INSERT INTO passkey(id,"publicKey","userId","credentialID",counter) VALUES ($1,$2,$3,$1,0)',
		[id, Buffer.from(cose).toString('base64'), user]
	);
	return (challenge: string, origin = config.signOrigins[0]) => {
		const auth = Buffer.concat([sha(config.rpID), Buffer.from([5, 0, 0, 0, 1])]);
		const client = Buffer.from(
			JSON.stringify({ type: 'webauthn.get', challenge, origin, crossOrigin: false })
		);
		return {
			id,
			rawId: id,
			type: 'public-key',
			clientExtensionResults: {},
			response: {
				authenticatorData: auth.toString('base64url'),
				clientDataJSON: client.toString('base64url'),
				signature: sign('sha256', Buffer.concat([auth, sha(client)]), privateKey).toString(
					'base64url'
				)
			}
		};
	};
}
