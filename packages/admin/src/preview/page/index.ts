import { previewScripts } from "@lucidcms/client/contract";
import type { PreviewPageScript } from "@lucidcms/types";
import { setupPreviewPage } from "./runtime.js";

const script: PreviewPageScript = { version: 1, setup: setupPreviewPage };
Object.defineProperty(window, previewScripts.page.key, {
	value: script,
	configurable: true,
});
