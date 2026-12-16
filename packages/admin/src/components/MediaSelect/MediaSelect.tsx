import type { MediaType } from "@types";
import { TbOutlineFolderOpen, TbOutlineUpload } from "solid-icons/tb";
import { type Component, createEffect, createSignal, Show } from "solid-js";
import Button from "@/components/Button/Button";
import MediaPreviewRow from "@/components/MediaPreviewRow/MediaPreviewRow";
import { MissingReference } from "@/components/ReferenceField/parts/ReferenceRow";
import ReferenceField, {
	type ReferenceFieldProps,
} from "@/components/ReferenceField/ReferenceField";
import pageBuilderModalsStore, {
	type MediaDimensionValidation,
} from "@/store/pageBuilderModalsStore/pageBuilderModalsStore";
import T from "@/translations";
import type { MediaRelationRef } from "@/utils/relation-field-helpers";
import { mediaResponseToRef } from "@/utils/relation-field-helpers";

interface MediaSelectProps extends ReferenceFieldProps<MediaRelationRef> {
	extensions?: string[];
	type?: MediaType;
	width?: MediaDimensionValidation;
	height?: MediaDimensionValidation;
}

export const MediaSelect: Component<MediaSelectProps> = (props) => {
	// -------------------------------
	// State & Hooks
	const [uploadLabel, setUploadLabel] = createSignal<HTMLSpanElement>();
	const [iconOnly, setIconOnly] = createSignal(false);

	// -------------------------------
	// Functions
	const canUpload = () =>
		props.disabled !== true &&
		(props.multiple !== true ||
			typeof props.maxItems !== "number" ||
			(props.value ?? []).length < props.maxItems);

	const parseExtensions = (extensions?: string[]) => {
		if (!extensions) return undefined;
		return extensions
			.map((extension) => {
				return extension.replace(".", "");
			})
			.join(",");
	};
	const openMediaSelectModal = () => {
		if (props.disabled || props.canBrowse === false) return;

		pageBuilderModalsStore.open("mediaSelect", {
			data: {
				extensions: parseExtensions(props.extensions),
				type: props.type,
				width: props.width,
				height: props.height,
				multiple: props.multiple,
				maxItems: props.maxItems,
				selected: props.value,
				selectedRefs: props.refs() ?? [],
			},
			onCallback: (selection) => {
				props.onChange(selection.value, selection.refs);
			},
		});
	};
	const openMediaUploadPanel = () => {
		if (!canUpload()) return;

		pageBuilderModalsStore.open("mediaUpload", {
			data: {
				extensions: parseExtensions(props.extensions),
				type: props.type,
			},
			onCallback: (media) => {
				if (!canUpload()) return;
				const nextRef = mediaResponseToRef(media);
				if (!props.multiple) {
					props.onChange([nextRef.id], [nextRef]);
					return;
				}

				if ((props.value ?? []).includes(nextRef.id)) return;
				props.onChange(
					[...(props.value ?? []), nextRef.id],
					[...(props.refs() ?? []), nextRef],
				);
			},
		});
	};
	const mediaType = () =>
		props.type && props.type !== "unknown"
			? T()(`media.types.${props.type}`, { context: "inline" })
			: T()("common.media", { context: "inline" });
	const uploadText = () => T()("media.field.upload", { type: mediaType() });

	// -------------------------------
	// Effects
	//* Let the container query decide when the label is screen-reader only (1px wide).
	createEffect(uploadLabel, (label) => {
		if (!label) return;
		const observer = new ResizeObserver(() =>
			setIconOnly(label.offsetWidth === 1),
		);
		observer.observe(label);
		return () => observer.disconnect();
	});

	// -------------------------------
	// Render
	return (
		<ReferenceField
			{...props}
			editLabel={T()("media.select.new", { type: mediaType() })}
			removeLabel={T()("media.remove.action", { type: mediaType() })}
			icon={TbOutlineFolderOpen}
			selectLabel={T()("media.select.action", { type: mediaType() })}
			onSelect={openMediaSelectModal}
			additionalAction={
				<Button
					variant="outline"
					size="sm"
					data-field-action=""
					aria-haspopup="dialog"
					onClick={openMediaUploadPanel}
					disabled={!canUpload()}
					tooltip={iconOnly() ? uploadText() : ""}
				>
					<TbOutlineUpload size={15} aria-hidden="true" />
					<span
						ref={setUploadLabel}
						class={
							props.canBrowse !== false
								? "sr-only @[16rem]:not-sr-only"
								: undefined
						}
					>
						{uploadText()}
					</span>
				</Button>
			}
		>
			{(id, ref, row) => (
				<Show
					when={ref()}
					fallback={<MissingReference row={row} label={mediaType()} id={id} />}
				>
					{(media) => <MediaPreviewRow media={media()} row={row} />}
				</Show>
			)}
		</ReferenceField>
	);
};
