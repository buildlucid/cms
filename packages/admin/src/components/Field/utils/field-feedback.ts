import type { JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";

type FeedbackProps = Pick<
	JSX.AriaAttributes,
	"aria-describedby" | "aria-invalid"
> & {
	id: string;
	description?: string;
	invalid?: boolean;
	errors?: ErrorResult | FieldError | FieldError[];
};

/** Link the focusable control to its feedback, preserving any extra hints from the caller. */
export const fieldFeedback = (
	props: FeedbackProps,
	{
		errors = props.errors,
		selection,
	}: { errors?: FeedbackProps["errors"]; selection?: string } = {},
) => {
	const hasErrors = Array.isArray(errors) ? errors.length > 0 : !!errors;
	const descriptions = [
		hasErrors && `${props.id}-error`,
		props.description && `${props.id}-description`,
		props["aria-describedby"],
		selection && `${props.id}-selection`,
	].filter(Boolean);

	return {
		"aria-describedby": descriptions.join(" ") || undefined,
		"aria-invalid":
			hasErrors || props.invalid ? ("true" as const) : props["aria-invalid"],
	};
};

/** CodeMirror and Tiptap expect string attributes on the editable node. */
export const editorAttributes = (aria: JSX.AriaAttributes) => {
	const attributes: Record<string, string> = { "aria-multiline": "true" };
	for (const [name, value] of Object.entries(aria)) {
		if (name.startsWith("aria-") && value != null) {
			attributes[name] = String(value);
		}
	}
	return attributes;
};
