import type { EmailRef } from "@types";
import { TbOutlineMail } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import { EmailPreviewCard } from "@/components/EmailSelect/parts/EmailPreviewCard";
import MissingValue from "@/components/MissingValue/MissingValue";
import Pill from "@/components/Pill/Pill";
import ReferenceRow, {
	MissingReference,
} from "@/components/ReferenceField/parts/ReferenceRow";
import ReferenceField, {
	type ReferenceFieldProps,
} from "@/components/ReferenceField/ReferenceField";
import { userAvatarClasses } from "@/components/UserDisplay/UserDisplay";
import pageBuilderModalsStore from "@/store/pageBuilderModalsStore/pageBuilderModalsStore";
import T from "@/translations";
import { emailStatusPills, formatEmailRecipients } from "@/utils/emails";

interface EmailSelectProps extends ReferenceFieldProps<EmailRef> {
	allowInternal?: boolean;
}

export const EmailSelect: Component<EmailSelectProps> = (props) => {
	// ----------------------------------------
	// Functions
	const openPicker = () => {
		if (props.disabled || props.canBrowse === false) return;
		pageBuilderModalsStore.open("emailSelect", {
			data: {
				multiple: props.multiple,
				maxItems: props.maxItems,
				allowInternal: props.allowInternal,
				selected: props.value,
				selectedRefs: props.refs(),
			},
			onCallback: (selection) =>
				props.onChange(selection.value, selection.refs),
		});
	};

	// ----------------------------------------
	// Render
	return (
		<ReferenceField
			{...props}
			icon={TbOutlineMail}
			selectLabel={T()("emails.select.action")}
			onSelect={openPicker}
		>
			{(id, ref, row) => (
				<Show
					when={ref()}
					fallback={
						<MissingReference row={row} label={T()("common.email")} id={id} />
					}
				>
					{(email) => (
						<ReferenceRow
							row={row}
							footer={
								<Show when={!props.multiple}>
									<EmailPreviewCard
										email={email()}
										describedBy={row.summaryId}
									/>
								</Show>
							}
						>
							<div class="flex min-w-0 flex-1 items-center gap-2.5">
								<span
									class={userAvatarClasses({
										variant: "icon",
										size: "md",
										bordered: true,
									})}
									aria-hidden="true"
								>
									<TbOutlineMail size={16} />
								</span>
								<div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
									<div class="min-w-0 flex-1 basis-36">
										<p
											class="line-clamp-2 wrap-anywhere text-sm font-medium text-title"
											title={email().subject}
										>
											{email().subject || <MissingValue />}
										</p>
										<p class="line-clamp-2 wrap-anywhere text-xs text-muted">
											{formatEmailRecipients(email().to) ||
												email().from.address}
										</p>
									</div>
									<Show when={email().currentStatus}>
										{(status) => (
											<Pill dot variant={emailStatusPills[status()]} size="xs">
												{T()(`common.status.${status()}`)}
											</Pill>
										)}
									</Show>
								</div>
							</div>
						</ReferenceRow>
					)}
				</Show>
			)}
		</ReferenceField>
	);
};
