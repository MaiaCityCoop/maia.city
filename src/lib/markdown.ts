// The one Markdown renderer for text agents write (goals, research, trace, descriptions). Raw HTML
// in it is shown as text, never run; only http(s) links survive. A line break the agent
// wrote stays one, so a Touches list is one file per line.
import { Marked } from 'marked';

const md = new Marked({ gfm: true, breaks: true });
md.use({
	renderer: {
		html: ({ text }) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
	},
	walkTokens(token) {
		if (token.type === 'link' && !/^https?:\/\//.test(token.href)) token.href = '#';
	}
});

export const markdown = (text: string): string => md.parse(text, { async: false }) as string;
