import type { Job } from "@types";
import { type Component, createMemo } from "solid-js";
import Table from "@/components/Table/Table";
import { Permissions } from "@/constants/permissions";
import type useRowTarget from "@/hooks/useRowTarget/useRowTarget";
import T from "@/translations";
import { getJobScheduleLabel, jobStatusPills } from "@/utils/jobs";
import JobDetailsCell from "./parts/JobDetailsCell";

interface JobRowProps {
	index: number;
	job: Job;
	rowTarget?: ReturnType<typeof useRowTarget<"details">>;
}

const JobTableRow: Component<JobRowProps> = (props) => {
	// ----------------------------------
	// Memos
	const trigger = createMemo(() => {
		if (props.job.scheduleKey) {
			return T()("jobs.trigger.schedule", {
				name: getJobScheduleLabel(props.job.scheduleKey),
			});
		}
		if (props.job.triggerType === "schedule") return T()("common.schedule");
		return T()("jobs.trigger.enqueue");
	});

	// ----------------------------------
	// Render
	return (
		<Table.Row
			index={props.index}
			actions={
				props.rowTarget
					? [
							{
								label: T()("common.details"),
								type: "button",
								icon: "info",
								onClick: () => {
									props.rowTarget?.setTargetId(props.job.id);
									props.rowTarget?.setTrigger("details", true);
								},
								permission: Permissions.JobsRead,
								sortOrder: 0,
							},
						]
					: []
			}
		>
			<Table.Pill
				column="status"
				dot
				text={T()(`common.status.${props.job.status}`)}
				variant={jobStatusPills[props.job.status]}
			/>
			<JobDetailsCell column="job" job={props.job} />
			<Table.Text column="trigger" text={trigger()} minWidth={220} />
			<Table.Pill
				column="attempts"
				text={`${props.job.attempts}/${props.job.maxAttempts}`}
				variant={"outline"}
			/>
			<Table.Date includeTime column="createdAt" date={props.job.createdAt} />
			<Table.Date
				includeTime
				column="finishedAt"
				date={
					props.job.completedAt ?? props.job.failedAt ?? props.job.canceledAt
				}
			/>
		</Table.Row>
	);
};

export default JobTableRow;
