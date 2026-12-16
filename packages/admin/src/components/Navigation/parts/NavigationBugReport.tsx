import { TbOutlineBug } from "solid-icons/tb";
import { type Component, createMemo, createSignal, Show } from "solid-js";
import Button from "@/components/Button/Button";
import siteStore from "@/store/siteStore/siteStore";
import T from "@/translations";
import lazyPage from "@/utils/lazy-page";

const BugReportModal = lazyPage(
	() => import("@/components/BugReportModal/BugReportModal"),
);

/** Requires a Lucid connection to report bugs. */
export const NavigationBugReport: Component = () => {
	// ----------------------------------------
	// State & Hooks
	const [open, setOpen] = createSignal(false);

	// ----------------------------------------
	// Memos
	const connected = createMemo(
		() => siteStore.get.connection?.status === "connected",
	);
	const label = createMemo(() =>
		T()(connected() ? "bug.report.open" : "bug.report.unavailable"),
	);
	//* Load the dialog on first use.
	const opened = createMemo<boolean>((was = false) => was || open());

	// ----------------------------------------
	// Render
	return (
		<>
			<Button
				variant="toolbar"
				size="xs"
				shape="square"
				aria-haspopup="dialog"
				disabled={!connected()}
				tooltip={label()}
				onClick={() => setOpen(true)}
			>
				<TbOutlineBug class="size-3.5" />
			</Button>
			<Show when={opened()}>
				<BugReportModal open={open()} onOpenChange={setOpen} />
			</Show>
		</>
	);
};
