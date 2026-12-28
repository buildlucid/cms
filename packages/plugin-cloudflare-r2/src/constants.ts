import type { HostedBindings } from "@lucidcms/cloudflare/types";
import packageJson from "../package.json" with { type: "json" };

export const PLUGIN_KEY = "@lucidcms/cloudflare-r2";
export const ADAPTER_KEY = "cloudflare-r2";

export const PACKAGE_INFO = {
	name: packageJson.name,
	version: packageJson.version,
};
export const SUPPORTED_RUNTIME_ADAPTER_KEY = "cloudflare";
export const DEFAULT_R2_BINDING = "LUCID_MEDIA_BUCKET";
/** The binding to the private service Lucid Hosting gives each site. Sites hosted elsewhere have none. */
export const PLATFORM_BINDING = "LUCID_PLATFORM" satisfies keyof HostedBindings;
export const DEFAULT_MAX_UPLOAD_SIZE = 100 * 1024 * 1024;
export const PRESIGNED_URL_EXPIRY = 3600;
export const DEFAULT_PART_SIZE = 8 * 1024 * 1024;
export const INTERNAL_SIGNED_URL_EXPIRY_MS = PRESIGNED_URL_EXPIRY * 1000;
export const STORAGE_UPLOAD_PATH = "cloudflare-r2/upload";
export const STORAGE_DOWNLOAD_PATH = "cloudflare-r2/download";
export const STORAGE_UPLOAD_ROUTE = `/api/v1/${STORAGE_UPLOAD_PATH}`;
export const STORAGE_DOWNLOAD_ROUTE = `/api/v1/${STORAGE_DOWNLOAD_PATH}`;
