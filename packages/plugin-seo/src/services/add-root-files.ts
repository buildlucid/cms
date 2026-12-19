import type {
	HttpExtensionRegister,
	ResolvedLucidConfig,
} from "@lucidcms/core/types";

/**
 * Adds an extension serving files at the site's root, such as `/robots.txt`, so a project's own
 * copies win over these on every runtime.
 */
const addRootFiles = (
	draft: ResolvedLucidConfig,
	key: string,
	register: HttpExtensionRegister,
) => {
	draft.http.extensions.unshift({ key, phase: "fallback", register });
};

export default addRootFiles;
