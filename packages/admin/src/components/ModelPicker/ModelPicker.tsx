import { Popover } from "@kobalte/core/popover";
import type { JSX } from "@solidjs/web";
import classnames from "classnames";
import {
	TbOutlineChevronDown,
	TbOutlineRotateClockwise2,
} from "solid-icons/tb";
import {
	type Component,
	createMemo,
	For,
	Match,
	Show,
	Switch,
	createUniqueId,
} from "solid-js";
import { composerTriggerClasses } from "@/components/ComposerTriggerLabel/classes";
import HelpTip from "@/components/HelpTip/HelpTip";
import Spinner from "@/components/Spinner/Spinner";
import { LayerContext, useLayer } from "@/hooks/useLayer/useLayer";
import T from "@/translations";
import { focusPanel } from "@/utils/focus-panel";

type ModelPickerOption = {
	id: string;
	name: string;
	description: string;
};

/** Shows a toolbar model picker with loading feedback and retry on errors. */
const ModelPicker: Component<{
	/** Groups the model radios, so each picker on a page needs its own. */
	name: string;
	models?: ModelPickerOption[];
	/** The model checked in the list. */
	value?: string;
	/** The trigger label's model, which may differ from the checked model while saving. */
	triggerValue?: string;
	onSelect: (_modelId: string) => void;
	open: boolean;
	onOpenChange: (_open: boolean) => void;
	loading?: boolean;
	error?: boolean;
	onRetry?: () => void;
	disabled?: boolean;
	/** Shown on the trigger after the model name, such as a reasoning effort. */
	triggerEnd?: string;
	/** Shown above the list, such as a note that the saved model was removed. */
	notice?: JSX.Element;
	/** Shown below the list, such as further settings for the checked model. */
	footer?: JSX.Element;
	class?: string;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const parentLayer = useLayer();
	const descriptionId = createUniqueId();

	// ----------------------------------------
	// Memos
	const layer = () => Math.max(70, (parentLayer?.() ?? 0) + 1);
	const triggerName = createMemo(() => {
		const id = props.triggerValue ?? props.value;
		return props.models?.find((model) => model.id === id)?.name;
	});

	// ----------------------------------------
	// Render
	return (
		<Popover
			modal
			placement="top-end"
			gutter={8}
			open={props.open}
			onOpenChange={(next) => {
				if (next && props.error) {
					props.onRetry?.();
					return;
				}
				props.onOpenChange(next);
			}}
		>
			<Popover.Trigger
				type="button"
				class={classnames(
					composerTriggerClasses,
					"min-w-0 max-w-56 px-1.5 disabled:opacity-50",
					props.class,
				)}
				aria-describedby={
					props.error && !props.loading ? descriptionId : undefined
				}
				disabled={props.disabled || props.loading}
			>
				<Show when={triggerName()}>
					<span class="sr-only">{T()("ai.models.label")}</span>
				</Show>
				<span class="truncate">{triggerName() ?? T()("ai.models.label")}</span>
				<Show when={props.triggerEnd}>
					<span class="shrink-0 text-muted @max-xs/composer:sr-only @lg/composer:@max-xl/composer:sr-only">
						{props.triggerEnd}
					</span>
				</Show>
				<Switch fallback={<TbOutlineChevronDown size={9} class="shrink-0" />}>
					<Match when={props.loading}>
						<Spinner size="xs" class="shrink-0" />
					</Match>
					<Match when={props.error}>
						<TbOutlineRotateClockwise2 size={9} class="shrink-0" />
					</Match>
				</Switch>
			</Popover.Trigger>
			<Show when={props.error && !props.loading}>
				<span hidden id={descriptionId}>
					{T()("ai.models.retry.hint")}
				</span>
			</Show>
			<Popover.Portal>
				<Popover.Content
					aria-label={T()("ai.models.label")}
					//* capped to the space Kobalte measures, so only the model list scrolls and the footer stays in view
					class="flex w-72 max-w-[calc(100vw-2rem)] max-h-(--kb-popper-content-available-height) flex-col floating-panel focus:outline-hidden"
					style={{ "z-index": layer() }}
					onOpenAutoFocus={focusPanel}
				>
					<LayerContext value={layer}>
						<Show when={props.models}>
							{(models) => (
								<div class="min-h-0 overflow-y-auto p-1.5 scrollbar">
									{props.notice}
									<fieldset class="flex min-w-0 flex-col gap-0.5">
										<legend class="px-2 pt-1 pb-1.5 text-xs font-medium text-muted">
											{T()("ai.models.label")}
										</legend>
										<For each={models()}>
											{(option) => (
												<div
													class={classnames(
														"flex items-center gap-2 rounded-md pe-1.5 transition-colors has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-focus",
														option.id === props.value
															? "bg-primary-low text-primary-low-foreground"
															: "text-body hover:bg-card-hover hover:text-subtitle",
													)}
												>
													<label class="flex min-h-9 min-w-0 grow cursor-pointer items-center px-2 py-1.5 text-sm wrap-anywhere pointer-coarse:min-h-10">
														<input
															type="radio"
															name={props.name}
															value={option.id}
															checked={option.id === props.value}
															class="sr-only"
															onChange={() => props.onSelect(option.id)}
														/>
														{option.name}
													</label>
													<HelpTip
														copy={option.description}
														label={option.name}
													/>
												</div>
											)}
										</For>
									</fieldset>
								</div>
							)}
						</Show>
						{props.footer}
					</LayerContext>
				</Popover.Content>
			</Popover.Portal>
		</Popover>
	);
};

export default ModelPicker;
