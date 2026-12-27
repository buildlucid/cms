import type { Translator } from "../../../libs/i18n/types.js";

/** Looks up a job in its owner's admin translations, falling back to its key. */
const getJobLabel = (translate: Translator, key: string) => {
	const [owner, name] = key.split(":");
	const scope = owner === "core" ? owner : `plugin.${owner}`;
	return translate(`admin:${scope}.jobs.${name}.label`, {
		defaultMessage: key,
	});
};

export default getJobLabel;
