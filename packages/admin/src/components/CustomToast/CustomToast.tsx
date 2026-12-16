import { Toast, toaster } from "@kobalte/core/toast";
import classNames from "classnames";
import { TbOutlineX } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import ActionIcon, {
	type ActionIconName,
} from "@/components/ActionIcon/ActionIcon";
import AlertIcon from "@/components/Alert/parts/AlertIcon";
import Button from "@/components/Button/Button";
import { getButtonClasses } from "@/components/Button/classes";
import T from "@/translations";

export interface ToastOptions {
	title: string;
	message?: string;
	/** @default "info" */
	status?: "success" | "error" | "warning" | "info";
	/** In milliseconds. */
	duration?: number;
	/** Shown in place of the status glyph, for toasts about something specific, such as a link. */
	icon?: ActionIconName;
	/** A button under the message that runs `onClick` and closes the toast, such as undoing what it reports. */
	action?: { label: string; icon?: ActionIconName; onClick: () => void };
}

/** Hovering or focusing the region pauses dismissal. Allow more time to read errors and use actions. */
const CustomToast: Component<ToastOptions & { toastId: number }> = (props) => {
	// ----------------------------------------
	// Memos
	const tone = () =>
		props.status === "error" ? "danger" : (props.status ?? "info");
	const duration = () => {
		if (props.duration !== undefined) return props.duration;
		if (props.action) return 12000;
		return props.message || props.status === "error" ? 7000 : 3500;
	};

	// ----------------------------------------
	// Render
	return (
		<Toast
			as="div"
			data-toast
			data-prevent-dialog-dismiss
			priority={props.status === "error" ? "high" : "low"}
			toastId={props.toastId}
			duration={duration()}
			style={{ "touch-action": "pan-y" }}
			class="pointer-events-auto relative flex w-fit min-w-0 max-w-full shrink-0 max-h-[min(20rem,40dvh)] items-start gap-2.5 overflow-y-auto overscroll-contain scrollbar rounded-xl border border-border bg-card ps-3.5 pe-2.5 py-3 text-sm shadow-floating focus-ring data-opened:animate-enter data-closed:animate-leave"
		>
			<span
				aria-hidden="true"
				class={classNames("flex h-5 shrink-0 items-center justify-center", {
					"text-icon": props.icon,
					"text-success": !props.icon && tone() === "success",
					"text-danger": !props.icon && tone() === "danger",
					"text-warning": !props.icon && tone() === "warning",
					"text-info": !props.icon && tone() === "info",
				})}
			>
				<Show
					when={props.icon}
					fallback={<AlertIcon variant={tone()} size={16} />}
				>
					{(icon) => <ActionIcon icon={icon()} size={16} />}
				</Show>
			</span>
			<div class="min-w-0 flex-1 wrap-anywhere">
				<Toast.Title class="text-sm font-medium leading-5 text-title">
					{props.title}
				</Toast.Title>
				<Show when={props.message}>
					<Toast.Description class="mt-1 text-ui text-body">
						{props.message}
					</Toast.Description>
				</Show>
				<Show when={props.action}>
					{(action) => (
						<div class="mt-2.5 flex">
							<Button
								type="button"
								variant="secondary"
								size="xs"
								onClick={() => {
									action().onClick();
									toaster.dismiss(props.toastId);
								}}
							>
								<Show when={action().icon}>
									{(icon) => <ActionIcon icon={icon()} size={12} />}
								</Show>
								{action().label}
							</Button>
						</div>
					)}
				</Show>
			</div>
			<div class="sticky top-0 -my-1 -me-1 shrink-0 pointer-coarse:-my-1.5">
				<Toast.CloseButton
					class={getButtonClasses({
						variant: "toolbar",
						size: "xs",
						shape: "square",
					})}
					aria-label={T()("common.close")}
				>
					<TbOutlineX size={14} aria-hidden="true" />
				</Toast.CloseButton>
			</div>
			<Show when={props.action}>
				<Toast.ProgressTrack class="absolute inset-x-0 bottom-0 h-0.5">
					<Toast.ProgressFill class="h-full w-(--kb-toast-progress-fill-width) bg-title/20" />
				</Toast.ProgressTrack>
			</Show>
		</Toast>
	);
};
export default CustomToast;
