import { type Component, createMemo } from "solid-js";
import HomeCard from "@/components/HomeCard/HomeCard";
import type { HomeWidgetSize } from "@/components/HomeWidgets/types";
import ProgressBar from "@/components/ProgressBar/ProgressBar";
import useGetSettings from "@/services/api/settings/useGetSettings";
import T from "@/translations";
import helpers from "@/utils/helpers";
import { getStorageUsage } from "@/utils/media-storage";

const StorageWidget: Component<{ size: HomeWidgetSize }> = () => {
	// ----------------------------------------
	// Queries
	const settings = useGetSettings({
		queryParams: { include: { media: true } },
	});

	// ----------------------------------------
	// Memos
	const storage = createMemo(() => settings.data?.data.media?.storage);
	const used = createMemo(() => {
		const current = storage();
		return current ? helpers.bytesToSize(current.used) : "-";
	});
	const usage = createMemo(() => getStorageUsage(storage()));
	const labels = createMemo(() => {
		if (settings.isError) return { start: T()("home.widget.storage.error") };
		const current = storage();
		//* a blank label keeps its line, so the card doesn't grow when the text arrives
		if (!current) return { start: "\u00a0" };
		if (usage().unlimited || !current.total) {
			return { start: T()("home.widget.storage.unlimited") };
		}
		return {
			start: T()("home.widget.storage.used", { percent: usage().percent }),
			end: helpers.bytesToSize(current.total),
		};
	});

	// ----------------------------------------
	// Render
	return (
		<HomeCard
			title={T()("home.widget.storage.label")}
			href="/admin/system/diagnostics"
			padding="md"
		>
			<div class="flex grow flex-col justify-end gap-1.5">
				<p class="text-2xl tabular-nums text-title">{used()}</p>
				<ProgressBar
					value={usage().percent}
					size="sm"
					variant={usage().percent >= 90 ? "warning" : "primary"}
					labels={labels()}
				/>
			</div>
		</HomeCard>
	);
};

export default StorageWidget;
