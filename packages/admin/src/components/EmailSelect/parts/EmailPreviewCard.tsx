import type { EmailRef } from "@types";
import { TbOutlineEye } from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	Match,
	onSettled,
	Show,
	Switch,
} from "solid-js";
import Button from "@/components/Button/Button";
import { getButtonClasses } from "@/components/Button/classes";
import PreviewEmailDrawer from "@/components/PreviewEmailDrawer/PreviewEmailDrawer";
import Skeleton from "@/components/Skeleton/Skeleton";
import StateNote from "@/components/StateNote/StateNote";
import { Permissions } from "@/constants/permissions";
import api from "@/services/api";
import themeStore from "@/store/themeStore/themeStore";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import dateHelpers from "@/utils/date-helpers";
import { buildSafeEmailHtml } from "@/utils/emails";

/** Emails are designed around this width, so narrower cards scale the render down rather than reflowing it. */
const EMAIL_LAYOUT_WIDTH = 600;
const PREVIEW_HEIGHT = 224;

export const EmailPreviewCard: Component<{
	email: EmailRef;
	describedBy: string;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [previewOpen, setPreviewOpen] = createSignal(false);

	// ----------------------------------------
	// Memos
	const canReadEmails = createMemo(
		() => userStore.get.hasPermission([Permissions.EmailsRead]).all,
	);
	const emailId = () => props.email.id;

	// ----------------------------------------
	// Queries
	const email = api.email.useGetSingle({
		queryParams: {
			location: {
				emailId,
			},
		},
		enabled: canReadEmails,
	});

	// ----------------------------------------
	// Functions
	const openPreview = () => setPreviewOpen(true);

	// ----------------------------------------
	// Render
	return (
		<div class="mx-2 mb-2 overflow-hidden rounded-md border border-border bg-card">
			<div class="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
				<p class="min-w-0 text-xs wrap-anywhere">
					<span class="text-muted">{T()("common.from")} </span>
					<Show when={props.email.from.name}>
						<span class="font-medium text-subtitle">
							{props.email.from.name}{" "}
						</span>
					</Show>
					{props.email.from.address}
				</p>
				<span class="text-xs text-muted wrap-anywhere">
					{[props.email.template, dateHelpers.formatDate(props.email.createdAt)]
						.filter(Boolean)
						.join(" · ")}
				</span>
			</div>
			<Switch>
				<Match when={!canReadEmails()}>
					<StateNote class="m-2 mt-0">
						{T()("emails.preview.unavailable")}
					</StateNote>
				</Match>
				<Match when={email.isLoading}>
					<Skeleton>
						<span
							class="skeleton block"
							style={{ height: `${PREVIEW_HEIGHT}px` }}
						/>
					</Skeleton>
				</Match>
				<Match when={email.isLoadingError}>
					<StateNote
						class="m-2 mt-0"
						variant="danger"
						action={
							<Button
								variant="ghost"
								size="xs"
								onClick={() => void email.refetch()}
							>
								{T()("common.try.again")}
							</Button>
						}
					>
						{T()("states.load.failed")}
					</StateNote>
				</Match>
				<Match when={email.data?.data.html?.trim()}>
					{(html) => (
						<EmailThumbnail
							html={html()}
							describedBy={props.describedBy}
							onOpen={openPreview}
						/>
					)}
				</Match>
				<Match when={email.data}>
					<StateNote
						class="m-2 mt-0"
						action={
							<Button
								variant="ghost"
								size="xs"
								shape="square"
								tooltip={T()("panels.email.preview.title")}
								aria-describedby={props.describedBy}
								aria-haspopup="dialog"
								onClick={openPreview}
							>
								<TbOutlineEye size={14} aria-hidden="true" />
							</Button>
						}
					>
						{T()("email.preview.missing")}
					</StateNote>
				</Match>
			</Switch>
			<Show when={canReadEmails()}>
				<PreviewEmailDrawer
					id={emailId}
					state={{
						open: previewOpen(),
						setOpen: setPreviewOpen,
					}}
				/>
			</Show>
		</div>
	);
};

const EmailThumbnail: Component<{
	html: string;
	describedBy: string;
	onOpen: () => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [frameWidth, setFrameWidth] = createSignal(EMAIL_LAYOUT_WIDTH);
	let container: HTMLDivElement | undefined;

	// ----------------------------------------
	// Memos
	const scale = createMemo(() =>
		Math.min(1, frameWidth() / EMAIL_LAYOUT_WIDTH),
	);
	const html = createMemo(() =>
		buildSafeEmailHtml(props.html, themeStore.resolved()),
	);

	// ----------------------------------------
	// Effects
	onSettled(() => {
		if (!container) return;
		const element = container;
		const observer = new ResizeObserver(() =>
			setFrameWidth(element.clientWidth),
		);
		observer.observe(element);
		setFrameWidth(element.clientWidth);
		return () => observer.disconnect();
	});

	// ----------------------------------------
	// Render
	return (
		<div
			ref={container}
			class="relative overflow-hidden border-t border-border bg-white"
			style={{ height: `${PREVIEW_HEIGHT}px` }}
		>
			<iframe
				class="pointer-events-none absolute top-0 left-0 block border-0"
				style={{
					"color-scheme": themeStore.resolved(),
					width: `${Math.max(EMAIL_LAYOUT_WIDTH, frameWidth())}px`,
					height: `${PREVIEW_HEIGHT / scale()}px`,
					transform: `scale(${scale()})`,
					"transform-origin": "top left",
				}}
				srcdoc={html()}
				title={T()("common.preview")}
				aria-hidden="true"
				sandbox="allow-same-origin"
				referrerpolicy="no-referrer"
				tabindex={-1}
			/>
			<button
				type="button"
				class="absolute inset-0 flex items-end justify-center bg-linear-to-t from-card to-transparent to-40% pb-3 focus-ring-inset"
				onClick={props.onOpen}
				aria-haspopup="dialog"
				aria-describedby={props.describedBy}
			>
				<span class="reveal-actions">
					<span class={getButtonClasses({ variant: "outline", size: "sm" })}>
						<TbOutlineEye size={14} class="text-icon" aria-hidden="true" />
						{T()("panels.email.preview.title")}
					</span>
				</span>
			</button>
		</div>
	);
};
