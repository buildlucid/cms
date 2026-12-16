import type { MediaType } from "@types";
import classNames from "classnames";
import {
	type Component,
	createMemo,
	createSignal,
	For,
	Repeat,
	Show,
	untrack,
} from "solid-js";
import ClearProcessedImagesModal from "@/components/ClearProcessedImagesModal/ClearProcessedImagesModal";
import Drawer from "@/components/Drawer/Drawer";
import EmptyState from "@/components/EmptyState/EmptyState";
import { MediaCardLoading } from "@/components/MediaCard/MediaCard";
import MediaGridHeader from "@/components/MediaGridHeader/MediaGridHeader";
import Pagination from "@/components/Pagination/Pagination";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import QueryToolbar from "@/components/QueryToolbar/QueryToolbar";
import RestoreMediaModal from "@/components/RestoreMediaModal/RestoreMediaModal";
import SelectionFooter from "@/components/SelectionFooter/SelectionFooter";
import { useMediaGrid } from "@/hooks/useMediaGrid/useMediaGrid";
import useQueryState, {
	pagination,
	sort,
	textFilter,
} from "@/hooks/useQueryState/useQueryState";
import {
	type ReferenceSelectionProps,
	type ReferenceSelectionResult,
	useReferenceSelection,
} from "@/hooks/useReferenceSelection/useReferenceSelection";
import useRowTarget from "@/hooks/useRowTarget/useRowTarget";
import api from "@/services/api";
import contentLocaleStore from "@/store/contentLocaleStore/contentLocaleStore";
import type { MediaDimensionValidation } from "@/store/pageBuilderModalsStore/pageBuilderModalsStore";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import type { MediaRelationRef } from "@/utils/relation-field-helpers";
import { mediaResponseToRef } from "@/utils/relation-field-helpers";
import MediaPickerCard from "./parts/MediaPickerCard";
import buildMediaSelectorFilterSchema from "./utils/build-media-selector-filter-schema";

interface MediaSelectOptions extends ReferenceSelectionProps<MediaRelationRef> {
	extensions?: string;
	type?: string;
	types?: MediaType[];
	width?: MediaDimensionValidation;
	height?: MediaDimensionValidation;
	/** Restricts selection to public files. Defaults to true. */
	publicOnly?: boolean;
	/** Includes a filter for the user's own personal media, such as agent chat uploads. Content fields leave this off, as they only take library media. */
	includePersonal?: boolean;
}

interface MediaSelectDrawerProps {
	state: MediaSelectOptions & {
		open: boolean;
		setOpen: (state: boolean) => void;
		zIndex?: number;
	};
	callbacks: Pick<MediaSelectContentProps, "onSelect">;
}

interface MediaSelectContentProps extends MediaSelectOptions {
	onClose: () => void;
	onSelect: (selection: ReferenceSelectionResult<MediaRelationRef>) => void;
}

const MediaSelectDrawer: Component<MediaSelectDrawerProps> = (props) => {
	// ---------------------------------
	// Render
	return (
		<Drawer.Root
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			zIndex={props.state.zIndex}
		>
			<Drawer.Header>
				<Drawer.Title>{T()("media.select.title")}</Drawer.Title>
			</Drawer.Header>
			<Drawer.Body>
				<MediaSelectContent
					extensions={props.state.extensions}
					type={props.state.type}
					types={props.state.types}
					width={props.state.width}
					height={props.state.height}
					multiple={props.state.multiple}
					maxItems={props.state.maxItems}
					publicOnly={props.state.publicOnly}
					includePersonal={props.state.includePersonal}
					selected={props.state.selected}
					selectedRefs={props.state.selectedRefs}
					onClose={() => props.state.setOpen(false)}
					onSelect={(selection) => {
						props.callbacks.onSelect(selection);
						props.state.setOpen(false);
					}}
				/>
			</Drawer.Body>
		</Drawer.Root>
	);
};

