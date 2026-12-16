import type { Email } from "@types";
import {
	TbOutlineExternalLink,
	TbOutlineFile,
	TbOutlinePhoto,
} from "solid-icons/tb";
import { type Component, For, Show } from "solid-js";
import Alert from "@/components/Alert/Alert";
import T from "@/translations";

const EmailAttachments: Component<{ items: Email["attachments"] }> = (
	props,
) => {
	// ----------------------------------------
	// Render
	return (
		<section class="grid gap-2">
			<h3 class="text-sm font-medium text-title">
				{T()("common.attachments")}
			</h3>
			<Show when={props.items.some((item) => item.disposition === "inline")}>
				<Alert variant="warning">
					{T()("email.preview.inline.attachments.warning")}
				</Alert>
			</Show>
			<ul class="grid gap-2">
				<For each={props.items}>
					{(item) => (
						<li class="min-w-0">
							<a
								href={item.url}
								target="_blank"
								rel="noreferrer noopener"
								title={item.url}
								class="group flex min-w-0 items-start gap-2.5 rounded-md border border-border bg-card p-3 transition-colors hover:bg-card-hover focus-ring"
							>
								<span
									class="flex size-5 shrink-0 items-center justify-center text-icon"
									aria-hidden="true"
								>
									<Show
										when={item.disposition === "inline"}
										fallback={<TbOutlineFile size={15} />}
									>
										<TbOutlinePhoto size={15} />
									</Show>
								</span>
								<span class="grid min-w-0 flex-1 gap-1 wrap-anywhere">
									<span class="text-sm font-medium text-title">
										{item.filename}
									</span>
									<span class="text-xs text-muted">
										{T()(`email.preview.${item.disposition}`)}
									</span>
									<span class="truncate text-xs text-body">{item.url}</span>
									<Show when={item.disposition === "inline" && item.contentId}>
										<span class="text-xs text-muted">
											{T()("common.content.id")}: {item.contentId}
										</span>
									</Show>
								</span>
								<TbOutlineExternalLink
									size={14}
									class="mt-0.5 shrink-0 text-icon group-hover:text-icon-hover"
									aria-hidden="true"
								/>
							</a>
						</li>
					)}
				</For>
			</ul>
		</section>
	);
};
export default EmailAttachments;
