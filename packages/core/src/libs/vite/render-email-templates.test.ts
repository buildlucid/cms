import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";
import renderEmailTemplates from "./render-email-templates.js";

test("the generated server module preserves template whitespace, Kiln expressions and metadata", () => {
	const lastModified = "2026-01-01T00:00:00.000Z";
	const templates = {
		welcome: { html: "<main>\r\n\n  {{ name }}\n</main>\n", lastModified },
		invite: { html: "<main>\r\n  `You're invited`\n</main>", lastModified },
		empty: { html: "", lastModified },
	};
	const source = renderEmailTemplates(templates);
	expect(runInNewContext(`${source}\nemailTemplates`)).toEqual(templates);
});
