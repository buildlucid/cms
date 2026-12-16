import type { Email } from "@types";
import {
	type Component,
	createMemo,
	createSignal,
	For,
	lazy,
	Loading,
	Show,
} from "solid-js";
import DetailsList from "@/components/DetailsList/DetailsList";
import Drawer from "@/components/Drawer/Drawer";
import Pill from "@/components/Pill/Pill";
import Skeleton from "@/components/Skeleton/Skeleton";
import StateNote from "@/components/StateNote/StateNote";
import T from "@/translations";
import dateHelpers from "@/utils/date-helpers";
import { emailStatusPills, formatEmailRecipients } from "@/utils/emails";

const JsonPreview = lazy(() => import("@/components/JsonPreview/JsonPreview"));

const EmailDetails: Component<{ email: Email }> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [activeTab, setActiveTab] = createSignal<
		"details" | "recipients" | "data"
	>("details");

	// ----------------------------------------
	// Memos
	const recipients = createMemo(() =>
		(["to", "cc", "bcc"] as const).flatMap((line) =>
			props.email.mailDetails[line].map((recipient) => ({
				...recipient,
				line: T()(`common.${line}`),
			})),
		),
	);

	// ----------------------------------------
	// Render
	return (
		<>
			<Drawer.Tabs
				label={T()("email.preview.information")}
				items={[
					{ value: "details", label: T()("common.details") },
					{ value: "recipients", label: T()("common.recipients") },
					{ value: "data", label: T()("common.data") },
				]}
				value={activeTab()}
				onChange={setActiveTab}
			/>
			<Show when={activeTab() === "details"}>
				<DetailsList
					layout="columns"
					items={[
						{
							label: T()("common.subject"),
							value: props.email.mailDetails.subject,
						},
						{
							label: T()("email.templates.singular"),
							value: props.email.mailDetails.template,
						},
						{
							label: T()("common.priority"),
							value: T()(`email.priority.${props.email.mailDetails.priority}`),
						},
						{
							label: T()("common.to"),
							value: formatEmailRecipients(props.email.mailDetails.to),
						},
						{
							label: T()("common.from"),
							value: props.email.mailDetails.from.address,
						},
						{
							label: T()("common.status"),
							value: (
								<Pill dot variant={emailStatusPills[props.email.currentStatus]}>
									{T()(`common.status.${props.email.currentStatus}`)}
								</Pill>
							),
						},
						{
							label: T()("common.type"),
							value: T()(`common.${props.email.type}`),
						},
						{
							label: T()("common.attempt.count"),
							value: props.email.attemptCount,
						},
						{
							label: T()("common.last.attempt.at"),
							value: dateHelpers.formatDate(props.email.lastAttemptedAt),
						},
					]}
				/>
			</Show>
			<Show when={activeTab() === "recipients"}>
				<ul class="grid gap-2">
					<For
						each={recipients()}
						fallback={
							<li>
								<StateNote>{T()("email.preview.recipients.missing")}</StateNote>
							</li>
						}
					>
						{(recipient) => (
							<li class="grid min-w-0 gap-1 rounded-md border border-border bg-card p-3 wrap-anywhere">
								<div class="flex flex-wrap items-center justify-between gap-2">
									<span class="text-xs text-muted">{recipient.line}</span>
									<Pill
										size="xs"
										dot
										variant={emailStatusPills[recipient.deliveryStatus]}
									>
										{T()(`common.status.${recipient.deliveryStatus}`)}
									</Pill>
								</div>
								<p class="text-sm font-medium text-title">
									{recipient.name || recipient.address}
								</p>
								<Show when={recipient.name}>
									<p class="text-xs text-muted">{recipient.address}</p>
								</Show>
								<Show when={recipient.message}>
									<p class="text-xs text-body">{recipient.message}</p>
								</Show>
							</li>
						)}
					</For>
				</ul>
			</Show>
			<Show when={activeTab() === "data"}>
				<Show
					when={props.email.data}
					fallback={<StateNote>{T()("email.preview.data.missing")}</StateNote>}
				>
					{(data) => (
						<Loading
							fallback={
								<Skeleton>
									<span class="skeleton block h-40 w-full" />
								</Skeleton>
							}
						>
							<JsonPreview json={data()} />
						</Loading>
					)}
				</Show>
			</Show>
		</>
	);
};

export default EmailDetails;
