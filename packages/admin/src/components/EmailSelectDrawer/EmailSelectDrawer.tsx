import type { EmailRef } from "@types";
import {
	TbOutlineAt,
	TbOutlineCalendar,
	TbOutlineCircleCheck,
	TbOutlineLetterT,
	TbOutlineStack2,
} from "solid-icons/tb";
import { type Component, For } from "solid-js";
import Drawer from "@/components/Drawer/Drawer";
import EmptyState from "@/components/EmptyState/EmptyState";
import Pagination from "@/components/Pagination/Pagination";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import QueryToolbar from "@/components/QueryToolbar/QueryToolbar";
import SelectionFooter from "@/components/SelectionFooter/SelectionFooter";
import Table from "@/components/Table/Table";
import useQueryState, {
	pagination,
	sort,
	textFilter,
} from "@/hooks/useQueryState/useQueryState";
import {
	type ReferenceSelectionProps,
	type ReferenceSelectionResult,
	useReferenceSelection,
} from "@/hooks/useReferenceSelection/useReferenceSelection";
import api from "@/services/api";
import T from "@/translations";
import { emailStatusPills, formatEmailRecipients } from "@/utils/emails";
import { emailResponseToRef } from "@/utils/relation-field-helpers";

interface EmailSelectOptions extends ReferenceSelectionProps<EmailRef> {
	allowInternal?: boolean;
}

interface EmailSelectDrawerProps {
	state: EmailSelectOptions & {
		open: boolean;
		setOpen: (state: boolean) => void;
		zIndex?: number;
	};
	callbacks: Pick<EmailSelectContentProps, "onSelect">;
}

interface EmailSelectContentProps extends EmailSelectOptions {
	onClose: () => void;
	onSelect: (selection: ReferenceSelectionResult<EmailRef>) => void;
}

const EmailSelectDrawer: Component<EmailSelectDrawerProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Drawer.Root
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			zIndex={props.state.zIndex}
		>
			<Drawer.Header>
				<Drawer.Title>
					{props.state.multiple
						? T()("emails.select.title.multiple")
						: T()("emails.select.title")}
				</Drawer.Title>
			</Drawer.Header>
			<Drawer.Body>
				<EmailSelectContent
					multiple={props.state.multiple}
					maxItems={props.state.maxItems}
					allowInternal={props.state.allowInternal}
					selected={props.state.selected}
					selectedRefs={props.state.selectedRefs}
					onClose={() => props.state.setOpen(false)}
					onSelect={(selection) => {
						props.callbacks.onSelect(selection);
						props.state.setOpen(false);
					}}
				/>
			</Drawer.Body>
		</Drawer.Root>
	);
};

