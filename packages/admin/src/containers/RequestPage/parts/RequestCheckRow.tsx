import { dynamic, type JSX } from "@solidjs/web";
import classNames from "classnames";
import {
	TbOutlineAlertCircle,
	TbOutlineAlertTriangle,
	TbOutlineCheck,
	TbOutlineClock,
	TbOutlineArrowDown,
	TbOutlineArrowUpRight,
} from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import { isModifiedClick } from "@/utils/navigation";

type CheckTone = "success" | "warning" | "danger" | "pending";

const checkIcons: Record<CheckTone, Component<{ size?: number }>> = {
	success: TbOutlineCheck,
	warning: TbOutlineAlertTriangle,
	danger: TbOutlineAlertCircle,
	pending: TbOutlineClock,
};

export const RequestCheckRow: Component<{
	tone: CheckTone;
	title: string;
	description?: JSX.Element;
	href?: string;
	/** Shown under the description, such as a button that resolves the check. */
	action?: JSX.Element;
	/** Shown beside the check, such as a checkbox that marks it done. */
	control?: JSX.Element;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const ToneIcon = dynamic(() => checkIcons[props.tone]);

	// ----------------------------------------
	// Render
	return (
		<li class="flex items-start gap-3 px-4 py-3">
			<span
				class={classNames(
					"flex size-6 shrink-0 items-center justify-center rounded-full border",
					{
						"border-success-low-border bg-success-low text-success-low-foreground":
							props.tone === "success",
						"border-warning-low-border bg-warning-low text-warning-low-foreground":
							props.tone === "warning",
						"border-danger-low-border bg-danger-low text-danger-low-foreground":
							props.tone === "danger",
						"border-border bg-background text-icon": props.tone === "pending",
					},
				)}
			>
				<ToneIcon size={10} />
			</span>
			<div class="min-w-0 grow">
				<p class="wrap-anywhere text-sm font-medium text-subtitle">
					<Show when={props.href} fallback={props.title}>
						{(href) => {
							const LinkIcon = dynamic(() =>
								href().startsWith("#")
									? TbOutlineArrowDown
									: TbOutlineArrowUpRight,
							);
							return (
								<a
									href={href()}
									onClick={(event) => {
										if (!href().startsWith("#") || isModifiedClick(event)) {
											return;
										}
										document
											.getElementById(href().slice(1))
											?.focus({ preventScroll: true });
									}}
									class="inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-sm text-subtitle underline-offset-2 hover:text-title hover:underline focus-ring"
								>
									<span class="min-w-0">{props.title}</span>
									<LinkIcon
										class="shrink-0 text-icon"
										size={14}
										aria-hidden="true"
									/>
								</a>
							);
						}}
					</Show>
				</p>
				<Show when={props.description}>
					{(description) => (
						<p class="mt-0.5 wrap-anywhere text-sm text-muted">
							{description()}
						</p>
					)}
				</Show>
				<Show when={props.action}>
					{(action) => (
						<div class="mt-3 flex flex-wrap items-center gap-2">{action()}</div>
					)}
				</Show>
			</div>
			<Show when={props.control}>
				{(control) => (
					<div class="flex shrink-0 items-center self-center">{control()}</div>
				)}
			</Show>
		</li>
	);
};
