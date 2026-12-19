import { type Component, lazy, Loading, Show } from "solid-js";
import Skeleton from "@/components/Skeleton/Skeleton";
import type { CodeEditorProps } from "./CodeEditor";

const CodeEditor = lazy(() => import("./CodeEditor"));

/** Reserve the label, toolbar and editor height while the builder loads CodeMirror. */
const LazyCodeEditor: Component<CodeEditorProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Loading
			fallback={
				<Skeleton>
					<Show when={props.label}>
						<span
							aria-hidden="true"
							class="mb-1.5 block text-sm font-medium text-subtitle"
						>
							{props.label}
						</span>
					</Show>
					<div class="overflow-hidden rounded-md border field-border bg-input">
						<Show when={(props.languages?.length ?? 0) > 1}>
							<div class="h-9 border-b border-border bg-(--lucid-code-toolbar)" />
						</Show>
						<div class="h-36 py-2 ps-12">
							<span class="skeleton block h-3 w-16" />
						</div>
					</div>
				</Skeleton>
			}
		>
			<CodeEditor {...props} />
		</Loading>
	);
};

export default LazyCodeEditor;
