// The clips of a film: videos that lie over the world for a while. When, the programs that cut the
// film say (cut.ts); here is only which is seen, and how a video stays with the film's clock.

/** `video` is the hash of what engine.video_add kept; it begins `skip` seconds into it, and takes
 * `in` and `out` seconds to come and to go. */
export type VideoClip = Record<'at' | 'seconds' | 'skip' | 'in' | 'out', number> & {
	id: string;
	video: string;
};

/** What is seen at a second of the film: of two at once the one that began last. */
export const clipAt = (clips: readonly VideoClip[], second: number): VideoClip | undefined =>
	clips.filter((c) => second >= c.at && second < c.at + c.seconds).sort((a, b) => b.at - a.at)[0];
/** The video's own second at a second of the film. */
export const inClip = ({ at, skip }: VideoClip, second: number) => skip + second - at;

/** A browser takes a while to start a video, and one that speaks must be on time from its first
 * picture on: it starts so many seconds before it is seen, if it has a beginning that is left out. */
const AHEAD = 1;
export const ahead = ({ skip }: VideoClip) => Math.min(skip, AHEAD);
/** Whether its video runs at a second of the film, seen or about to be. */
export const turnOf = (clip: VideoClip, second: number) =>
	second >= clip.at - ahead(clip) && second < clip.at + clip.seconds;

/** An address that broke may only be too old, unless it is this page's own or was just asked for. */
export const mayBeOld = (url: string, asked: number, now: number) =>
	!url.startsWith('blob:') && now - asked > 60_000;

/** How much of it is seen over the world at a second of the film, 0 to 1. */
export function shareOf(clip: VideoClip, second: number) {
	const into = second - clip.at;
	const come = clip.in ? into / clip.in : 1;
	const go = clip.out ? (clip.seconds - into) / clip.out : 1;
	return Math.min(Math.max(Math.min(come, go), 0), 1);
}

/** So far off somebody went elsewhere in the film, and it goes there at once. A jump takes a browser
 * a while, so what only fell behind catches up by running faster. */
const FAR = 1;
/** Off by less nobody sees it. Beyond, its speed is set once and kept until it is there: a speed set
 * with every picture is what makes a video stutter. */
const SLIP = 0.06;
const THERE = 0.015;
const LATE = 0.25;
/** Not seen yet it may run as fast as it likes: it is on time when it comes into view. */
const UNSEEN = { behind: 2, before: 0.5 };
/** Standing, it shows just the film's picture. */
const STILL = 0.005;
/** Before the end of a video there is still a picture. */
const LAST = 0.05;

type Video = Pick<
	HTMLVideoElement,
	'currentTime' | 'paused' | 'playbackRate' | 'seeking' | 'duration' | 'play' | 'pause'
>;

/** Has a video show its second `to`, running or not. */
export function follow(video: Video, to: number, moving: boolean, seen = true) {
	const end = Number.isFinite(video.duration) ? video.duration - LAST : to;
	const goal = Math.min(Math.max(to, 0), end);
	const off = goal - video.currentTime;
	const runs = moving && to < end;
	if (!runs) {
		if (!video.paused) video.pause();
		// One that played to its end is there already, as near as anybody sees.
		const near = moving ? FAR : STILL;
		if (Math.abs(off) > near && !video.seeking) video.currentTime = goal;
		return;
	}
	// A browser that will not play it shows it picture by picture: it is sent there each time.
	if (video.paused) void video.play().catch(() => undefined);
	if (video.seeking) return;
	if (Math.abs(off) > FAR) video.currentTime = goal;
	const rate = Math.abs(off) > FAR ? 1 : (seen ? speed : unseen)(off, video.playbackRate);
	if (video.playbackRate !== rate) video.playbackRate = rate;
}

const unseen = (off: number) =>
	Math.abs(off) <= THERE ? 1 : off > 0 ? UNSEEN.behind : UNSEEN.before;

/** How fast a video runs that is `off` seconds behind (or before) where it belongs. */
function speed(off: number, now: number) {
	const way = Math.sign(off);
	const closing = now !== 1 && Math.sign(now - 1) === way && Math.abs(off) > THERE;
	if (Math.abs(off) > LATE) return 1 + way * 0.25;
	if (closing) return now;
	return Math.abs(off) > SLIP ? 1 + way * 0.05 : 1;
}
