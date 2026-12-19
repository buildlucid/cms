import { createSignal } from "solid-js";
import userPreferencesStore from "@/store/userPreferencesStore/userPreferencesStore";

const [previewing, setPreviewing] = createSignal(false);
const collapsed = () =>
	previewing() ||
	userPreferencesStore.getSectionOpen("navigation.sidebar") === false;

const navigationStore = {
	previewing,
	setPreviewing,
	collapsed,
	toggle() {
		if (previewing()) return;
		userPreferencesStore.setSectionOpen("navigation.sidebar", collapsed());
	},
};

export default navigationStore;
