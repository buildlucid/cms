import type { Media } from "@types";
import { type Accessor, type Component, createMemo } from "solid-js";
import type { ActionMenuItem } from "@/components/ActionMenu/ActionMenu";
import MediaCard from "@/components/MediaCard/MediaCard";
import { Permissions } from "@/constants/permissions";
import type useRowTarget from "@/hooks/useRowTarget/useRowTarget";
import type { TableSelection } from "@/hooks/useTableSelection/useTableSelection";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import type { AiFeatureAccessState } from "@/utils/ai-feature-access";
import { isSupportedCropMimeType } from "@/utils/image-crop";
import { canShareMediaFile, shareMediaFile } from "@/utils/share-media";

type MediaAction =
	| "clear"
	| "delete"
	| "update"
	| "restore"
	| "deletePermanently"
	| "view"
	| "viewShareLinks"
	| "createShareLink"
	| "deleteAllShareLinks"
	| "download"
	| "export"
	| "addToLibrary";

interface LibraryMediaCardProps {
	media: Media;
	rowTarget: ReturnType<typeof useRowTarget<MediaAction>>;
	contentLocale?: string;
	ownerName?: string;
	showingDeleted?: Accessor<boolean>;
	selection: TableSelection<Media>;
	onSelect?: (range: boolean) => void;
	onGenerateAlt?: (_media: Media) => void;
	onCrop?: (_media: Media) => void;
	aiAltAccessState?: AiFeatureAccessState;
	aiAltFeatureEnabled?: boolean;
}

