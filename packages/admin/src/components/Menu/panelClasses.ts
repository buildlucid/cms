import classNames from "classnames";

export interface MenuPanelAppearance {
	/** Caps the height at 15rem as well as the available space. */
	compact?: boolean;
	dividers: boolean;
}

export const menuPanelClasses = (props: MenuPanelAppearance) =>
	classNames(
		"floating-panel z-60 min-w-52 max-w-(--kb-popper-content-available-width) overflow-y-auto p-1.5 focus:outline-hidden scrollbar",
		props.compact
			? "max-h-[min(15rem,var(--kb-popper-content-available-height))]"
			: "max-h-(--kb-popper-content-available-height)",
		props.dividers
			? "menu-dividers"
			: "[&_[data-menu-row]+[data-menu-row]]:mt-0.5",
	);
