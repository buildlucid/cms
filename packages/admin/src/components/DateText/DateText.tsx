import classNames from "classnames";
import {
	type Component,
	createMemo,
	createSignal,
	onSettled,
	Show,
} from "solid-js";
import MissingValue from "@/components/MissingValue/MissingValue";
import dateHelpers from "@/utils/date-helpers";

export interface DateTextProps {
	/** An ISO date string. Empty values show a dash. */
	date?: string | null;
	/** Display local time alongside the date, or use `below` in a narrow column. */
	includeTime?: boolean | "below";
	/** Treats the value as a calendar date, without converting timezones. */
	dateOnly?: boolean;
	/** Shows how long ago it was, such as "6 minutes ago", and keeps it current. */
	relative?: boolean;
	class?: string;
}

/**
 * A date formatted for the user's locale, with the full date and time on
 * hover. Text size and wrapping follow the surrounding content.
 *
 * @example
 * ```tsx
 * import { DateText } from "@lucidcms/admin/components";
 *
 * return <DateText date={redirect.updatedAt} includeTime />;
 * ```
 */
const DateText: Component<DateTextProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [now, setNow] = createSignal(Date.now());

	// ----------------------------------------
	// Memos
	const date = createMemo(() => {
		if (!props.date) return null;
		if (props.relative) {
			return dateHelpers.formatRelativeDate(props.date, now());
		}
		return dateHelpers.formatDate(props.date, {
			includeTime: props.includeTime === true && !props.dateOnly,
			localDateOnly: props.dateOnly,
		});
	});
	const time = createMemo(() =>
		props.includeTime === "below" && !props.relative && !props.dateOnly
			? dateHelpers.formatTime(props.date)
			: undefined,
	);
	const fullDate = createMemo(() => {
		if (!props.date) return undefined;
		return dateHelpers.formatFullDate(props.date, {
			includeTime: !props.dateOnly,
			localDateOnly: props.dateOnly,
		});
	});

	// ----------------------------------------
	// Effects
	onSettled(() => {
		if (!props.relative) return;
		const interval = setInterval(() => setNow(Date.now()), 60_000);
		return () => clearInterval(interval);
	});

	// ----------------------------------------
	// Render
	return (
		<Show
			when={props.date}
			fallback={
				<span data-date-text class={props.class}>
					<MissingValue />
				</span>
			}
		>
			<time
				datetime={props.date ?? undefined}
				data-date-text
				class={classNames("tabular-nums", props.class)}
				title={fullDate()}
			>
				{date()}
				<Show when={time()}>
					{(time) => <span class="block text-xs text-muted"> {time()}</span>}
				</Show>
			</time>
		</Show>
	);
};

export default DateText;
