import { withLucid } from "@lucidcms/cloudflare/config";
import { defineConfig } from "cf/config";

export default defineConfig({
	worker: withLucid({
		name: "lucidcms-astro-cloudflare-playground",
		compatibilityDate: "2026-12-08",
		observability: { enabled: true },
	}),
});
