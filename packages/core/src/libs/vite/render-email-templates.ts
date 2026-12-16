import type { RenderedTemplates } from "../email/types.js";

/** MJML repeats the same layout in every email. Store each line once and restore the exact HTML when the server module loads. */
const renderEmailTemplates = (templates: RenderedTemplates) => {
	const lines = new Map<string, number>();
	const entries = Object.entries(templates).map(([name, template]) => {
		const html = template.html.split("\n").map((line) => {
			const index = lines.get(line);
			if (index !== undefined) return index;
			const next = lines.size;
			lines.set(line, next);
			return next;
		});
		return [name, { ...template, html }];
	});

	return `const emailLines = ${JSON.stringify([...lines.keys()])};
const emailTemplates = Object.fromEntries(${JSON.stringify(entries)}.map(([name, template]) => [
	name, { ...template, html: template.html.map(index => emailLines[index]).join("\\n") }
]));`;
};

export default renderEmailTemplates;
