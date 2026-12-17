import type { JSX } from "@solidjs/web";
import type { FieldError } from "@types";
import classNames from "classnames";
import { TbOutlineBox } from "solid-icons/tb";
import { type Component, createMemo } from "solid-js";
import BrickSlots from "@/components/BrickSlots/BrickSlots";
import { FieldErrorBadge } from "@/components/FieldErrorBadge/FieldErrorBadge";
import { FieldDisclosureIcon } from "@/components/FieldGroup/FieldDisclosureIcon";
import { useDocumentLocalization } from "@/hooks/useDocumentLocalization/useDocumentLocalization";
import type { BrickData } from "@/store/brickStore/brickStore";
import T from "@/translations";
import type { CollectionBrickConfig } from "@/types/collection-config";
import helpers from "@/utils/helpers";

interface BrickHeaderProps {
	brick: BrickData;
	config?: CollectionBrickConfig;
	collectionKey?: string;
	errors: FieldError[];
	errorCount: number;
	id: string;
	controls: string;
	open: boolean;
	onToggle: () => void;
	grip?: JSX.Element;
	actions?: JSX.Element;
}

/** Fixed and movable bricks share the same disclosure. Its siblings own their clicks. */
export const BrickHeader: Component<BrickHeaderProps> = (props) => {
	// ----------------------------------
	// State & Hooks
	const localization = useDocumentLocalization();

	// ----------------------------------
	// Memos
	const label = createMemo(() =>
		helpers.getLocaleValue({
			value: props.config?.details.label,
			fallback: props.brick.key,
		}),
	);

	// ----------------------------------
	// Render
	return (
		<div
			class={classNames(
				"relative isolate flex items-center gap-1 transition-colors hover:bg-row-hover",
				props.brick.type === "fixed"
					? "px-4 py-3 md:px-6"
					: "rounded-[calc(var(--radius-lg)-1px)] p-2",
				{ "rounded-b-none": props.open },
			)}
		>
			{props.grip}
			<button
				type="button"
				id={props.id}
				data-preview-focus-open={props.open ? "true" : "false"}
				aria-expanded={props.open ? "true" : "false"}
				aria-controls={props.controls}
				title={props.open ? T()("builder.collapse") : T()("builder.expand")}
				class="flex min-h-7 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[inherit] text-start text-sm font-medium text-title outline-none before:absolute before:inset-0 before:rounded-[inherit] focus-visible:before:outline-2 focus-visible:before:-outline-offset-2 focus-visible:before:outline-primary"
				onClick={props.onToggle}
			>
				<TbOutlineBox
					size={16}
					aria-hidden="true"
					class={classNames(
						"shrink-0 transition-colors",
						{ "ms-0.5": props.brick.type === "builder" },
						props.open ? "text-primary-low-foreground" : "text-icon",
					)}
				/>
				<span data-preview-focus-label class="truncate">
					{label()}
				</span>
			</button>
			<div class="relative flex min-w-0 items-center gap-2 empty:hidden">
				<BrickSlots
					header
					open={props.open}
					brick={props.brick}
					config={props.config}
					errors={props.errors}
					collectionKey={props.collectionKey}
					contentLocale={localization.contentLocale() ?? ""}
				/>
				<FieldErrorBadge count={props.errorCount} />
				{props.actions}
			</div>
			<FieldDisclosureIcon open={props.open} />
		</div>
	);
};
