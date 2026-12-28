import { flush } from "solid-js";
import { afterEach, expect, test } from "vitest";
import userPreferencesStore from "@/store/userPreferencesStore/userPreferencesStore";
import siteStore from "./siteStore";

afterEach(() => {
	siteStore.get.reset();
	userPreferencesStore.hydrate({});
});

test("drops locale website URLs a later settings load or a reset no longer has", () => {
	const locales = { en: "https://example.com/", fr: "https://example.fr/" };
	siteStore.setSite({ url: "https://example.com/", locales });
	flush();
	expect(siteStore.get.getSiteUrl("fr")).toBe("https://example.fr/");

	siteStore.setSite({
		url: "https://example.com/",
		locales: { en: "https://example.com/" },
	});
	flush();
	expect(siteStore.get.getSiteUrl("fr")).toBe("https://example.com/");

	siteStore.setSite({ url: "https://example.com/", locales });
	siteStore.get.reset();
	flush();
	expect(siteStore.get.siteUrls).toEqual({});
	expect(siteStore.get.getSiteUrl("fr")).toBeNull();
});

test("keeps AI configured while features are hidden or Lucid is disconnected", () => {
	flush();
	expect(siteStore.get.isAiConfigured()).toBe(true);
	expect(siteStore.get.isAiFeatureConfigured("contentTranslation")).toBe(true);
	expect(siteStore.get.hasAnyAiFeature()).toBe(false);

	siteStore.setConnection({
		status: "connected",
		managed: false,
		connection: null,
		organization: null,
		ai: { eligible: true, features: ["agent"] },
		scope: "cms",
		resource: "",
		lastAttempt: null,
		lastVerified: null,
		errorKey: null,
		warning: false,
	});
	userPreferencesStore.hydrate({ aiHidden: true });
	flush();
	expect(siteStore.get.hasAnyAiFeature()).toBe(true);
	expect(siteStore.get.isAiFeatureEnabled("agents")).toBe(false);
	expect(siteStore.get.isAiConfigured()).toBe(true);
});
