// The text of avenMAIA's answer as the chat shows it: models often open a round with
// blank lines, and the bubble is white-space: pre-wrap, so those lines would show as space.

/** A message without its leading and trailing blank lines; inner lines and indentation stay. */
export const tidy = (text: string) => text.replace(/^(?:[ \t]*\r?\n)+/, '').trimEnd();

/** The answer being written: each round tidied, empty rounds left out, joined by a blank line. */
export const streamText = (rounds: { text: string }[]) =>
	rounds
		.map((r) => tidy(r.text))
		.filter(Boolean)
		.join('\n\n');
