import type { Media, MediaCropState, MediaFolder } from "@types";
import classNames from "classnames";
import {
	type Accessor,
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	Repeat,
	Show,
} from "solid-js";
import AddMediaToLibraryModal from "@/components/AddMediaToLibraryModal/AddMediaToLibraryModal";
import Button from "@/components/Button/Button";
import ClearProcessedMedia from "@/components/ClearProcessedImagesModal/ClearProcessedImagesModal";
import CopyShareLinkUrlModal from "@/components/CopyShareLinkUrlModal/CopyShareLinkUrlModal";
import CreateUpdateMediaDrawer from "@/components/CreateUpdateMediaDrawer/CreateUpdateMediaDrawer";
import DeleteAllShareLinksModal from "@/components/DeleteAllShareLinksModal/DeleteAllShareLinksModal";
import DeleteMediaBatchModal from "@/components/DeleteMediaBatchModal/DeleteMediaBatchModal";
import DeleteMediaBatchPermanentlyModal from "@/components/DeleteMediaBatchPermanentlyModal/DeleteMediaBatchPermanentlyModal";
import DeleteMediaModal from "@/components/DeleteMediaModal/DeleteMediaModal";
import DeleteMediaPermanentlyModal from "@/components/DeleteMediaPermanentlyModal/DeleteMediaPermanentlyModal";
import DownloadMediaModal from "@/components/DownloadMediaModal/DownloadMediaModal";
import EmptyState from "@/components/EmptyState/EmptyState";
import ExportModal from "@/components/ExportModal/ExportModal";
import ImageCropEditorModal from "@/components/ImageCropEditorModal/ImageCropEditorModal";
import Listing, { useListing } from "@/components/Listing/Listing";
import { MediaCardLoading } from "@/components/MediaCard/MediaCard";
import {
	MediaFolderCard,
	MediaFolderCardLoading,
} from "@/components/MediaFolderCard/MediaFolderCard";
import MediaGridHeader from "@/components/MediaGridHeader/MediaGridHeader";
import { MediaSelectionActions } from "@/components/MediaSelectionActions/MediaSelectionActions";
import MoveToFolderModal from "@/components/MoveToFolderModal/MoveToFolderModal";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import RestoreMediaBatchModal from "@/components/RestoreMediaBatchModal/RestoreMediaBatchModal";
import RestoreMediaModal from "@/components/RestoreMediaModal/RestoreMediaModal";
import UpdateMediaFolderModal from "@/components/UpdateMediaFolderModal/UpdateMediaFolderModal";
import UpsertShareLinkDrawer from "@/components/UpsertShareLinkDrawer/UpsertShareLinkDrawer";
import ViewMediaDrawer from "@/components/ViewMediaDrawer/ViewMediaDrawer";
import ViewShareLinksDrawer from "@/components/ViewShareLinksDrawer/ViewShareLinksDrawer";
import { Permissions } from "@/constants/permissions";
import { useAgentSession } from "@/hooks/useAgentSession/useAgentSession";
import useMediaAltGeneration from "@/hooks/useMediaAltGeneration/useMediaAltGeneration";
import {
	type MediaMove,
	useMediaGrid,
} from "@/hooks/useMediaGrid/useMediaGrid";
import useRowTarget from "@/hooks/useRowTarget/useRowTarget";
import { useTableSelection } from "@/hooks/useTableSelection/useTableSelection";
import { useUpdateMedia } from "@/hooks/useUpdateMedia/useUpdateMedia";
import api from "@/services/api";
import contentLocaleStore from "@/store/contentLocaleStore/contentLocaleStore";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import { canAttachMedia, mediaReferenceItem } from "@/utils/agent-references";
import helpers from "@/utils/helpers";
import {
	type ImageCropProvenance,
	type ImageCropSource,
	resolveStoredImageCropSource,
} from "@/utils/image-crop";
import { mediaDisplayTitle } from "@/utils/media-file-details";
import { getImageMeta as getFileImageMeta } from "@/utils/media-meta";
import { recordToTranslations } from "@/utils/translation-helpers";
import LibraryMediaCard from "./parts/LibraryMediaCard";

