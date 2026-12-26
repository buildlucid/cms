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

/** Look up a job in its owner's admin translations, falling back to its key. */
export const getJobLabel = (key: string) => {
	const [owner, name] = key.split(":");
	const scope = owner === "core" ? owner : `plugin.${owner}`;
	return T()(`${scope}.jobs.${name}.label`, { defaultValue: key });
};

/** Show the schedule name without repeating the job key. */
export const getJobScheduleLabel = (key?: string | null) => {
	if (!key) return;
	const [, name = key] = key.split("/");
	return T()(`jobs.schedules.names.${name}`, { defaultValue: name });
};

/** Keep the same status label and color on a job, its schedule and the last run. */
export const getJobStatusDetail = (status?: JobState): DetailsListItem => ({
	label: T()("common.status"),
	type: "pill",
	value: status && T()(`common.status.${status}`),
	pillVariant: status && jobStatusPills[status],
	show: !!status,
});
