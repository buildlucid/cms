import { aiFeatureAccess } from "@ai-feature-access";
import type { ConnectionStatus, Settings } from "@types";
import { createStore } from "solid-js";
import userPreferencesStore from "@/store/userPreferencesStore/userPreferencesStore";

type AiSettings = NonNullable<Settings["ai"]>;

export type AiFeature = keyof AiSettings["features"];

type SiteStoreT = {
	connection: ConnectionStatus | null;
	/** The default locale's website URL, or null when none is configured. */
	siteUrl: string | null;
	/** Each content locale's website URL, keyed by locale code. */
	siteUrls: Record<string, string>;
	ai: AiSettings;
	reset: () => void;
	/** A content locale's website URL, or the default locale's without a locale or a URL of its own. */
	getSiteUrl: (_locale?: string | null) => string | null;
	/** Whether the site and organization allow the feature, regardless of user preferences. */
	hasAiFeature: (_feature: AiFeature) => boolean;
	/** Whether the feature is available and the user has chosen to show AI tools. */
	isAiFeatureEnabled: (_feature: AiFeature) => boolean;
	hasAnyAiFeatureEnabled: () => boolean;
};

const defaultAiSettings = (): AiSettings => ({
	enabled: true,
	features: {
		imageGeneration: true,
		audioGeneration: true,
		altGeneration: true,
		contentTranslation: true,
		customGeneration: true,
		chatTitles: true,
		agents: true,
	},
	memory: { personal: true, shared: true },
	agents: [],
});

const [get, set] = createStore<SiteStoreT>({
	connection: null,
	siteUrl: null,
	siteUrls: {},
	ai: defaultAiSettings(),
	reset() {
		set((state) => {
			state.connection = null;
			state.siteUrl = null;
			state.siteUrls = {};
			state.ai = defaultAiSettings();
		});
	},
	getSiteUrl(locale) {
		return (locale ? this.siteUrls[locale] : undefined) ?? this.siteUrl;
	},
	hasAiFeature(feature) {
		const accessFeature = aiFeatureAccess[feature];
		const access = this.connection?.ai;
		return (
			this.ai.enabled &&
			this.ai.features[feature] &&
			this.connection?.status === "connected" &&
			access?.eligible === true &&
			access.features.includes(accessFeature)
		);
	},
	isAiFeatureEnabled(feature) {
		return !userPreferencesStore.getAiHidden() && this.hasAiFeature(feature);
	},
	hasAnyAiFeatureEnabled() {
		return (
			[
				"agents",
				"imageGeneration",
				"audioGeneration",
				"altGeneration",
				"contentTranslation",
				"customGeneration",
			] as const
		).some((feature) => this.isAiFeatureEnabled(feature));
	},
});

const siteStore = {
	get,
	set,
	setConnection(connection: ConnectionStatus | null) {
		set((state) => {
			state.connection = connection;
		});
	},
	setSite(site: Settings["site"] | undefined) {
		set((state) => {
			state.siteUrl = site?.url ?? null;
			state.siteUrls = site?.locales ?? {};
		});
	},
	setAi(ai: Settings["ai"] | undefined) {
		set((state) => {
			state.ai = ai ?? defaultAiSettings();
		});
	},
};

export default siteStore;
