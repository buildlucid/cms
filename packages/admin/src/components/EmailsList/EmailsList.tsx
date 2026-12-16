import {
	TbOutlineAt,
	TbOutlineBolt,
	TbOutlineCalendar,
	TbOutlineCircleCheck,
	TbOutlineLetterT,
	TbOutlineSend,
	TbOutlineStack2,
	TbOutlineTag,
} from "solid-icons/tb";
import { type Component, For } from "solid-js";
import DeleteEmailModal from "@/components/DeleteEmailModal/DeleteEmailModal";
import EmailTableRow from "@/components/EmailTableRow/EmailTableRow";
import EmptyState from "@/components/EmptyState/EmptyState";
import Listing, { useListing } from "@/components/Listing/Listing";
import PreviewEmailDrawer from "@/components/PreviewEmailDrawer/PreviewEmailDrawer";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import ResendEmailModal from "@/components/ResendEmailModal/ResendEmailModal";
import ViewEmailTransactionsDrawer from "@/components/ViewEmailTransactionsDrawer/ViewEmailTransactionsDrawer";
import useRowTarget from "@/hooks/useRowTarget/useRowTarget";
import api from "@/services/api";
import T from "@/translations";

export const EmailsList: Component = () => {
	// ----------------------------------
	// Hooks
	const listing = useListing();
	const rowTarget = useRowTarget({
		triggers: {
			preview: false,
			delete: false,
			resend: false,
			transactions: false,
		},
	});

	// ----------------------------------
	// Queries
	const emails = api.email.useGetMultiple({
		queryParams: {
			queryString: listing.queryState.queryString,
		},
		enabled: () => listing.queryState.ready(),
	});

	// ----------------------------------------
	// Render
	return (
		<>
			<QueryBoundary
				error={emails.isLoadingError}
				onRetry={() => emails.refetch()}
				empty={emails.data?.data.length === 0}
				queryState={listing.queryState}
				emptyFallback={
					<EmptyState
						title={T()("empty.states.emails.title")}
						description={T()("empty.states.emails.description")}
					/>
				}
				class="flex-1 h-full"
			>
				<Listing.Table
					id="emails.list.v2"
					rowCount={emails.data?.data.length || 0}
					columns={[
						{
							label: T()("common.status"),
							key: "currentStatus",
							icon: TbOutlineCircleCheck,
							minWidth: 140,
						},
						{
							label: T()("common.subject"),
							key: "subject",
							icon: TbOutlineLetterT,
							minWidth: 320,
						},
						{
							label: T()("common.to"),
							key: "to",
							icon: TbOutlineAt,
							minWidth: 240,
						},
						{
							label: T()("email.templates.singular"),
							key: "template",
							icon: TbOutlineStack2,
							minWidth: 180,
						},
						{
							label: T()("common.type"),
							key: "type",
							icon: TbOutlineTag,
							minWidth: 120,
						},
						{
							label: T()("common.priority"),
							key: "priority",
							icon: TbOutlineBolt,
							minWidth: 120,
						},
						{
							label: T()("common.attempt.count"),
							key: "attemptCount",
							icon: TbOutlineSend,
							sortable: true,
							minWidth: 140,
						},
						{
							label: T()("common.last.attempt.at"),
							key: "lastAttemptedAt",
							icon: TbOutlineCalendar,
							sortable: true,
							minWidth: 170,
						},
					]}
					loading={emails.isLoading}
					stale={emails.isPlaceholderData}
				>
					<For keyed={false} each={emails.data?.data || []}>
						{(email, i) => (
							<EmailTableRow index={i} email={email()} rowTarget={rowTarget} />
						)}
					</For>
				</Listing.Table>
				<PreviewEmailDrawer
					id={rowTarget.getTargetId}
					state={{
						open: rowTarget.getTriggers().preview,
						setOpen: (state: boolean) => {
							rowTarget.setTrigger("preview", state);
						},
					}}
				/>
				<ViewEmailTransactionsDrawer
					id={rowTarget.getTargetId}
					state={{
						open: rowTarget.getTriggers().transactions,
						setOpen: (state: boolean) => {
							rowTarget.setTrigger("transactions", state);
						},
					}}
				/>
				<DeleteEmailModal
					id={rowTarget.getTargetId}
					state={{
						open: rowTarget.getTriggers().delete,
						setOpen: (state: boolean) => {
							rowTarget.setTrigger("delete", state);
						},
					}}
				/>
				<ResendEmailModal
					id={rowTarget.getTargetId}
					state={{
						open: rowTarget.getTriggers().resend,
						setOpen: (state: boolean) => {
							rowTarget.setTrigger("resend", state);
						},
					}}
				/>
			</QueryBoundary>
			<Listing.Footer
				pagination={emails.data?.pagination}
				loading={emails.isLoading}
			/>
		</>
	);
};
