import type { ErrorResult, FieldError } from "@types";
import { type Component, createMemo, For, Show } from "solid-js";
import { ErrorText } from "@/components/ErrorMessage/parts/ErrorText";
import T from "@/translations";
import {
	isErrorCopy,
	normalizeFieldErrors,
	resolveFieldErrorMessage,
} from "@/utils/error-helpers";
import { focusField } from "@/utils/focus-field";

interface ErrorMessageProps {
	id: string;
	errors?: ErrorResult | FieldError | FieldError[];
}

export const FormErrorMessage: Component<ErrorMessageProps> = (props) => {
	// ----------------------------------------
	// Memos
	const messages = createMemo(() => {
		const errors = normalizeFieldErrors(props.errors);
		if (errors.length > 0) {
			return errors.map((error) => {
				const message = resolveFieldErrorMessage(error.message);
				return typeof error.itemIndex === "number"
					? `${T()("common.item")} ${error.itemIndex + 1}: ${message}`
					: message;
			});
		}
		if (!props.errors || Array.isArray(props.errors)) return [];
		const message = props.errors.message;
		if (typeof message === "string") return [message];
		if (isErrorCopy(message)) return [resolveFieldErrorMessage(message)];
		return [];
	});

	// ----------------------------------------
	// Functions
	const jumpToField = (event: MouseEvent) => {
		event.preventDefault();
		focusField(props.id);
	};

	// ----------------------------------------
	// Render
	return (
		<Show when={messages().length}>
			<div
				id={`${props.id}-error`}
				role="alert"
				class="mt-1 flex flex-col gap-1"
			>
				<For each={messages()}>
					{(message) => (
						<a
							class="focus-ring block w-fit min-w-0 max-w-full rounded-sm py-0.5 text-danger-low-foreground underline-offset-2 hover:underline"
							href={`#${props.id}`}
							onClick={jumpToField}
						>
							<ErrorText message={message} />
						</a>
					)}
				</For>
			</div>
		</Show>
	);
};