const LibraryMediaCard: Component<LibraryMediaCardProps> = (props) => {
	// ----------------------------------
	// Functions
	const openMediaAction = (trigger: MediaAction) => {
		props.rowTarget.setTargetId(props.media.id);
		props.rowTarget.setTrigger(trigger, true);
	};

	// ----------------------------------
	// Memos
	const hasUpdatePermission = createMemo(() => {
		return userStore.get.hasPermission([Permissions.MediaUpdate]).all;
	});
	const canReadMedia = createMemo(() => {
		return userStore.get.hasPermission([Permissions.MediaRead]).all;
	});
	const hasCreatePermission = createMemo(() => {
		return userStore.get.hasPermission([Permissions.MediaCreate]).all;
	});
	const hasDeletePermission = createMemo(() => {
		return userStore.get.hasPermission([Permissions.MediaDelete]).all;
	});
	const hasGenerateAltTextPermission = createMemo(() => {
		return userStore.get.hasPermission([Permissions.AiGenerateAltText]).all;
	});
	const ownership = createMemo(() => props.media.ownership);
	const isLibrary = createMemo(() => ownership().type === "library");
	const isOwn = createMemo(() => {
		const current = ownership();
		return current.type === "user" && current.userId === userStore.get.user?.id;
	});
	//* other people's personal media and system media can only be viewed, downloaded or removed here
	const canEdit = createMemo(
		() => hasUpdatePermission() && (isLibrary() || isOwn()),
	);
	const canRestore = createMemo(
		() => hasUpdatePermission() && ownership().type !== "system",
	);
	const canDelete = createMemo(
		() => hasDeletePermission() && ownership().type !== "system",
	);
	const ownershipLabel = createMemo(() => {
		const current = ownership();
		if (current.type === "system") return T()("media.ownership.system");
		if (current.type !== "user") return undefined;
		if (isOwn() || !props.ownerName) return T()("media.ownership.personal");
		return T()("media.ownership.owned.by", { name: props.ownerName });
	});
	const aiAltAccessDisabledToast = createMemo(() => {
		if (
			props.aiAltAccessState?.disabled !== true ||
			props.aiAltAccessState.reason === "no-permission"
		) {
			return undefined;
		}

		return {
			title: props.aiAltAccessState.title,
			message: props.aiAltAccessState.message,
			status: "warning" as const,
		};
	});
	const showCropAction = createMemo(() => {
		return (
			props.media.status === "ready" &&
			props.media.type === "image" &&
			isSupportedCropMimeType(props.media.meta.mimeType) &&
			!props.showingDeleted?.() &&
			props.onCrop !== undefined
		);
	});
	const actionMenuActions = createMemo<ActionMenuItem[]>(() => [
		{
			label: T()("common.preview"),
			type: "button",
			icon: "eye",
			onClick: () => openMediaAction("view"),
			permission: true,
			show: props.showingDeleted?.() === true || !canEdit(),
		},
		{
			label: T()("common.edit"),
			type: "button",
			icon: "pen",
			onClick: () => openMediaAction("update"),
			permission: canEdit(),
			show: !props.showingDeleted?.(),
		},
		{
			label: T()("common.restore"),
			type: "button",
			icon: "restore",
			onClick: () => openMediaAction("restore"),
			permission: canRestore(),
			show: props.showingDeleted?.() === true,
			variant: "primary",
		},
		{
			label: T()("media.images.action"),
			type: "group",
			icon: "image",
			show:
				props.media.type === "image" &&
				props.media.status === "ready" &&
				canEdit(),
			actions: [
				{
					label: T()("media.crop.action"),
					type: "button",
					icon: "crop",
					onClick: () => {
						props.onCrop?.(props.media);
					},
					permission: hasUpdatePermission(),
					show: showCropAction(),
				},
				{
					label: T()("ai.media.alt.generate.action"),
					type: "button",
					icon: "sparkle",
					onClick: () => {
						props.onGenerateAlt?.(props.media);
					},
					permission: hasGenerateAltTextPermission(),
					disabled:
						props.aiAltAccessState?.disabled === true &&
						props.aiAltAccessState.reason !== "no-permission",
					disabledToast: aiAltAccessDisabledToast(),
					show:
						props.aiAltFeatureEnabled !== false &&
						props.onGenerateAlt !== undefined &&
						!props.showingDeleted?.() &&
						hasUpdatePermission(),
				},
				{
					label: T()("media.processed.clear.action"),
					type: "button",
					icon: "broom",
					onClick: () => openMediaAction("clear"),
					permission: hasUpdatePermission(),
					variant: "danger",
				},
			],
		},
		{
			label: T()("media.share.links.action"),
			type: "group",
			icon: "share",
			//* personal and system media can't be shared by link
			show:
				!props.showingDeleted?.() &&
				props.media.status === "ready" &&
				isLibrary(),
			actions: [
				{
					label: T()("media.share.links.create.action"),
					type: "button",
					icon: "plus",
					onClick: () => openMediaAction("createShareLink"),
					permission: hasCreatePermission(),
				},
				{
					label: T()("media.share.links.view.action"),
					type: "button",
					icon: "eye",
					onClick: () => openMediaAction("viewShareLinks"),
					permission: canReadMedia(),
				},
				{
					label: T()("common.share.via"),
					type: "button",
					icon: "share",
					onClick: () => void shareMediaFile(props.media),
					permission: canReadMedia(),
					show: canShareMediaFile(props.media),
				},
				{
					label: T()("media.share.links.delete.action"),
					type: "button",
					icon: "trash",
					onClick: () => openMediaAction("deleteAllShareLinks"),
					permission: hasUpdatePermission(),
					variant: "danger",
				},
			],
		},
		{
			label: T()("common.download"),
			type: "button",
			icon: "download",
			onClick: () => openMediaAction("download"),
			permission: canReadMedia(),
			show: !props.showingDeleted?.() && props.media.status === "ready",
		},
		{
			label: T()("common.export"),
			type: "button",
			icon: "export",
			onClick: () => openMediaAction("export"),
			permission: canReadMedia(),
			//* personal and system media belong to their owner, so only library media moves between sites
			show:
				!props.showingDeleted?.() &&
				props.media.status === "ready" &&
				isLibrary(),
		},
		{
			label: T()("media.library.add.action"),
			type: "button",
			icon: "user",
			onClick: () => openMediaAction("addToLibrary"),
			permission: hasCreatePermission(),
			show: isOwn() && !props.showingDeleted?.(),
			variant: "danger",
		},
		{
			label: T()("common.delete"),
			type: "button",
			icon: "trash",
			onClick: () => openMediaAction("delete"),
			permission: canDelete(),
			show: !props.showingDeleted?.(),
			variant: "danger",
		},
		{
			label: T()("actions.delete.permanently"),
			type: "button",
			icon: "trash",
			onClick: () => openMediaAction("deletePermanently"),
			permission: canDelete(),
			show: props.showingDeleted?.() !== false,
			variant: "danger",
		},
	]);

	// ----------------------------------------
	// Render
	return (
		<MediaCard
			mode="library"
			media={props.media}
			contentLocale={props.contentLocale}

			ownershipLabel={ownershipLabel()}
			actions={actionMenuActions()}
			selected={props.selection.isSelected(props.media)}
			showSelection={props.selection.count() > 0}
			onSelect={props.onSelect}
			onOpen={() =>
				openMediaAction(
					props.showingDeleted?.() || !canEdit() ? "view" : "update",
				)
			}
		/>
	);
};

export default LibraryMediaCard;
