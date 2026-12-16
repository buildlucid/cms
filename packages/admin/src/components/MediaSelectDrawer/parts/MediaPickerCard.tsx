import type { Media } from "@types";
import { type Component, createMemo } from "solid-js";
import MediaCard from "@/components/MediaCard/MediaCard";
import { Permissions } from "@/constants/permissions";
import type useRowTarget from "@/hooks/useRowTarget/useRowTarget";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";

interface MediaPickerCardProps {
	media: Media;
	contentLocale?: string;
	onSelect: (range: boolean) => void;
	disabled?: boolean;
	selected: boolean;
	rowTarget: ReturnType<typeof useRowTarget<"clear" | "restore">>;
	showingDeleted: boolean;
}

const MediaPickerCard: Component<MediaPickerCardProps> = (props) => {
	// ----------------------------------------
	// Memos
	const hasUpdatePermission = createMemo(
		() => userStore.get.hasPermission([Permissions.MediaUpdate]).all,
	);

	// ----------------------------------------
	// Render
	return (
		<MediaCard
			mode="picker"
			media={props.media}
			contentLocale={props.contentLocale}
			selected={props.selected}
			disabled={props.disabled}
			onSelect={props.onSelect}
			actions={[
				{
					label: T()("common.restore"),
					type: "button",
					icon: "restore",
					onClick: () => {
						props.rowTarget.setTargetId(props.media.id);
						props.rowTarget.setTrigger("restore", true);
					},
					permission: hasUpdatePermission(),
					show: props.showingDeleted,
					variant: "primary",
					sortOrder: 50,
				},
				{
					label: T()("media.processed.clear.action"),
					type: "button",
					icon: "broom",
					onClick: () => {
						props.rowTarget.setTargetId(props.media.id);
						props.rowTarget.setTrigger("clear", true);
					},
					show: props.media.type === "image" && props.media.status === "ready",
					permission: hasUpdatePermission(),
					variant: "danger",
					sortOrder: 70,
				},
			]}
		/>
	);
};

export default MediaPickerCard;
