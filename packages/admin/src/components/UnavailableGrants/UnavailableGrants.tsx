import { type Component, For, Show } from "solid-js";
import Button from "@/components/Button/Button";
import T from "@/translations";

/** Shows saved grants that can no longer be selected. */
const UnavailableGrants: Component<{
	keys: string[];
	title?: string;
	description?: string;
	onRemove: (key: string) => void;
	disabled?: boolean;
}> = (props) => {
	// -----------------------------------
	// Render
	return (
		<Show when={props.keys.length > 0}>
			<div class="rounded-md border border-border bg-card p-3">
				<h3 class="text-sm font-medium text-body">
					{props.title ?? T()("access.unavailable.title")}
				</h3>
				<p class="mt-1 text-ui text-muted">
					{props.description ?? T()("access.unavailable.description")}
				</p>
				<ul class="mt-2 space-y-2">
					<For each={props.keys}>
						{(key) => (
							<li class="flex items-center justify-between gap-3 text-sm text-body">
								<span class="min-w-0 wrap-anywhere">{key}</span>
								<Button
									size="xs"
									variant="danger-ghost"
									class="shrink-0"
									aria-label={T()("access.unavailable.remove", { key })}
									disabled={props.disabled}
									onClick={() => props.onRemove(key)}
								>
									{T()("common.remove")}
								</Button>
							</li>
						)}
					</For>
				</ul>
			</div>
		</Show>
	);
};

export default UnavailableGrants;
