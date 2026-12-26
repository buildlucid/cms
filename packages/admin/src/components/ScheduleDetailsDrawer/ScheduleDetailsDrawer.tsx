import { type Accessor, type Component, createMemo, Show } from "solid-js";
import Alert from "@/components/Alert/Alert";
import Button from "@/components/Button/Button";
import DetailsList from "@/components/DetailsList/DetailsList";
import Drawer from "@/components/Drawer/Drawer";
import SectionHeading from "@/components/SectionHeading/SectionHeading";
import api from "@/services/api";
import T from "@/translations";
import dateHelpers from "@/utils/date-helpers";
import formatDuration from "@/utils/format-duration";
import {
	getJobLabel,
	getJobScheduleLabel,
	getJobStatusDetail,
} from "@/utils/jobs";

interface ScheduleDetailsPanelProps {
	id: Accessor<string | undefined>;
	state: {
		open: boolean;
		setOpen: (_state: boolean) => void;
	};
}

const ScheduleDetailsDrawer: Component<ScheduleDetailsPanelProps> = (props) => {
	// ----------------------------------
	// Queries
	const schedules = api.jobs.useGetSchedules({
		queryParams: {
			filters: { key: props.id },
			perPage: 1,
		},
		enabled: () => props.state.open && props.id() !== undefined,
	});

	// ----------------------------------
	// Memos
	const schedule = () => schedules.data?.data[0];
	const jobLabel = createMemo(() => {
		const key = schedule()?.jobKey;
		return key ? getJobLabel(key) : undefined;
	});
	const loadError = () => {
		if (schedules.isError) return T()("errors.generic.message");
		if (schedules.isSuccess && !schedule()) {
			return T()("jobs.schedules.unavailable");
		}
	};

	// ----------------------------------
	// Render
	return (
		<Drawer.Root
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			loading={schedules.isLoading}
			error={loadError()}
		>
			<Drawer.Header>
				<Drawer.Title>
					{T()("panels.jobs.schedules.details.title")}
				</Drawer.Title>
			</Drawer.Header>
			<Drawer.Body stack>
				<Show when={schedule()}>
					{(current) => (
						<>
							<SectionHeading title={T()("common.details")} level={3} />
							<DetailsList
								layout="columns"
								items={[
									getJobStatusDetail(current().state),
									{ label: T()("common.key"), value: current().key },
									{
										label: T()("common.schedule"),
										value: getJobScheduleLabel(current().shortKey),
									},
									{
										label: T()("common.job"),
										value: jobLabel(),
										show: jobLabel() !== current().jobKey,
									},
									{ label: T()("jobs.key"), value: current().jobKey },
									{ label: T()("jobs.version"), value: current().jobVersion },
									{
										label: T()("jobs.schedules.expression"),
										value: current().cron,
									},
									{ label: T()("common.timezone"), value: current().timezone },
									{
										label: T()("jobs.schedules.overlap"),
										value: T()(`jobs.schedules.overlap.${current().overlap}`),
									},
									{
										label: T()("jobs.schedules.missed"),
										value: T()(`jobs.schedules.missed.${current().missed}`),
									},
									{
										label: T()("jobs.schedules.next.run.local"),
										value: dateHelpers.formatFullDate(current().nextRunAt),
									},
									{
										label: T()("jobs.schedules.paused.at"),
										value: dateHelpers.formatFullDate(current().pausedAt),
										show: !!current().pausedAt,
									},
								]}
							/>
						</>
					)}
				</Show>
				<Show when={schedule()?.lastRun}>
					{(run) => (
						<>
							<SectionHeading
								title={T()("jobs.schedules.last.run")}
								level={3}
							/>
							<DetailsList
								layout="columns"
								items={[
									{
										label: T()("common.scheduled.for"),
										value: dateHelpers.formatFullDate(run().scheduledFor),
									},
									getJobStatusDetail(run().status),
									{
										label: T()("common.attempts"),
										value: `${run().attempts}/${run().maxAttempts}`,
									},
									{
										label: T()("common.duration"),
										value: formatDuration(run().durationMs),
									},
								]}
							/>
							<Show when={run().errorMessage}>
								{(message) => <Alert variant="danger">{message()}</Alert>}
							</Show>
						</>
					)}
				</Show>
			</Drawer.Body>
			<Drawer.Footer>
				<Drawer.Actions>
					<Button
						size="md"
						variant="outline"
						onClick={() => props.state.setOpen(false)}
					>
						{T()("common.close")}
					</Button>
				</Drawer.Actions>
			</Drawer.Footer>
		</Drawer.Root>
	);
};

export default ScheduleDetailsDrawer;
