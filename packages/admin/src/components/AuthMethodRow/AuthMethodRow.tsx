import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { type Component, Show } from "solid-js";
import RowIcon from "@/components/RowIcon/RowIcon";

interface AuthMethodRowProps {
	icon: JSX.Element;
	title: string;
	/** Shown next to the title, such as a status pill. */
	badge?: JSX.Element;
	detail: string;
	/** Shows the detail as a warning. */
	warning?: boolean;
	action?: JSX.Element;
}

const AuthMethodRow: Component<AuthMethodRowProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div class="flex items-center justify-between gap-2.5 rounded-lg border border-border bg-input p-2">
			<div class="flex min-w-0 items-center gap-2.5">
				<RowIcon>{props.icon}</RowIcon>
				<div class="flex min-w-0 flex-col">
					<span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
						<span class="wrap-anywhere text-sm font-medium text-title">
							{props.title}
						</span>
						{props.badge}
					</span>
					<span
						class={classNames("mt-0.5 wrap-anywhere text-xs", {
							"text-body": !props.warning,
							"text-warning": props.warning,
						})}
					>
						{props.detail}
					</span>
				</div>
			</div>
			<Show when={props.action}>
				{(action) => (
					<div class="flex shrink-0 items-center gap-1 empty:hidden">
						{action()}
					</div>
				)}
			</Show>
		</div>
	);
};

export default AuthMethodRow;
