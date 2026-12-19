import { createContext } from "solid-js";
import type DocumentSelectDrawer from "@/components/DocumentSelectDrawer/DocumentSelectDrawer";
import type MediaSelectDrawer from "@/components/MediaSelectDrawer/MediaSelectDrawer";
import type UserSelectDrawer from "@/components/UserSelectDrawer/UserSelectDrawer";

/** The select drawers entity filters open. The app provides them, since each drawer has filters of its own. */
export const EntityDrawersContext = createContext<{
	DocumentSelectDrawer: typeof DocumentSelectDrawer;
	MediaSelectDrawer: typeof MediaSelectDrawer;
	UserSelectDrawer: typeof UserSelectDrawer;
}>();
