// I-355: every capability is declared in the file of its area (the name before its first dot),
// with the groups that hold it, so adding one touches that one file. The API ships as one bundle,
// so the areas are imported here statically; this file names areas, never a capability.
// gates/access-per-file.test.ts holds it to the folder: no area missed, none invented.
import actor from './actor.json';
import app from './app.json';
import artifact from './artifact.json';
import billing from './billing.json';
import blob from './blob.json';
import brain from './brain.json';
import dashboard from './dashboard.json';
import game from './game.json';
import identity from './identity.json';
import job from './job.json';
import maia from './maia.json';
import mail from './mail.json';
import mcp from './mcp.json';
import members from './members.json';
import onboarding from './onboarding.json';
import outside from './outside.json';
import storage from './storage.json';
import stories from './stories.json';
import village from './village.json';
import voice from './voice.json';
import webhook from './webhook.json';

export const AREAS: Record<string, Record<string, object>> = {
	actor,
	app,
	artifact,
	billing,
	blob,
	brain,
	dashboard,
	game,
	identity,
	job,
	maia,
	mail,
	mcp,
	members,
	onboarding,
	outside,
	storage,
	stories,
	village,
	voice,
	webhook
};
