import { debounce } from "@solid-primitives/scheduled";
import {
	type Component,
	createEffect,
	createSignal,
	onCleanup,
	Show,
	untrack,
} from "solid-js";
import ColorPicker from "@/components/ColorPicker/ColorPicker";
import Input from "@/components/Input/Input";

/** An input that commits its value after a short delay, or on blur or Enter. */
export const CommitInput: Component<{
	id: string;
	name: string;
	type: "text" | "number" | "date" | "datetime-local" | "color";
	value: string;
	onCommit: (value: string) => void;
	disabled?: boolean;
	placeholder?: string;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [local, setLocal] = createSignal(untrack(() => props.value));
	let focused = false;

	// ----------------------------------------
	// Functions
	const commit = () => {
		if (local() === props.value) return;
		props.onCommit(local());
	};
	const debouncedCommit = debounce(commit, 500);
	onCleanup(() => debouncedCommit.clear());

	const handleChange = (value: string) => {
		setLocal(value);
		debouncedCommit();
	};
	const flushCommit = () => {
		debouncedCommit.clear();
		commit();
	};

	const inputProps = () => ({
		id: props.id,
		name: props.name,
		value: local(),
		disabled: props.disabled,
		placeholder: props.placeholder,
		"aria-label": props.placeholder,
		onChange: handleChange,
		onFocus: () => {
			focused = true;
		},
		onBlur: () => {
			focused = false;
			flushCommit();
		},
		onKeyUp: (event: KeyboardEvent) => {
			if (event.key === "Enter") flushCommit();
		},
	});

	// ----------------------------------------
	// Effects
	//* committed value changed externally (back/forward navigation, reset)
	createEffect(
		() => props.value,
		(committed) => {
			if (!focused) setLocal(committed);
		},
	);

	// ----------------------------------------
	// Render
	return (
		<Show
			when={props.type === "color"}
			fallback={<Input {...inputProps()} type={props.type} />}
		>
			<ColorPicker {...inputProps()} />
		</Show>
	);
};
