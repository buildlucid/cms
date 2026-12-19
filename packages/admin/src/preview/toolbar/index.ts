import { previewScripts } from "@lucidcms/client/contract";
import type { PreviewToolbarScript } from "@lucidcms/types";
import { setupToolbar } from "./toolbar.js";

const script: PreviewToolbarScript = { version: 1, setup: setupToolbar };
Object.defineProperty(window, previewScripts.toolbar.key, {
	value: script,
	configurable: true,
});