const MediaSelectContent: Component<MediaSelectContentProps> = (props) => {
	// ------------------------------
	// Hooks
	const validationFilterSchema = untrack(() =>
		buildMediaSelectorFilterSchema(props),
	);
	const rowTarget = useRowTarget({
		triggers: {
			restore: false,
			clear: false,
		},
	});
	const searchParams = useQueryState({
		mode: "memory",
		schema: {
			filters: {
				title: textFilter(),
				...validationFilterSchema.filters,
				mimeType: textFilter(),
				key: textFilter(),
				origin: textFilter(),
				ownership: textFilter(),
			},
			defaultOrFilterGroups: validationFilterSchema.defaultOrFilterGroups,
			sorts: {
				fileSize: sort(),
				title: sort(),
				width: sort(),
				height: sort(),
				mimeType: sort(),
				extension: sort(),
				createdAt: sort(),
				updatedAt: sort({ defaultValue: "desc" }),
			},
			pagination: pagination({ defaultPerPage: 20 }),
		},
		singleSort: true,
	});
	const [showingDeleted, setShowingDeleted] = createSignal<0 | 1>(0);
	const selection = useReferenceSelection(props, mediaResponseToRef);

	// ----------------------------------
	// Memos
	const contentLocale = createMemo(() => contentLocaleStore.get.contentLocale);
	const isShowingDeleted = createMemo(() => showingDeleted() === 1);

	// ----------------------------------
	// Queries
	const media = api.media.useGetMultiple({
		queryParams: {
			queryString: searchParams.queryString,
			filters: {
				isDeleted: showingDeleted,
				public: () => (props.publicOnly === false ? undefined : 1),
				status: "ready",
				ownerId: () =>
					searchParams.getFilter("ownership")?.value === "user"
						? userStore.get.user?.id
						: undefined,
			},
		},
	});

	// ----------------------------------
	// Selection
	const files = () => media.data?.data ?? [];
	const pending = () => media.isLoading || media.isPlaceholderData;
	const grid = useMediaGrid({
		files,
		selection,
		anchorId: () => selection.result().value.at(-1),
		captureSelection: selection.capture,
		disabled: pending,
	});
	const showSelectAll = () => {
		const max = selection.limit();
		return (
			props.multiple &&
			files().length > 1 &&
			(max === undefined || max >= files().length)
		);
	};
	const pageExceedsLimit = () => {
		const max = selection.limit();
		return (
			max !== undefined &&
			selection.count() +
				files().filter((item) => !selection.isSelected(item)).length >
				max
		);
	};

	// ----------------------------------
	// Render
	return (
		<div class="@container/library flex h-full min-w-0 flex-col">
			<QueryToolbar
				queryState={searchParams}
				padding="none"
				class="mb-4"
				search
				filterSubject={T()("common.media")}
				filterFields={[
					{
						label: T()("common.name"),
						key: "title",
						type: "text",
					},
					{
						label: T()("common.mime.type"),
						key: "mimeType",
						type: "text",
					},
					{
						label: T()("common.key"),
						key: "key",
						type: "text",
					},
					...(props.includePersonal
						? [
								{
									label: T()("media.ownership"),
									key: "ownership",
									type: "select" as const,
									options: [
										{
											label: T()("media.ownership.library"),
											value: "library",
										},
										{
											label: T()("media.ownership.personal"),
											value: "user",
										},
									],
								},
							]
						: []),
					{
						label: T()("common.type"),
						key: "type",
						type: "select",
						options: [
							{
								label: T()("media.types.image"),
								value: "image",
							},
							{
								label: T()("media.types.video"),
								value: "video",
							},
							{
								label: T()("media.types.audio"),
								value: "audio",
							},
							{
								label: T()("media.types.document"),
								value: "document",
							},
							{
								label: T()("media.types.archive"),
								value: "archive",
							},
							{
								label: T()("media.types.unknown"),
								value: "unknown",
							},
						],
					},
					{
						label: T()("common.file.extension"),
						key: "extension",
						type: "text",
					},
					{
						label: T()("common.width"),
						key: "width",
						type: "number",
					},
					{
						label: T()("common.height"),
						key: "height",
						type: "number",
					},
					{
						label: T()("common.origin"),
						key: "origin",
						type: "select",
						options: [
							{ label: T()("common.human"), value: "human" },
							{
								label: T()("media.origin.ai.generated"),
								value: "ai_generated",
							},
							{
								label: T()("media.origin.ai.modified"),
								value: "ai_modified",
							},
						],
					},
				]}
				sorts={[
					{
						label: T()("common.title"),
						key: "title",
					},
					{
						label: T()("common.file.size"),
						key: "fileSize",
					},
					{
						label: T()("common.mime.type"),
						key: "mimeType",
					},
					{
						label: T()("common.file.extension"),
						key: "extension",
					},
					{
						label: T()("common.width"),
						key: "width",
					},
					{
						label: T()("common.height"),
						key: "height",
					},
					{
						label: T()("common.created.at"),
						key: "createdAt",
					},
					{
						label: T()("common.updated.at"),
						key: "updatedAt",
					},
				]}
				onResetFilters={searchParams.clearFilters}
				showDeleted={isShowingDeleted()}
				onShowDeletedChange={(value) => setShowingDeleted(value ? 1 : 0)}
			/>

			<QueryBoundary
				error={media.isLoadingError}
				onRetry={() => media.refetch()}
				empty={media.data?.data.length === 0}
				queryState={searchParams}
				onResetFilters={searchParams.clearFilters}
				emptyFallback={
					<EmptyState
						title={T()("empty.states.media.title")}
						description={T()("empty.states.media.select.description")}
					/>
				}
				appearance={
					media.data?.data.length === 0 || media.isLoadingError
						? "panel"
						: "page"
				}
				class="flex-1"
			>
				<Show when={showSelectAll()}>
					<MediaGridHeader
						title={T()("media.files")}
						heading="p"
						selectLabel={T()("media.select.page")}
						items={files()}
						selection={selection}
						disabled={pending() || pageExceedsLimit()}
					/>
				</Show>
				<ul
					aria-label={T()("media.files")}
					onPointerDown={props.multiple ? grid.onPointerDown : undefined}
					class={classNames("media-grid", {
						"list-stale": media.isPlaceholderData,
					})}
				>
					<Show
						when={media.isLoading}
						fallback={
							<For each={files()}>
								{(mediaItem) => (
									<MediaPickerCard
										media={mediaItem}
										selected={selection.isSelected(mediaItem)}
										disabled={selection.disabled(mediaItem)}
										contentLocale={contentLocale()}
										rowTarget={rowTarget}
										showingDeleted={isShowingDeleted()}
										onSelect={(range) =>
											grid.onSelect(mediaItem, !!props.multiple && range)
										}
									/>
								)}
							</For>
						}
					>
						<Repeat count={8}>{() => <MediaCardLoading />}</Repeat>
					</Show>
				</ul>
			</QueryBoundary>
			<Pagination
				queryState={searchParams}
				pagination={media.data?.pagination}
				loading={media.isLoading}
				variant="inline"
				perPage={[10, 20, 40]}
			/>

			<SelectionFooter
				count={selection.count()}
				max={selection.limit()}
				allowClear={
					(props.selected?.length ?? props.selectedRefs?.length ?? 0) > 0
				}
				onClose={props.onClose}
				onConfirm={() => props.onSelect(selection.result())}
			/>

			<ClearProcessedImagesModal
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().clear,
					setOpen: (open) => rowTarget.setTrigger("clear", open),
				}}
			/>
			<RestoreMediaModal
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().restore,
					setOpen: (open) => rowTarget.setTrigger("restore", open),
				}}
			/>
		</div>
	);
};

export default MediaSelectDrawer;
