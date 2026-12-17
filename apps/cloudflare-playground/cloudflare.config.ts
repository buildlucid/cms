import { defineConfig } from "cf/config";

// Lucid adds its own entry, bindings, triggers and secrets on top of this, so only declare what Lucid doesn't manage.
export default defineConfig({
	worker: {
		name: "lucidcms-cloudflare-playground",
		compatibilityDate: "2026-12-08",
		observability: { enabled: true },
	},
});
