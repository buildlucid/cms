/** Shared `--remote` help text, kept separate to avoid loading the task server. */
export const remoteOptionDescriptions = {
	/** Built-in commands, whose tasks the runtime can run in the deployment, with its code, config and secrets. */
	deployed:
		"Run on the deployed site where the runtime supports it, such as a Cloudflare Worker",
	/** `lucidcms dev` and plugin commands, which run locally. */
	resources:
		"Connect to the runtime's deployed resources where supported, such as Cloudflare bindings",
};
