import { type Component, createMemo } from "solid-js";
import type { HomeWidgetSize } from "@/components/HomeWidgets/types";
import useGetSettings from "@/services/api/settings/useGetSettings";
import T from "@/translations";
import helpers from "@/utils/helpers";
import { getStorageMeter } from "@/utils/media-storage";
import UsageCard from "./UsageCard";

const StorageWidget: Component<{ size: HomeWidgetSize }> = () => {
	// ----------------------------------------
	// Queries
	const settings = useGetSettings({
		queryParams: { include: { media: true } },
	});

	// ----------------------------------------
	// Memos
	const storage = createMemo(() => settings.data?.data.media?.storage);
	const meter = createMemo(() => {
		const usage = getStorageMeter(storage());
		if (!usage) return;
		return {
			percent: usage.percent,
			variant: usage.variant,
			start: T()("home.widget.storage.used", { percent: usage.percent }),
			end: helpers.bytesToSize(usage.total),
		};
	});
	const value = createMemo(() => {
		const used = storage()?.used;
		return used == null ? undefined : helpers.bytesToSize(used);
	});

	// ----------------------------------------
	// Render
	return (
		<UsageCard
			title={T()("home.widget.storage.label")}
			href="/admin/system/diagnostics"
			loading={settings.isLoading}
			onRetry={() => void settings.refetch()}
			value={value()}
			meter={meter()}
			fallback={
				storage()?.total === 0
					? T()("media.storage.limit", { storage: helpers.bytesToSize(0) })
					: T()("home.widget.storage.unlimited")
			}
		/>
	);
};

export default StorageWidget;