const LOADING_CARDS = 8;

export const MediaList: Component<{
	folders: ReturnType<typeof api.mediaFolders.useGetMultiple>;
	state: {
		ownership: Accessor<string>;
		showingDeleted: Accessor<boolean>;
		onUpload?: () => void;
		parentFolderId: Accessor<number | "" | undefined>;
	};
}> = (props) => {
	// ----------------------------------
	// State & Hooks
	const listing = useListing();
	const session = useAgentSession();
	const selection = useTableSelection<Media>();
	const folderSelection = useTableSelection<MediaFolder>();
	const selectedIds = createMemo(() => selection.rows().map(({ id }) => id));
	const selectedFolderIds = createMemo(() =>
		folderSelection.rows().map(({ id }) => id),
	);
	const clearSelection = () => {
		selection.clear();
		folderSelection.clear();
	};
	const rowTarget = useRowTarget({
		triggers: {
			update: false,
			delete: false,
			clear: false,
			restore: false,
			restoreBatch: false,
			deletePermanently: false,
			deleteBatchPermanently: false,
			deleteBatch: false,
			view: false,
			updateFolder: false,
			createShareLink: false,
			viewShareLinks: false,
			copyShareLinkUrl: false,
			deleteAllShareLinks: false,
			quickCrop: false,
			download: false,
			export: false,
			addToLibrary: false,
		},
	});
	const [exportSelection, setExportSelection] = createSignal<number[]>();
	const mediaAltGeneration = useMediaAltGeneration();
	const quickCropUpdateMedia = useUpdateMedia(rowTarget.getTargetId);
	const [pendingMove, setPendingMove] = createSignal<MediaMove>();
	const [deleting, setDeleting] = createSignal<{
		ids: number[];
		folderIds: number[];
		folderName?: string;
	}>({ ids: [], folderIds: [] });
	const [getCreatedShareLinkIds, setCreatedShareLinkIds] =
		createSignal<[number, number]>();
	const [activeQuickCropSource, setActiveQuickCropSource] =
		createSignal<ImageCropSource | null>(null);

	// ----------------------------------
	// Memos
	const contentLocale = createMemo(() => contentLocaleStore.get.contentLocale);
	const isDeletedFilter = createMemo(() =>
		props.state.showingDeleted() ? 1 : 0,
	);
	const isLibraryView = () => props.state.parentFolderId() !== undefined;

	// ----------------------------------
	// Queries
	const media = api.media.useGetMultiple({
		queryParams: {
			queryString: listing.queryState.queryString,
			filters: {
				folderId: props.state.parentFolderId,
				isDeleted: isDeletedFilter,
			},
		},
		enabled: () => listing.queryState.ready(),
	});
	const ownerIds = createMemo(() => [
		...new Set(
			(media.data?.data ?? []).flatMap((item) =>
				item.ownership.type === "user" &&
				item.ownership.userId !== userStore.get.user?.id
					? [item.ownership.userId]
					: [],
			),
		),
	]);
	const owners = api.users.useGetMultiple({
		queryParams: {
			filters: {
				id: ownerIds,
			},
			perPage: -1,
		},
		enabled: () => ownerIds().length > 0,
	});

	// ----------------------------------
	// Mutations
	const updateMediaAlt = api.media.useUpdateSingle();

	// ----------------------------------
	// Memos
	/** Whether the panel's chat takes this media: what its agent allows, and only the person's own personal uploads. */
	const canAddToChat = (item: Media) => {
		const features = session.attachAgent()?.features;
		if (!features || !session.panel.available()) return false;
		if (props.state.showingDeleted()) return false;
		if (
			item.ownership.type === "user" &&
			item.ownership.userId !== userStore.get.user?.id
		) {
			return false;
		}
		return canAttachMedia(item, {
			features,
			canReadLibrary: userStore.get.hasPermission([Permissions.MediaRead]).all,
		});
	};
	//* Chat and export work with eligible files from the current results.
	const attachableMedia = createMemo(() =>
		(media.data?.data ?? []).filter(
			(item) => selection.isSelected(item) && canAddToChat(item),
		),
	);
	const canExport = (item: Media) =>
		item.ownership.type === "library" && item.status === "ready";
	const exportableMedia = createMemo(() =>
		(media.data?.data ?? []).flatMap((item) =>
			selection.isSelected(item) && canExport(item) ? [item.id] : [],
		),
	);

	// ----------------------------------------
	// Functions
	const deselectFile = (id: number) => selection.clear([id]);
	const confirmDelete = (folder?: MediaFolder) => {
		setDeleting(
			folder
				? { ids: [], folderIds: [folder.id], folderName: folder.title }
				: { ids: selectedIds(), folderIds: selectedFolderIds() },
		);
		rowTarget.setTrigger("deleteBatch", true);
	};
	const openAltGeneration = (item: Media) => {
		if (item.type !== "image") return;

		const title = recordToTranslations(
			contentLocaleStore.get.locales,
			item.title,
		);
		const alt = recordToTranslations(contentLocaleStore.get.locales, item.alt);

		mediaAltGeneration.open({
			image: () => ({
				url: item.url,
				filename: item.fileName ?? item.key,
			}),
			media: () => ({
				id: item.id,
				name: title,
				alt,
			}),
			locales: () => contentLocaleStore.get.locales,
			setAlt: async (value) => {
				const nextAlt = typeof value === "function" ? value(alt) : value;

				await updateMediaAlt.action.mutate({
					id: item.id,
					body: {
						alt: nextAlt,
					},
				});
			},
			disabled: () => updateMediaAlt.action.isPending,
		});
	};
	const openQuickCrop = (item: Media) => {
		if (item.type !== "image") return;
		const source = resolveStoredImageCropSource(item);
		rowTarget.setTargetId(item.id);
		setActiveQuickCropSource({
			url: source.source.url,
			name: item.fileName ?? item.key,
			mimeType: source.source.meta.mimeType,
			provenance: {
				origin: item.origin,
			},
			crop: source.crop,
		});
		rowTarget.setTrigger("quickCrop", true);
	};
	const applyQuickCrop = async (
		file: File,
		provenance: ImageCropProvenance,
		state: MediaCropState,
	) => {
		const item = targetMedia();
		if (item?.type !== "image") {
			throw new Error(T()("media.crop.source.missing"));
		}

		const imageMeta = await getFileImageMeta(file);
		quickCropUpdateMedia.setTitle(
			recordToTranslations(contentLocaleStore.get.locales, item.title),
		);
		quickCropUpdateMedia.setAlt(
			recordToTranslations(contentLocaleStore.get.locales, item.alt),
		);
		quickCropUpdateMedia.setFolderId(item.folderId ?? null);
		quickCropUpdateMedia.setPublic(item.public);
		quickCropUpdateMedia.setFocalPoint(null);

		const success = await quickCropUpdateMedia.updateMedia(null, null, {
			type: "image",
			...provenance,
			crop: {
				file,
				state,
				imageMeta,
				focalPoint: null,
			},
		});
		if (!success) return false;

		await media.refetch();
		return undefined;
	};

	// ----------------------------------------
	// Memos
	const foldersCount = createMemo(
		() => props.folders.data?.data.folders.length || 0,
	);
	const mediaCount = createMemo(() => media.data?.data.length || 0);
	const targetMedia = createMemo(() => {
		return media.data?.data.find((item) => item.id === rowTarget.getTargetId());
	});
	const targetName = createMemo(() => {
		const item = targetMedia();
		return item ? mediaDisplayTitle(item, contentLocale()) : "";
	});
	const isTopLevel = createMemo(() => props.state.parentFolderId() === "");
	const ownerNames = createMemo(
		() =>
			new Map(
				(owners.data?.data ?? []).map((user) => [
					user.id,
					helpers.formatUserName(user, "name"),
				]),
			),
	);
	const isError = createMemo(() => {
		return (
			media.isLoadingError || (isLibraryView() && props.folders.isLoadingError)
		);
	});
	//* nothing has settled yet: a first load, or cards kept from the previous folder or filter
	const isSettling = createMemo(
		() =>
			media.isLoading ||
			media.isPlaceholderData ||
			(isLibraryView() &&
				(props.folders.isLoading || props.folders.isPlaceholderData)),
	);
	const noEntriesCopy = createMemo(() => {
		if (props.state.showingDeleted()) {
			return {
				title: T()("empty.states.media.deleted.title"),
				description: T()("empty.states.media.deleted.description"),
			};
		}
		if (props.state.ownership() === "user") {
			return {
				title: T()("empty.states.media.personal.title"),
				description: T()("empty.states.media.personal.description"),
			};
		}
		if (!isLibraryView()) {
			return {
				title: T()("empty.states.media.filtered.title"),
				description: T()("empty.states.media.filtered.description"),
			};
		}
		if (foldersCount() > 0) {
			return {
				title: T()("empty.states.media.files.title"),
				description: T()("empty.states.media.files.description"),
			};
		}
		if (!isTopLevel()) {
			return {
				title: T()("empty.states.media.folder.title"),
				description: props.state.onUpload
					? T()("empty.states.media.folder.description")
					: undefined,
			};
		}
		return {
			title: T()("empty.states.media.title"),
			description: props.state.onUpload
				? T()("empty.states.media.description")
				: undefined,
		};
	});
	const showFoldersSection = createMemo(
		() =>
			isLibraryView() &&
			!isError() &&
			(props.folders.isLoading || foldersCount() > 0),
	);
	const canUpdateMedia = createMemo(
		() => userStore.get.hasPermission([Permissions.MediaUpdate]).all,
	);
	const canDeleteMedia = createMemo(
		() => userStore.get.hasPermission([Permissions.MediaDelete]).all,
	);
	const canExportMedia = createMemo(
		() => userStore.get.hasPermission([Permissions.MediaRead]).all,
	);
	const selectableMedia = createMemo(() =>
		(media.data?.data ?? []).filter((item) => {
			if (item.ownership.type === "system") return false;
			if (canDeleteMedia()) return true;
			if (props.state.showingDeleted()) return canUpdateMedia();
			return canAddToChat(item) || (canExportMedia() && canExport(item));
		}),
	);
	const grid = useMediaGrid({
		files: selectableMedia,
		anchorId: () => selectedIds().at(-1),
		captureSelection: () => {
			const previous = selection.rows();
			return () => {
				selection.clear();
				selection.set(previous, true);
			};
		},
		selection,
		disabled: isSettling,
		move: {
			folders: () =>
				isLibraryView() && canUpdateMedia()
					? (props.folders.data?.data.folders ?? [])
					: [],
			onDrop: setPendingMove,
		},
	});
	//* exports a card's file, or the selection when it's exported from the selection bar
	const exportIds = createMemo(() => {
		const selected = exportSelection();
		if (selected) return selected;
		const id = rowTarget.getTargetId();
		return id === undefined ? [] : [id];
	});

	// ----------------------------------------
	// Effects
	//* A selection survives paging and searches, but never crosses a folder, owner type or trash boundary.
	createEffect(
		() => [
			props.state.showingDeleted(),
			props.state.ownership(),
			props.state.parentFolderId(),
		],
		clearSelection,
	);

	// ----------------------------------------
	// Render
	return (
		<>
			<div class="@container/library flex h-full min-w-0 flex-1 flex-col p-4 md:p-6">
				{/* Folders */}
				<Show when={showFoldersSection()}>
					<MediaGridHeader
						title={T()("common.folders")}
						selectLabel={T()("media.select.folders")}
						items={
							canDeleteMedia() ? (props.folders.data?.data.folders ?? []) : []
						}
						selection={folderSelection}
						disabled={isSettling()}
					/>
					<ul
						aria-label={T()("common.folders")}
						onPointerDown={grid.onPointerDown}
						class={classNames(
							"grid gap-2 @md/library:grid-cols-2 @3xl/library:grid-cols-3 @6xl/library:grid-cols-4 md:gap-4 mb-5 md:mb-6 transition-opacity",
							{
								"list-stale": props.folders.isPlaceholderData,
							},
						)}
					>
						<Show
							when={props.folders.isLoading}
							fallback={
								<For each={props.folders.data?.data.folders}>
									{(folder) => (
										<MediaFolderCard
											folder={folder}
											selection={folderSelection}
											dropTarget={grid.overFolder() === folder.id}
											onEdit={() => {
												rowTarget.setTargetId(folder.id);
												rowTarget.setTrigger("updateFolder", true);
											}}
											onDelete={() => confirmDelete(folder)}
										/>
									)}
								</For>
							}
						>
							<Repeat count={LOADING_CARDS}>
								{() => <MediaFolderCardLoading />}
							</Repeat>
						</Show>
					</ul>
				</Show>

				{/* Search applies to files. Keep the folders available even when no files match. */}
				<QueryBoundary
					class="flex-1"
					error={isError()}
					onRetry={() => {
						if (media.isLoadingError) void media.refetch();
						if (isLibraryView() && props.folders.isLoadingError) {
							void props.folders.refetch();
						}
					}}
					empty={mediaCount() === 0 && !isSettling()}
					queryState={listing.queryState}
					emptyFallback={
						<EmptyState
							title={noEntriesCopy().title}
							description={noEntriesCopy().description}
							actions={
								props.state.onUpload && (
									<Button size="sm" onClick={props.state.onUpload}>
										{T()("media.upload.action")}
									</Button>
								)
							}
						/>
					}
				>
					<MediaGridHeader
						title={T()("media.files")}
						selectLabel={T()("media.select.page")}
						items={selectableMedia()}
						selection={selection}
						disabled={isSettling()}
					/>
					<ul
						aria-label={T()("media.files")}
						onPointerDown={grid.onPointerDown}
						class={classNames("media-grid", {
							"list-stale": media.isPlaceholderData,
						})}
					>
						<Show
							when={mediaCount() === 0}
							fallback={
								<For each={media.data?.data}>
									{(item) => (
										<LibraryMediaCard
											media={item}
											rowTarget={rowTarget}
											contentLocale={contentLocale()}
											ownerName={
												item.ownership.type === "user"
													? ownerNames().get(item.ownership.userId)
													: undefined
											}
											showingDeleted={props.state.showingDeleted}
											selection={selection}
											onSelect={
												selectableMedia().includes(item)
													? (range) => grid.onSelect(item, range)
													: undefined
											}
											onGenerateAlt={openAltGeneration}
											onCrop={openQuickCrop}
											aiAltAccessState={mediaAltGeneration.accessState()}
											aiAltFeatureEnabled={mediaAltGeneration.isFeatureEnabled()}
										/>
									)}
								</For>
							}
						>
							<Repeat count={LOADING_CARDS}>
								{() => <MediaCardLoading />}
							</Repeat>
						</Show>
					</ul>
				</QueryBoundary>
			</div>
			<Listing.Footer
				pagination={media.data?.pagination}
				loading={media.isLoading}
			/>

			<MediaSelectionActions
				count={selection.count() + folderSelection.count()}
				actions={{
					clear: clearSelection,
					restore:
						props.state.showingDeleted() && canUpdateMedia()
							? () => rowTarget.setTrigger("restoreBatch", true)
							: undefined,
					delete:
						!props.state.showingDeleted() && canDeleteMedia()
							? () => confirmDelete()
							: undefined,
					deletePermanently:
						props.state.showingDeleted() && canDeleteMedia()
							? () => rowTarget.setTrigger("deleteBatchPermanently", true)
							: undefined,
					export:
						!props.state.showingDeleted() &&
						canExportMedia() &&
						exportableMedia().length > 0
							? {
									count: exportableMedia().length,
									onSelect: () => {
										setExportSelection(exportableMedia());
										rowTarget.setTrigger("export", true);
									},
								}
							: undefined,
					addToChat:
						attachableMedia().length > 0
							? {
									count: attachableMedia().length,
									onSelect: () => {
										const files = attachableMedia();
										session.attach(
											files.map((item) =>
												mediaReferenceItem(item, {
													contentLocale: contentLocale(),
												}),
											),
										);
										selection.set(files, false);
									},
								}
							: undefined,
				}}
			/>

			{/* Keep dialog focus scopes mounted across empty/result transitions. */}
			<MoveToFolderModal
				move={pendingMove()}
				onClose={() => setPendingMove(undefined)}
				onSuccess={(mode, id) => {
					if (mode === "media") deselectFile(id);
					else folderSelection.clear([id]);
				}}
			/>
			<AddMediaToLibraryModal
				onSuccess={deselectFile}
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().addToLibrary,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("addToLibrary", state);
					},
				}}
			/>
			<CreateUpdateMediaDrawer
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().update,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("update", state);
					},
					parentFolderId: props.state.parentFolderId,
				}}
			/>
			<ViewMediaDrawer
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().view,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("view", state);
					},
					parentFolderId: props.state.parentFolderId,
				}}
			/>
			<UpsertShareLinkDrawer
				mediaId={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().createShareLink,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("createShareLink", state);
					},
				}}
				callbacks={{
					onCreateSuccess: (mediaId: number, shareLinkId: number) => {
						setCreatedShareLinkIds([mediaId, shareLinkId]);
						rowTarget.setTrigger("copyShareLinkUrl", true);
					},
				}}
			/>
			<ViewShareLinksDrawer
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().viewShareLinks,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("viewShareLinks", state);
					},
				}}
			/>
			<ExportModal
				open={rowTarget.getTriggers().export}
				onOpenChange={(open) => {
					rowTarget.setTrigger("export", open);
					if (!open) setExportSelection(undefined);
				}}
				select={exportIds().length > 0 ? { media: exportIds() } : undefined}
				title={T()("transfer.export.media.title", {
					count: exportIds().length,
				})}
				description={T()("transfer.export.media.description")}
				fileName={
					exportIds().length > 1 ? "media" : `media-${exportIds()[0] ?? ""}`
				}
				onSuccess={() => {
					const ids = exportSelection();
					if (ids) selection.clear(ids);
				}}
			/>
			<DownloadMediaModal
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().download,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("download", state);
					},
				}}
			/>
			<UpdateMediaFolderModal
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().updateFolder,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("updateFolder", state);
					},
					parentFolderId: props.state.parentFolderId,
				}}
			/>
			<DeleteMediaModal
				name={targetName()}
				onSuccess={deselectFile}
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().delete,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("delete", state);
					},
				}}
			/>
			<DeleteMediaPermanentlyModal
				name={targetName()}
				onSuccess={deselectFile}
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().deletePermanently,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("deletePermanently", state);
					},
				}}
			/>
			<RestoreMediaModal
				onSuccess={selection.clear}
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().restore,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("restore", state);
					},
				}}
			/>
			<ClearProcessedMedia
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().clear,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("clear", state);
					},
				}}
			/>
			<DeleteMediaBatchModal
				onSuccess={() => {
					selection.clear(deleting().ids);
					folderSelection.clear(deleting().folderIds);
				}}
				ids={deleting().ids}
				folderIds={deleting().folderIds}
				folderName={deleting().folderName}
				state={{
					open: rowTarget.getTriggers().deleteBatch,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("deleteBatch", state);
					},
				}}
			/>
			<RestoreMediaBatchModal
				onSuccess={clearSelection}
				ids={selectedIds()}
				state={{
					open: rowTarget.getTriggers().restoreBatch,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("restoreBatch", state);
					},
				}}
			/>
			<DeleteMediaBatchPermanentlyModal
				onSuccess={clearSelection}
				ids={selectedIds()}
				state={{
					open: rowTarget.getTriggers().deleteBatchPermanently,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("deleteBatchPermanently", state);
					},
				}}
			/>
			<CopyShareLinkUrlModal
				ids={getCreatedShareLinkIds}
				state={{
					open: rowTarget.getTriggers().copyShareLinkUrl,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("copyShareLinkUrl", state);
					},
				}}
			/>
			<DeleteAllShareLinksModal
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().deleteAllShareLinks,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("deleteAllShareLinks", state);
					},
				}}
			/>
			<ImageCropEditorModal
				state={{
					open: rowTarget.getTriggers().quickCrop,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("quickCrop", state);
						if (!state) {
							setActiveQuickCropSource(null);
							quickCropUpdateMedia.reset();
						}
					},
				}}
				source={activeQuickCropSource()}
				onApply={applyQuickCrop}
			/>
		</>
	);
};
