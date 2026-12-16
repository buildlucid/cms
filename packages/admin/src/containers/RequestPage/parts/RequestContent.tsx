import type { JSX } from "@solidjs/web";
import type { RequestDetails } from "@types";
import { type Component, onSettled } from "solid-js";
import T from "@/translations";
import { RequestCommentForm } from "./RequestCommentForm";

/** Keep focused actions above the floating comment form as a draft grows. */
export const RequestContent: Component<{
	request: RequestDetails;
	children: JSX.Element;
}> = (props) => {
	// ----------------------------------------
	// State
	let content!: HTMLDivElement;
	let comment!: HTMLDivElement;

	// ----------------------------------------
	// Effects
	onSettled(() => {
		const observer = new ResizeObserver(() => {
			content.style.setProperty(
				"--comment-height",
				`${comment.offsetHeight}px`,
			);
		});
		observer.observe(comment);
		return () => observer.disconnect();
	});

	// ----------------------------------------
	// Render
	return (
		<div
			ref={content}
			class="flex min-w-0 grow flex-col gap-6 px-4 pt-4 md:gap-8 md:px-6 md:pt-6 [&_:focus-visible]:scroll-mb-(--comment-height) short:[&_:focus-visible]:scroll-mb-0"
		>
			{props.children}
			<div
				ref={comment}
				class="[--comment-height:0px] sticky bottom-(--page-layout-sticky-bottom) z-10 mt-auto pt-6 pb-4 md:pb-6 short:relative short:bottom-auto short:pt-0"
			>
				<div
					aria-hidden="true"
					class="pointer-events-none absolute inset-x-0 top-0 bottom-0 bg-linear-to-t from-background via-background to-transparent short:hidden"
				/>
				<RequestCommentForm
					request={props.request}
					variant="floating"
					placeholder={T()("requests.comment.placeholder")}
					submitLabel={T()("requests.comment.submit")}
				/>
			</div>
		</div>
	);
};
