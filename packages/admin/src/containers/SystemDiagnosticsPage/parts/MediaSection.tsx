import type { Settings } from "@types";
import { type Component, createMemo, Show } from "solid-js";
import DetailsList from "@/components/DetailsList/DetailsList";
import InfoRow from "@/components/InfoRow/InfoRow";
import ProgressBar from "@/components/ProgressBar/ProgressBar";
import T from "@/translations";
import helpers from "@/utils/helpers";
import { getStorageMeter } from "@/utils/media-storage";

const MediaSection: Component<{ media: NonNullable<Settings["media"]> }> = (
	props,
) => {
	// ----------------------------------------
	// Memos
	const storage = () => props.media.storage;
	const processed = () => props.media.processed;
	const meter = createMemo(() => getStorageMeter(storage()));
	const title = createMemo(() => {
		const remaining = storage().remaining;
		if (remaining == null || !meter()) return T()("media.storage.title");
		return T()(
			remaining < 0
				? "media.storage.over.limit"
				: "media.storage.remaining.title",
			{
				storage: helpers.bytesToSize(Math.abs(remaining)),
			},
		);
	});

	// ----------------------------------------
	// Render
	return (
		<InfoRow.Root
			title={T()("media.info.title")}
			description={T()("media.info.description")}
		>
			<InfoRow.Content title={title()}>
				<Show
					when={meter()}
					fallback={
						<DetailsList
							layout="columns"
							items={[
								{
									label: T()("media.storage.used"),
									value:
										storage().used == null
											? undefined
											: helpers.bytesToSize(storage().used),
								},
								{
									label: T()("common.limit"),
									value:
										storage().total === null
											? T()("common.unlimited")
											: helpers.bytesToSize(storage().total),
								},
							]}
						/>
					}
				>
					{(usage) => (
						<ProgressBar
							aria-label={T()("diagnostics.checks.media.storage")}
							value={usage().percent}
							variant={usage().variant}
							labels={{
								start: T()("media.storage.usage", {
									storage: helpers.bytesToSize(usage().used),
								}),
								end: T()("media.storage.limit", {
									storage: helpers.bytesToSize(usage().total),
								}),
							}}
						/>
					)}
				</Show>
			</InfoRow.Content>
			<InfoRow.Content
				title={T()("media.processed.title")}
				description={T()("media.processed.settings.message")}
			>
				<DetailsList
					layout="columns"
					items={[
						{
							label: T()("common.stored"),
							value: T()(processed().stored ? "common.yes" : "common.no"),
						},
						{
							label: T()("media.processed.limit"),
							value: processed().imageLimit,
						},
						{ label: T()("common.total"), value: processed().total },
					]}
				/>
			</InfoRow.Content>
		</InfoRow.Root>
	);
};

export default MediaSection;
