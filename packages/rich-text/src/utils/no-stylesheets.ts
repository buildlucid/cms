/** Replaces linkedom's stylesheet parser, which rich text never uses and which more than doubles the size of the server build. */
export const parse = (): never => {
	throw new Error("Lucid's rich-text DOM does not parse stylesheets.");
};
