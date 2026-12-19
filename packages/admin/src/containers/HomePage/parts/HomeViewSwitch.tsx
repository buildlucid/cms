import { TbOutlineLayoutGrid, TbOutlineWand } from "solid-icons/tb";
import type { Component } from "solid-js";
import Tabs from "@/components/Tabs/Tabs";
import userPreferencesStore from "@/store/userPreferencesStore/userPreferencesStore";
import T from "@/translations";
import { getHomeView } from "@/utils/home-view";

/** Switches Home between the chat box and the overview, and remembers the choice. */
const HomeViewSwitch: Component = () => {
	// ----------------------------------------
	// Render
	return (
		<Tabs.Root
			size="sm"
			label={T()("home.view.label")}
			value={getHomeView()}
			onChange={userPreferencesStore.setHomeView}
			items={[
				{
					value: "ask",
					label: T()("home.view.ask"),
					icon: <TbOutlineWand size={14} />,
				},
				{
					value: "overview",
					label: T()("home.view.overview"),
					icon: <TbOutlineLayoutGrid size={14} />,
				},
			]}
		/>
	);
};

export default HomeViewSwitch;