const EmailSelectContent: Component<EmailSelectContentProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const selection = useReferenceSelection(props, emailResponseToRef);
	const searchParams = useQueryState({
		mode: "memory",
		schema: {
			filters: {
				subject: textFilter(),
				recipient: textFilter(),
				template: textFilter(),
				currentStatus: textFilter(),
			},
			sorts: {
				createdAt: sort({ defaultValue: "desc" }),
				lastAttemptedAt: sort(),
			},
			pagination: pagination({ defaultPerPage: 20 }),
		},
		singleSort: true,
	});

	// ----------------------------------------
	// Queries
	//* internal emails are listed only when the field opts in, and system notification emails never are
	const emails = api.email.useGetMultiple({
		queryParams: {
			queryString: searchParams.queryString,
			filters: {
				type: () =>
					props.allowInternal === true
						? ["external", "internal"]
						: ["external"],
				isSystem: 0,
			},
		},
		enabled: () => searchParams.ready(),
	});

	// ----------------------------------------
	// Render
	return (
		<div class="flex h-full flex-col">
			<QueryToolbar
				queryState={searchParams}
				padding="none"
				class="mb-4"
				search
				filterSubject={T()("common.email")}
				filterFields={[
					{
						label: T()("common.subject"),
						key: "subject",
						type: "text",
					},
					{
						label: T()("common.recipient"),
						key: "recipient",
						type: "text",
					},
					{
						label: T()("email.templates.singular"),
						key: "template",
						type: "text",
					},
					{
						label: T()("common.status"),
						key: "currentStatus",
						type: "select",
						options: [
							{ label: T()("common.status.sent"), value: "sent" },
							{ label: T()("common.status.delivered"), value: "delivered" },
							{ label: T()("common.status.failed"), value: "failed" },
							{ label: T()("common.status.delayed"), value: "delayed" },
							{ label: T()("common.status.complained"), value: "complained" },
							{ label: T()("common.status.bounced"), value: "bounced" },
							{ label: T()("common.status.clicked"), value: "clicked" },
							{ label: T()("common.status.opened"), value: "opened" },
							{ label: T()("common.status.scheduled"), value: "scheduled" },
						],
					},
				]}
				sorts={[
					{
						label: T()("common.created.at"),
						key: "createdAt",
					},
					{
						label: T()("common.last.attempt.at"),
						key: "lastAttemptedAt",
					},
				]}
				onResetFilters={searchParams.clearFilters}
			/>

			<QueryBoundary
				error={emails.isLoadingError}
				onRetry={() => emails.refetch()}
				empty={emails.data?.data.length === 0}
				queryState={searchParams}
				onResetFilters={searchParams.clearFilters}
				emptyFallback={
					<EmptyState
						title={T()("empty.states.emails.title")}
						description={T()("empty.states.emails.description")}
					/>
				}
				appearance="panel"
			>
				<Table.Root
					id="emails.select"
					rowCount={emails.data?.data.length || 0}
					queryState={searchParams}
					columns={[
						{
							label: T()("common.select"),
							hideLabel: true,
							key: "select",
						},
						{
							label: T()("common.status"),
							key: "currentStatus",
							icon: TbOutlineCircleCheck,
						},
						{
							label: T()("common.subject"),
							key: "subject",
							icon: TbOutlineLetterT,
						},
						{
							label: T()("common.to"),
							key: "to",
							icon: TbOutlineAt,
						},
						{
							label: T()("email.templates.singular"),
							key: "template",
							icon: TbOutlineStack2,
						},
						{
							label: T()("common.created.at"),
							key: "createdAt",
							icon: TbOutlineCalendar,
						},
					]}
					loading={emails.isLoading}
					stale={emails.isPlaceholderData}
					padding="sm"
					variant="secondary"
				>
					<For keyed={false} each={emails.data?.data || []}>
						{(email, i) => (
							<Table.Row
								index={i}
								selection={{
									selected: selection.isSelected(email()),
									disabled: selection.disabled(email()),
									onChange: () => selection.toggle(email()),
								}}
							>
								<Table.Pill
									column="currentStatus"
									dot
									text={T()(`common.status.${email().currentStatus}`)}
									variant={emailStatusPills[email().currentStatus]}
								/>
								<Table.Text
									column="subject"
									text={email().mailDetails.subject}
									maxLines={1}
								/>
								<Table.Text
									column="to"
									text={formatEmailRecipients(email().mailDetails.to)}
									maxLines={1}
								/>
								<Table.Text
									column="template"
									text={email().mailDetails.template}
									maxLines={1}
								/>
								<Table.Date
									includeTime
									column="createdAt"
									date={email().createdAt}
								/>
							</Table.Row>
						)}
					</For>
				</Table.Root>
				<Pagination
					perPage={[10, 20, 40]}
					queryState={searchParams}
					pagination={emails.data?.pagination}
					loading={emails.isLoading}
					padding="sm"
					class="mt-auto"
				/>
			</QueryBoundary>

			<SelectionFooter
				count={selection.count()}
				max={selection.limit()}
				allowClear={
					(props.selected?.length ?? props.selectedRefs?.length ?? 0) > 0
				}
				onClose={props.onClose}
				onConfirm={() => props.onSelect(selection.result())}
			/>
		</div>
	);
};

export default EmailSelectDrawer;
