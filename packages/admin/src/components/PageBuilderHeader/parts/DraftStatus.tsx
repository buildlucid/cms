import classNames from "classnames";
import {
	TbOutlineAlertCircle,
	TbOutlineCheck,
	TbOutlineCloudCheck,
	TbOutlinePencil,
} from "solid-icons/tb";
import { type Component, Match, Show, Switch } from "solid-js";
import HelpTip from "@/components/HelpTip/HelpTip";
import Spinner from "@/components/Spinner/Spinner";
import type { UseDocumentAutoSave } from "@/hooks/useDocumentAutoSave/useDocumentAutoSave";
import T from "@/translations";

const circumference = 2 * Math.PI * 6.5;

/** Keeps the current draft state next to the document controls, clear of the fields. */
export const DraftStatus: Component<{ draft: UseDocumentAutoSave }> = (
	props,
) => {
	// ----------------------------------------
	// Memos
	const status = () => props.draft.status();
	const failed = () =>
		status() === "invalid" ||
		status() === "checkFailed" ||
		status() === "failed";
	const complete = () => status() === "saved" || status() === "validated";
	const tone = () => {
		if (failed()) return "text-danger";
		if (complete()) return "text-success";
		return "text-muted";
	};

	// ----------------------------------------
	// Functions
	const label = () => {
		switch (status()) {
			case "saving":
				return T()("common.status.saving");
			case "saved":
				return T()("common.status.saved");
			case "validating":
				return T()("common.status.validating");
			case "validated":
				return T()("common.status.validated");
			case "invalid":
				return T()("builder.validation.invalid");
			case "checkFailed":
				return T()("builder.validation.failed");
			case "failed":
				return T()("builder.auto.save.failed");
			case "unsaved":
				return T()("common.unsaved");
			case "enabled":
				return T()("builder.auto.save.enabled");
			case undefined:
				return undefined;
		}
	};

	// ----------------------------------------
	// Render
	const icon = () => (
		<span
			aria-hidden="true"
			class={classNames(
				"flex size-4 shrink-0 items-center justify-center",
				tone(),
			)}
		>
			<Switch fallback={<TbOutlinePencil size={14} />}>
				<Match when={status() === "enabled"}>
					<TbOutlineCloudCheck size={14} />
				</Match>
				<Match when={failed()}>
					<TbOutlineAlertCircle size={14} />
				</Match>
				<Match when={complete()}>
					<TbOutlineCheck size={14} />
				</Match>
				<Match when={props.draft.isDebouncePending()}>
					<svg class="size-4 -rotate-90" viewBox="0 0 20 20">
						<circle
							cx="10"
							cy="10"
							r="6.5"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-dasharray={String(circumference)}
							stroke-dashoffset={
								circumference * (1 - props.draft.debounceProgress())
							}
						/>
					</svg>
				</Match>
				<Match when={status() === "validating" || status() === "saving"}>
					<Spinner size="sm" />
				</Match>
			</Switch>
		</span>
	);

	return (
		<span
			role="status"
			class={classNames(
				"flex max-w-1/2 items-center justify-end text-xs font-normal empty:hidden",
				tone(),
			)}
		>
			<Show when={status()}>
				<span class="hidden @max-[17rem]/builder-title:flex">
					<HelpTip copy={label()}>{icon()}</HelpTip>
				</span>
				<span class="flex min-w-0 items-center gap-1.5 whitespace-nowrap @max-[17rem]/builder-title:sr-only">
					{icon()}
					<span class="truncate">{label()}</span>
				</span>
			</Show>
		</span>
	);
};
