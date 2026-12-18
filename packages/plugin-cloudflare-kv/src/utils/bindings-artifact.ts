import type { CloudflareBindingsArtifact } from "@lucidcms/cloudflare/types";
import { KV_SERVICE_EXPORT, PACKAGE_INFO } from "../constants.js";
import type { PluginOptions } from "../types.js";

/** Creates the bindings artifact the Cloudflare runtime adds to its Worker, with the entrypoint `--remote` uses for a namespace without an ID. */
export const createBindingsArtifact = (
	options: PluginOptions,
): CloudflareBindingsArtifact => ({
	type: "cloudflare:bindings",
	custom: {
		bindings: {
			kv: {
				...(options.binding && { binding: options.binding }),
				...(options.namespaceId && { namespaceId: options.namespaceId }),
				service: {
					exportName: KV_SERVICE_EXPORT,
					module: `${PACKAGE_INFO.name}/worker`,
				},
			},
		},
	},
});
