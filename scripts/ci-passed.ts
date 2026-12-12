// I-68: CI passed on main. Tells live's judge, which records the commit's tree (asked of GitHub)
// and posts 'maia ci' on it, so promotions into next and live do not run CI again. Sends no input:
// the token names the commit.
import { callLive } from './live-call';
const r = await callLive<{ commit: string; tree: string }>('ci.passed', {});
console.log(`The judge recorded CI's pass on ${r.commit.slice(0, 7)} (tree ${r.tree.slice(0, 7)})`);
