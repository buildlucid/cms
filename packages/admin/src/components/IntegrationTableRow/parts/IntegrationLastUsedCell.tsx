import type { Integration } from "@types";
import { type Component, createMemo, Show } from "solid-js";
import DateText from "@/components/DateText/DateText";
import Table from "@/components/Table/Table";

interface IntegrationLastUsedCellProps {
	column?: string;
	integration: Integration;
}

const IntegrationLastUsedCell: Component<IntegrationLastUsedCellProps> = (
	props,
) => {
	// ----------------------------------------
	// Memos
	const meta = createMemo(() =>
		[props.integration.lastUsedIp, props.integration.lastUsedUserAgent]
			.filter(Boolean)
			.join(" · "),
	);

	// ----------------------------------------
	// Render
	return (
		<Table.Cell column={props.column} minWidth={280}>
			<div class="flex min-w-0 flex-col gap-1">
				<DateText date={props.integration.lastUsedAt} />
				<Show when={meta()}>
					<span class="max-w-80 truncate text-xs text-muted" title={meta()}>
						{meta()}
					</span>
				</Show>
			</div>
		</Table.Cell>
	);
};

export default IntegrationLastUsedCell;
