import { useLocation, useNavigate } from "@solidjs/router";
import type { MediaFolder } from "@types";
import classNames from "classnames";
import { TbFillFolder } from "solid-icons/tb";
import { type Component, createMemo, Show } from "solid-js";
import ActionMenu from "@/components/ActionMenu/ActionMenu";
import Checkbox from "@/components/Checkbox/Checkbox";
import { Permissions } from "@/constants/permissions";
import { useInterfaceDirection } from "@/hooks/useInterfaceDirection/useInterfaceDirection";
import type { TableSelection } from "@/hooks/useTableSelection/useTableSelection";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import helpers from "@/utils/helpers";
import { getMediaFolderRoute } from "@/utils/route-helpers";

export const MediaFolderCardLoading: Component = () => {
	// ----------------------------------
	// Return
	// ----------------------------------------
	// Render
	return (
		<li class="flex items-center gap-3 rounded-lg border border-line bg-card px-3 py-2.5">
			<span class="skeleton block size-5 self-start" />
			<div class="flex-1">
				<span class="skeleton block h-5 w-1/2 mb-0.5" />
				<span class="skeleton block h-4 w-2/3" />
			</div>
		</li>
	);
};

export const MediaFolderCard: Component<{
	folder: MediaFolder;
	selection: TableSelection<MediaFolder>;
	dropTarget: boolean;
	onEdit: () => void;
	onDelete: () => void;
}> = (props) => {
	// ----------------------------------
	// State & Hooks
	const location = useLocation();
	const navigate = useNavigate();
	const interfaceDirection = useInterfaceDirection();

	// ----------------------------------
	// Memos
	const hasDeletePermission = createMemo(() => {
		return userStore.get.hasPermission([Permissions.MediaDelete]).all;
	});
	const isSelected = createMemo(() => {
		return props.selection.isSelected(props.folder);
	});

	// ----------------------------------
	// Handlers
	const navigateToFolder = (event?: MouseEvent) => {
		if (event?.shiftKey && hasDeletePermission()) {
			props.selection.toggle(props.folder);
			return;
		}
		navigate(getMediaFolderRoute(props.folder.id, location.search), {
			scroll: false,
		});
	};

	// ----------------------------------
	// Render
	return (
		<li
			data-media-folder={props.folder.id}
			class={classNames(
				"group relative flex min-w-0 items-center gap-3 rounded-lg cursor-pointer select-none border px-3 py-2.5 transition-colors data-dragging:shadow-overlay",
				isSelected() || props.dropTarget
					? "bg-primary-low border-primary-low-border"
					: "bg-card border-line hover:border-body/25 hover:bg-card-hover",
			)}
		>
			<div class="relative grid size-5 shrink-0 self-start place-items-center">
				<TbFillFolder
					size={20}
					class={classNames("text-icon", {
						invisible: isSelected(),
						"group-hover:invisible group-focus-within:invisible pointer-coarse:invisible":
							hasDeletePermission(),
					})}
				/>
				<Show when={hasDeletePermission()}>
					<div
						data-no-drag
						class={classNames(
							"absolute inset-0 z-10 grid place-items-center group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100",
							{ "opacity-0": !isSelected() },
						)}
					>
						<Checkbox
							aria-label={T()("common.select.named", {
								name: props.folder.title,
							})}
							id={`media-folder-card-${props.folder.id}`}
							value={isSelected()}
							onChange={() => {
								props.selection.toggle(props.folder);
							}}
						/>
					</div>
				</Show>
			</div>
			<button
				data-drag-handle
				type="button"
				class="min-w-0 flex-1 rounded-sm text-start focus-ring after:absolute after:inset-0"
				onClick={navigateToFolder}
			>
				<span
					class="mb-0.5 line-clamp-2 wrap-anywhere text-sm font-medium text-title"
					title={props.folder.title}
				>
					{props.folder.title}
				</span>
				<span class="block truncate text-xs text-muted">
					{helpers.formatMediaFolderSummary(
						props.folder.folderCount,
						props.folder.mediaCount,
					)}
				</span>
			</button>
			<ActionMenu
				aria-label={T()("common.actions.options.for", {
					name: props.folder.title,
				})}
				class="relative"
				variant="ghost"
				size="xs"
				actions={[
					{
						label: T()("common.edit"),
						type: "button",
						icon: "pen",
						onClick: props.onEdit,
						permission: Permissions.MediaUpdate,
						sortOrder: 0,
					},
					{
						label: T()("common.delete"),
						type: "button",
						icon: "trash",
						onClick: props.onDelete,
						permission: hasDeletePermission(),
						sortOrder: 70,
						variant: "danger",
					},
				]}
				placement={interfaceDirection.isRtl() ? "bottom-start" : "bottom-end"}
			/>
		</li>
	);
};
