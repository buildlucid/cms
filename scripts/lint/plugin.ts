import { definePlugin } from "@oxlint/plugins";
import comments from "./rules/comments.ts";

/** Lucid's own lint rules, loaded through `jsPlugins` in `.oxlintrc.json`. */
export default definePlugin({
	meta: { name: "lucid" },
	rules: { comments },
});
