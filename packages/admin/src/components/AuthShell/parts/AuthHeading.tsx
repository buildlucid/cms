import type { ParentComponent } from "solid-js";
import ThemeLogoIcon from "@/components/ThemeLogoIcon/ThemeLogoIcon";

const AuthHeading: ParentComponent<{ title: string }> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<header class="mb-7 text-center wrap-anywhere">
			<ThemeLogoIcon class="mx-auto mb-5 h-8" />
			<h1 class="mb-1.5 text-balance text-2xl font-semibold tracking-tight">
				{props.title}
			</h1>
			<p class="text-pretty text-sm text-muted">{props.children}</p>
		</header>
	);
};

export default AuthHeading;
