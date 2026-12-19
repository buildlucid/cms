import { defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "lucidcms-cloudflare-playground",
		compatibilityDate: "2026-12-08",
		observability: { enabled: true },
	},
});
