import { definePlugin } from "@oxlint/plugins";
import americanEnglish from "./rules/american-english.ts";
import comments from "./rules/comments.ts";
import componentSections from "./rules/component-sections.ts";
import repositoryVariable from "./rules/repository-variable.ts";

/** Lucid's own lint rules, loaded through `jsPlugins` in `.oxlintrc.json`. */
export default definePlugin({
	meta: { name: "lucid" },
	rules: {
		"american-english": americanEnglish,
		comments,
		"component-sections": componentSections,
		"repository-variable": repositoryVariable,
	},
});
