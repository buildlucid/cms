import type { Job } from "@types";
import { type Component, Show } from "solid-js";
import MissingValue from "@/components/MissingValue/MissingValue";
import Table from "@/components/Table/Table";
import { getJobLabel } from "@/utils/jobs";

interface JobDetailsCellProps {
	column?: string;
	job: Job;
}

const JobDetailsCell: Component<JobDetailsCellProps> = (props) => {
	// ----------------------------------
	// Render
	return (
		<Table.Cell column={props.column} minWidth={260}>
			<Show when={props.job.jobKey} fallback={<MissingValue />}>
				<span class="truncate text-sm text-title" title={props.job.jobKey}>
					{getJobLabel(props.job.jobKey)}{" "}
					<span class="text-muted">v{props.job.jobVersion}</span>
				</span>
			</Show>
		</Table.Cell>
	);
};

export default JobDetailsCell;
