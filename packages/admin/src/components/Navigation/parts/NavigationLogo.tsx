import LogoDark from "@assets/svgs/text-logo-dark.svg?url";
import LogoLight from "@assets/svgs/text-logo-light.svg?url";
import type { Component } from "solid-js";

/** The logo always links back to the admin home. */
export const NavigationLogo: Component<{ onNavigate?: () => void }> = (
	props,
) => {
	// ----------------------------------------
	// Render
	return (
		<a
			href="/admin"
			class="me-auto flex min-h-10 items-center rounded-sm focus-ring"
			onClick={props.onNavigate}
		>
			<img src={LogoLight} alt="Lucid CMS" class="h-4 dark:hidden" />
			<img src={LogoDark} alt="Lucid CMS" class="hidden h-4 dark:block" />
		</a>
	);
};
