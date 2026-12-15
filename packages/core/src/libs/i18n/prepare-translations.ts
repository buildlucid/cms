import type { ResolvedLucidConfig } from "../../types/config.js";
import type { ResourceFile } from "../resources/types.js";
import { loadTranslationSources } from "./load-project-translations.js";
import { createTranslationStore } from "./store.js";
import type { TranslationBundles, TranslationStore } from "./types.js";

export type PrepareTranslationsResult = {
	translationStore: TranslationStore;
	/** Project and plugin overrides, without the core translations already in the runtime. */
	translationBundles: TranslationBundles;
};

/** Loads or accepts merged translation bundles and creates the runtime store. */
const prepareTranslations = async (props: {
	config: ResolvedLucidConfig;
	files?: ResourceFile[];
	bundles?: TranslationBundles;
}): Promise<PrepareTranslationsResult> => {
	const translationBundles =
		props.bundles ?? (await loadTranslationSources({ files: props.files }));
	return {
		translationBundles,
		translationStore: createTranslationStore({
			defaultLocale: props.config.translations.defaultLocale,
			bundles: translationBundles,
		}),
	};
};

export default prepareTranslations;
