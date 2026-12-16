import type { JobScheduleSummary, JobStatus } from "@types";
import type { DetailsListItem } from "@/components/DetailsList/DetailsList";
import type { PillVariant } from "@/components/Pill/Pill";
import T from "@/translations";

type JobState = JobStatus | JobScheduleSummary["state"];

export const jobStatusPills: Record<JobState, PillVariant> = {
	active: "success-subtle",
	paused: "warning-subtle",
	queued: "outline",
	running: "primary-subtle",
	completed: "success-subtle",
	failed: "danger-subtle",
	canceled: "outline",
};

/** Keep the same status label and colour on a job, its schedule and the last run. */
export const getJobStatusDetail = (status?: JobState): DetailsListItem => ({
	label: T()("common.status"),
	type: "pill",
	value: status && T()(`common.status.${status}`),
	pillVariant: status && jobStatusPills[status],
	show: !!status,
});
