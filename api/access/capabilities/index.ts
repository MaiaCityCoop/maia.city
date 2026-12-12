// I-355: every capability is declared in the file of its area (the name before its first dot),
// with the groups that hold it, so adding one touches that one file. The API ships as one bundle,
// so the areas are imported here statically; this file names areas, never a capability.
// gates/access-per-file.test.ts holds it to the folder: no area missed, none invented.
import actor from './actor.json';
import app from './app.json';
import artifact from './artifact.json';
import billing from './billing.json';
import blob from './blob.json';
import board from './board.json';
import brain from './brain.json';
import ci from './ci.json';
import dashboard from './dashboard.json';
import decision from './decision.json';
import duplicates from './duplicates.json';
import game from './game.json';
import gate from './gate.json';
import harness from './harness.json';
import identity from './identity.json';
import intent from './intent.json';
import job from './job.json';
import maia from './maia.json';
import mail from './mail.json';
import mcp from './mcp.json';
import members from './members.json';
import onboarding from './onboarding.json';
import outside from './outside.json';
import pipeline from './pipeline.json';
import ref from './ref.json';
import release from './release.json';
import rules from './rules.json';
import runtime from './runtime.json';
import stage from './stage.json';
import storage from './storage.json';
import stories from './stories.json';
import todo from './todo.json';
import trace from './trace.json';
import village from './village.json';
import voice from './voice.json';
import webhook from './webhook.json';

export const AREAS: Record<string, Record<string, object>> = {
	actor,
	app,
	artifact,
	billing,
	blob,
	board,
	brain,
	ci,
	dashboard,
	decision,
	duplicates,
	game,
	gate,
	harness,
	identity,
	intent,
	job,
	maia,
	mail,
	mcp,
	members,
	onboarding,
	outside,
	pipeline,
	ref,
	release,
	rules,
	runtime,
	stage,
	storage,
	stories,
	todo,
	trace,
	village,
	voice,
	webhook
};
