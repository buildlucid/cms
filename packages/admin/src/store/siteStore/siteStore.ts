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
	/** Whether the config turns the feature on, regardless of the connection and user preferences. */
	isAiFeatureConfigured: (_feature: AiFeature) => boolean;
	/** Whether the config turns any AI feature on. */
	isAiConfigured: () => boolean;
	/** Whether the site and organization allow the feature, regardless of user preferences. */
	hasAiFeature: (_feature: AiFeature) => boolean;
	/** Whether the site and organization allow any AI feature. */
	hasAnyAiFeature: () => boolean;
	/** Whether the feature is available and the user has chosen to show AI tools. */
	isAiFeatureEnabled: (_feature: AiFeature) => boolean;
};

const aiFeatures = [
	"agents",
	"imageGeneration",
	"audioGeneration",
	"altGeneration",
	"contentTranslation",
	"customGeneration",
] as const satisfies readonly AiFeature[];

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
	isAiFeatureConfigured(feature) {
		return this.ai.enabled && this.ai.features[feature];
	},
	isAiConfigured() {
		return aiFeatures.some((feature) => this.isAiFeatureConfigured(feature));
	},
	hasAiFeature(feature) {
		const access = this.connection?.ai;
		return (
			this.isAiFeatureConfigured(feature) &&
			this.connection?.status === "connected" &&
			access?.eligible === true &&
			access.features.includes(aiFeatureAccess[feature])
		);
	},
	hasAnyAiFeature() {
		return aiFeatures.some((feature) => this.hasAiFeature(feature));
	},
	isAiFeatureEnabled(feature) {
		return !userPreferencesStore.getAiHidden() && this.hasAiFeature(feature);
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
