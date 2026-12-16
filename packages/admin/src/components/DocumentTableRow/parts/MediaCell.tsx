import type { Refs } from "@types";
import { type Component, createMemo, Show } from "solid-js";
import MediaIcon from "@/components/MediaPreview/MediaIcon";
import MissingValue from "@/components/MissingValue/MissingValue";
import TableValueList from "@/components/Table/parts/TableValueList";
import Table from "@/components/Table/Table";
import { mediaDisplayTitle } from "@/utils/media-file-details";

const MediaCell: Component<{
	column?: string;
	ids: number[];
	media?: Refs["media"];
	contentLocale: string;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const files = createMemo(() =>
		props.ids.map((id) => {
			const media = props.media?.find((item) => item.id === id);
			return {
				media,
				title: media ? mediaDisplayTitle(media, props.contentLocale) : `#${id}`,
			};
		}),
	);

	// ----------------------------------------
	// Render
	return (
		<Table.Cell column={props.column} minWidth={180}>
			<Show when={files()[0]} fallback={<MissingValue />}>
				{(first) => (
					<div class="flex min-w-0 items-center gap-2">
						<Show when={first().media}>
							{(media) => <MediaIcon media={media()} />}
						</Show>
						<TableValueList
							labels={files().map((file) => file.title)}
							limit={1}
						/>
					</div>
				)}
			</Show>
		</Table.Cell>
	);
};

export default MediaCell;
