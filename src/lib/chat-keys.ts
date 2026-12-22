// What return does in the avenMAIA chat. On a wide screen Enter sends and Shift+Enter is a
// new line; on a phone (a coarse pointer) return is always a new line and the send button sends.
export const sendsOnEnter = (e: { key: string; shiftKey: boolean }, coarse: boolean) =>
	e.key === 'Enter' && !e.shiftKey && !coarse;
