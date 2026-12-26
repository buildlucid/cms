import { type Accessor, createContext } from "solid-js";
import type { createMenuFocus } from "./createMenuFocus";

export interface MenuContextValue {
	/** Coordinates row focus and the open submenu within this panel. */
	focus?: ReturnType<typeof createMenuFocus>;
	dividers: Accessor<boolean>;
	/** Escape inside a submenu closes the whole menu. */
	onEscape: () => void;
	/** Continue from the root trigger when tabbing out of any menu level. */
	onTab: (_event: KeyboardEvent) => void;
	/** Return focus before an action opens a dialog that needs a stable trigger. */
	focusTrigger: () => void;
}

/** Lets nested menus match their parent's settings. */
export const MenuContext = createContext<MenuContextValue>({
	dividers: () => false,
	onEscape: () => {},
	onTab: () => {},
	focusTrigger: () => {},
});
