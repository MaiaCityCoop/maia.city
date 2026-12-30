// The clips of a film: videos that lie over the world for a while. When, the programs that cut the
// film say (cut.ts); here is only which is seen, and how a video stays with the film's clock.

/** `video` is the hash of what engine.video_add kept; it begins `skip` seconds into it. */
export type VideoClip = { id: string; video: string; at: number; seconds: number; skip: number };

/** What is seen at a second of the film: of two at once the one that began last. */
export const clipAt = (clips: readonly VideoClip[], second: number): VideoClip | undefined =>
	clips.filter((c) => second >= c.at && second < c.at + c.seconds).sort((a, b) => b.at - a.at)[0];
/** The video's own second at a second of the film. */
export const inClip = ({ at, skip }: VideoClip, second: number) => skip + second - at;

/** So far off it goes there at once; nearer, it catches up unseen by running faster or slower. */
const FAR = 0.3;
const NEAR = 0.02;
/** Before the end of a video there is still a picture. */
const LAST = 0.05;

type Video = Pick<
	HTMLVideoElement,
	'currentTime' | 'paused' | 'playbackRate' | 'seeking' | 'duration' | 'play' | 'pause'
>;

/** Has a video show its second `to`, running or not. */
export function follow(video: Video, to: number, moving: boolean) {
	const end = Number.isFinite(video.duration) ? video.duration - LAST : to;
	const goal = Math.min(Math.max(to, 0), end);
	const off = goal - video.currentTime;
	const runs = moving && to < end;
	if (!runs) {
		if (!video.paused) video.pause();
		if (Math.abs(off) > NEAR / 4 && !video.seeking) video.currentTime = goal;
		return;
	}
	// A browser that will not play it shows it picture by picture: it is sent there each time.
	if (video.paused) void video.play().catch(() => undefined);
	if (video.seeking) return;
	if (Math.abs(off) > FAR) video.currentTime = goal;
	video.playbackRate = Math.abs(off) > NEAR && Math.abs(off) <= FAR ? 1 + off * 0.5 : 1;
}
