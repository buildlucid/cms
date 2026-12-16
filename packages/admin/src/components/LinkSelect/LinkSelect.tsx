import type { LinkResValue } from "@types";
import classNames from "classnames";
import { TbOutlineExternalLink, TbOutlineLink } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import PickerActions from "@/components/PickerField/parts/PickerActions";
import PickerField, {
	type PickerFieldProps,
} from "@/components/PickerField/PickerField";
import pageBuilderModalsStore from "@/store/pageBuilderModalsStore/pageBuilderModalsStore";
import T from "@/translations";

interface LinkSelectProps extends PickerFieldProps {
	value: LinkResValue | undefined;
	onChange: (value: LinkResValue) => void;
}

export const LinkSelect: Component<LinkSelectProps> = (props) => {
	// ----------------------------------------
	// Functions
	const openLinkModal = () => {
		if (props.disabled) return;
		pageBuilderModalsStore.open("linkSelect", {
			data: { selectedLink: props.value ?? null },
			onCallback: (link) => props.onChange(link),
		});
	};
	const hasLink = () => !!(props.value?.url || props.value?.label);

	// ----------------------------------------
	// Render
	return (
		<PickerField
			{...props}
			empty={!hasLink()}
			icon={TbOutlineLink}
			selectLabel={T()("selectors.link")}
			onSelect={openLinkModal}
		>
			<Show when={hasLink()}>
				<div class="group/actions flex min-w-0 items-center gap-2 rounded-md border border-border bg-input p-2">
					<div class="flex min-w-0 flex-1 flex-col gap-0.5 ps-1">
						<Show when={props.value?.label}>
							{(label) => (
								<span
									class="truncate text-sm font-medium text-title"
									title={label()}
								>
									{label()}
								</span>
							)}
						</Show>
						<Show when={props.value?.url}>
							{(url) => (
								<a
									href={url()}
									target="_blank"
									rel="noreferrer"
									title={url()}
									class={classNames(
										"focus-ring inline-flex min-h-6 w-fit max-w-full items-center gap-1 rounded-sm hover:text-title",
										props.value?.label
											? "text-xs text-muted"
											: "text-sm font-medium text-subtitle",
									)}
								>
									<span class="truncate">{url()}</span>
									<TbOutlineExternalLink
										size={14}
										class="shrink-0 text-icon"
										aria-hidden="true"
									/>
								</a>
							)}
						</Show>
					</div>
					<PickerActions
						disabled={props.disabled}
						onEdit={openLinkModal}
						onRemove={() => props.onChange(null)}
					/>
				</div>
			</Show>
		</PickerField>
	);
};
