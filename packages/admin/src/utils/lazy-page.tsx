import { dynamic, type JSX } from "@solidjs/web";
import {
	type Component,
	createContext,
	createMemo,
	createSignal,
	Show,
	useContext,
} from "solid-js";

/** What a page shows while its code loads. Shells provide it, such as an empty page frame. */
export const LazyPageFallback = createContext<(() => JSX.Element) | null>(null);

/**
 * Loads a page or shell part on demand and shows the nearest `LazyPageFallback` while it loads.
 * `preload` starts loading early.
 */
export const lazyPage = <Props extends object>(
	load: () => Promise<{ default: Component<Props> }>,
) => {
	const [page, setPage] = createSignal<Component<Props>>();
	const [failed, setFailed] = createSignal<{
		attempt: Promise<unknown>;
		error: unknown;
	}>();
	let loading: Promise<unknown> | undefined;

	const preload = () => {
		if (!loading) {
			const attempt: Promise<unknown> = load().then(
				(module) => {
					setPage(() => module.default);
				},
				(error: unknown) => {
					loading = undefined;
					setFailed({ attempt, error });
				},
			);
			loading = attempt;
		}
		return loading;
	};

	const LazyPage: Component<Props> = (props) => {
		// ----------------------------------------
		// State & Hooks
		const fallback = useContext(LazyPageFallback);
		const attempt = preload();

		// ----------------------------------------
		// Memos
		const loaded = createMemo(() => {
			const failure = failed();
			if (failure?.attempt === attempt) throw failure.error;
			return page();
		});

		// ----------------------------------------
		// Render
		return (
			<Show when={loaded()} fallback={fallback?.()}>
				{(component) => {
					const Page = dynamic(() => component());
					return <Page {...props} />;
				}}
			</Show>
		);
	};

	return Object.assign(LazyPage, { preload });
};

export default lazyPage;
