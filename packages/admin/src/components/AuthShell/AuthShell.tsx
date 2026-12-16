import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import type { Component } from "solid-js";

const AuthShell: Component<{
	children?: JSX.Element;
	width?: "auth" | "consent" | "wide";
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div class="flex min-h-dvh bg-sidebar p-2 md:p-4">
			<main class="blur-background flex min-w-0 grow items-center justify-center rounded-xl border border-line bg-background">
				<div
					class={classNames(
						"mx-auto w-full min-w-0 px-4 py-8 sm:px-8 sm:py-12",
						{
							"max-w-md": props.width === "auth" || props.width === undefined,
							"max-w-205": props.width === "consent",
						},
					)}
				>
					{props.children}
				</div>
			</main>
		</div>
	);
};

export default AuthShell;
