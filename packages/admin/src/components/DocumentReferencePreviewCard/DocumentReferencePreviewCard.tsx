import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { type Component, For, Show } from "solid-js";
import ReferenceRow, {
	type ReferenceRowState,
} from "@/components/ReferenceField/parts/ReferenceRow";
import type { DocumentListingPreviewField } from "@/utils/document-table-helpers";

interface DocumentReferencePreviewCardProps {
	title: string;
	subtitle?: string;
	fields?: DocumentListingPreviewField[];
	row?: ReferenceRowState;
	leading?: JSX.Element;
	notice?: JSX.Element;
	footer?: JSX.Element;
	class?: string;
}

/** The same document summary appears in the picker, relation fields and rich text. */
const DocumentReferencePreviewCard: Component<
	DocumentReferencePreviewCardProps
> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<ReferenceRow
			row={props.row}
			class={props.class}
			footer={
				<>
					<Show when={props.fields?.length}>
						<div class="@container border-t border-line">
							<div
								class={classNames("grid grid-cols-1 divide-line divide-y", {
									"@xs:grid-cols-2 @xs:divide-y-0 @xs:divide-x":
										props.fields?.length === 2,
									"@sm:grid-cols-3 @sm:divide-y-0 @sm:divide-x":
										(props.fields?.length ?? 0) >= 3,
								})}
							>
								<For each={props.fields}>
									{(field) => (
										<div
											class="min-w-0 px-3 py-2"
											title={`${field.label}: ${field.value}`}
										>
											<p class="truncate text-2xs font-medium text-muted">
												{field.label}
											</p>
											<p class="mt-0.5 truncate text-xs text-subtitle">
												{field.value}
											</p>
										</div>
									)}
								</For>
							</div>
						</div>
					</Show>
					{props.footer}
				</>
			}
		>
			{props.leading}
			<div class="min-w-0 flex-1 px-1">
				<p
					class="line-clamp-2 wrap-anywhere text-sm font-medium text-title"
					title={props.title}
				>
					{props.title}
				</p>
				<Show when={props.subtitle}>
					{(subtitle) => (
						<p class="mt-0.5 truncate text-xs text-muted">{subtitle()}</p>
					)}
				</Show>
				<Show when={props.notice}>
					{(notice) => <div class="mt-1">{notice()}</div>}
				</Show>
			</div>
		</ReferenceRow>
	);
};

export default DocumentReferencePreviewCard;
