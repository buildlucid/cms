import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { type Component, Show } from "solid-js";
import Alert from "@/components/Alert/Alert";
import { ErrorText } from "./parts/ErrorText";

interface ErrorMessageProps {
	message?: string;
	/** `basic` pairs an icon with the error for forms. `inline` places the message and any action in a callout. */
	theme: "basic" | "inline";
	action?: JSX.Element;
	class?: string;
}

const ErrorMessage: Component<ErrorMessageProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Show when={props.message}>
			{(message) => (
				<Show
					when={props.theme === "inline"}
					fallback={
						<p role="alert" class={classNames("min-w-0", props.class)}>
							<ErrorText message={message()} />
						</p>
					}
				>
					<Alert variant="danger" class={props.class}>
						<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
							<span class="min-w-0 flex-auto">{message()}</span>
							<Show when={props.action}>
								{(action) => <div class="-my-1">{action()}</div>}
							</Show>
						</div>
					</Alert>
				</Show>
			)}
		</Show>
	);
};

export default ErrorMessage;
