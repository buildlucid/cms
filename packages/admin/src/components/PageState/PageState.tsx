import { dynamic, type JSX } from "@solidjs/web";
import classnames from "classnames";
import { type Component, Show } from "solid-js";
import HaloIcon from "@/components/HaloIcon/HaloIcon";

export interface PageStateProps {
	/** An icon shown on a dotted halo above the title. */
	icon?: JSX.Element;
	/** Use 1 when the state replaces the entire page, including its heading. */
	headingLevel?: 1 | 2;
	title?: string;
	description?: string;
	actions?: JSX.Element;
	class?: string;
}

const PageState: Component<PageStateProps & { variant: "empty" | "error" }> = (
	props,
) => {
	// ----------------------------------------
	// Memos
	const Heading = dynamic(() => (props.headingLevel === 1 ? "h1" : "h2"));

	// ----------------------------------------
	// Render
	return (
		<div
			data-empty-state={props.variant === "empty" || undefined}
			data-error-state={props.variant === "error" || undefined}
			class={classnames(
				"flex min-w-0 items-center-safe justify-center",
				props.class,
			)}
		>
			<div class="page-state-content">
				<Show when={props.icon}>
					{(icon) => <HaloIcon class="mb-3">{icon()}</HaloIcon>}
				</Show>
				<div
					role={props.variant === "error" ? "alert" : "status"}
					class="max-w-96 text-pretty wrap-anywhere"
				>
					<Heading class="text-base font-semibold text-balance">
						{props.title}
					</Heading>
					<Show when={props.description}>
						<p class="mt-1 text-sm">{props.description}</p>
					</Show>
				</div>
				<Show when={props.actions}>
					{(actions) => (
						<div class="mt-4 flex flex-wrap items-center justify-center gap-2">
							{actions()}
						</div>
					)}
				</Show>
			</div>
		</div>
	);
};

export default PageState;
