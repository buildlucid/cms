import type { JobScheduleSummary } from "@types";
import type { Component } from "solid-js";
import Table from "@/components/Table/Table";
import { Permissions } from "@/constants/permissions";
import type useRowTarget from "@/hooks/useRowTarget/useRowTarget";
import T from "@/translations";
import { getJobLabel, jobStatusPills } from "@/utils/jobs";
import JobScheduleDetailsCell from "./parts/JobScheduleDetailsCell";

interface JobScheduleRowProps {
	index: number;
	schedule: JobScheduleSummary;
	rowTarget: ReturnType<
		typeof useRowTarget<"details" | "runs" | "state", string>
	>;
	triggerPending: boolean;
	onTrigger: () => void;
}

const JobScheduleTableRow: Component<JobScheduleRowProps> = (props) => {
	// ----------------------------------
	// Memos
	const lastResult = () => {
		const status = props.schedule.lastRun?.status;
		return {
			text: status && T()(`common.status.${status}`),
			variant: status && jobStatusPills[status],
		};
	};

	// ----------------------------------
	// Render
	return (
		<Table.Row
			index={props.index}
			actions={[
				{
					label: T()("common.details"),
					type: "button",
					icon: "info",
					onClick: () => {
						props.rowTarget.setTargetId(props.schedule.key);
						props.rowTarget.setTrigger("details", true);
					},
					permission: Permissions.JobsRead,
					sortOrder: 0,
				},
				{
					label: T()("jobs.schedules.runs"),
					type: "button",
					icon: "clock",
					onClick: () => {
						props.rowTarget.setTargetId(props.schedule.key);
						props.rowTarget.setTrigger("runs", true);
					},
					permission: Permissions.JobsRead,
					sortOrder: 10,
				},
				{
					label: T()("jobs.schedules.run.now"),
					type: "button",
					icon: "rotate",
					excludeFromRowClick: true,
					permission: Permissions.JobsRun,
					disabled: props.triggerPending,
					onClick: props.onTrigger,
					variant: "primary",
					sortOrder: 50,
				},
				{
					label:
						props.schedule.state === "paused"
							? T()("jobs.schedules.resume")
							: T()("jobs.schedules.pause"),
					type: "button",
					icon: props.schedule.state === "paused" ? "check" : "ban",
					excludeFromRowClick: true,
					permission: Permissions.JobsUpdate,
					variant: props.schedule.state === "paused" ? "primary" : "danger",
					onClick: () => {
						props.rowTarget.setTargetId(props.schedule.key);
						props.rowTarget.setTrigger("state", true);
					},
					sortOrder: 70,
				},
			]}
		>
			<Table.Pill
				column="state"
				dot
				text={T()(`common.status.${props.schedule.state}`)}
				variant={jobStatusPills[props.schedule.state]}
			/>
			<JobScheduleDetailsCell column="shortKey" schedule={props.schedule} />
			<Table.Text
				column="jobKey"
				text={`${getJobLabel(props.schedule.jobKey)} v${props.schedule.jobVersion}`}
				minWidth={260}
			/>
			<Table.Date
				column="nextRunAt"
				date={props.schedule.nextRunAt}
				includeTime
			/>
			<Table.Pill column="lastResult" dot {...lastResult()} />
		</Table.Row>
	);
};

export default JobScheduleTableRow;
