import * as z from "zod";

const RuntimeAdapterSchema = z.object({
	key: z.string(),
	/** Opaque artifact types the runtime consumes from database adapters and plugins. */
	artifactTypes: z.array(z.string()).optional(),
	/** Module whose default export is the runtime's `RuntimeViteIntegration`, loaded by `@lucidcms/core/vite`. */
	vite: z.string().optional(),
	/** Published package metadata for update checks. */
	package: z.object({ name: z.string(), version: z.string() }).optional(),
});

export default RuntimeAdapterSchema;
