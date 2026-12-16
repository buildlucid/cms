import { createSignal } from "solid-js";
import userPreferencesStore from "@/store/userPreferencesStore/userPreferencesStore";

//* Preview always uses the rail without overwriting the browser's saved sidebar size.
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
