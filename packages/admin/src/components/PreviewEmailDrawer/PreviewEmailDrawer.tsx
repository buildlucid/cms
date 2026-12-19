import type { Email } from "@types";
import { TbOutlineSun, TbOutlineMoon } from "solid-icons/tb";
import {
	type Accessor,
	type Component,
	createMemo,
	createSignal,
	Show,
	untrack,
} from "solid-js";
import Button from "@/components/Button/Button";
import Drawer from "@/components/Drawer/Drawer";
import StateNote from "@/components/StateNote/StateNote";
import Tabs from "@/components/Tabs/Tabs";
import api from "@/services/api";
import themeStore from "@/store/themeStore/themeStore";
import T from "@/translations";
import { buildSafeEmailHtml, type EmailColorScheme } from "@/utils/emails";
import EmailAttachments from "./parts/EmailAttachments";
import EmailDetails from "./parts/EmailDetails";

interface PreviewEmailDrawerProps {
	id: Accessor<number | undefined>;
	state: {
		open: boolean;
		setOpen: (state: boolean) => void;
	};
}

const PreviewEmailDrawer: Component<PreviewEmailDrawerProps> = (props) => {
	// ----------------------------------------
	// Queries
	const email = api.email.useGetSingle({
		queryParams: { location: { emailId: props.id } },
		enabled: () => props.state.open && props.id() !== undefined,
	});

	// ----------------------------------------
	// Render
	return (
		<Drawer.Root
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			loading={email.isLoading}
			error={email.isLoadingError ? T()("errors.generic.message") : undefined}
		>
			<Show when={email.data?.data}>
				{(message) => (
					<Preview email={message()} close={() => props.state.setOpen(false)} />
				)}
			</Show>
		</Drawer.Root>
	);
};

const Preview: Component<{ email: Email; close: () => void }> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [colorScheme, setColorScheme] = createSignal<EmailColorScheme>(
		untrack(() => themeStore.resolved()),
	);

	// ----------------------------------------
	// Memos
	const previewHtml = createMemo(() =>
		props.email.html?.trim()
			? buildSafeEmailHtml(props.email.html, colorScheme())
			: "",
	);

	// ----------------------------------------
	// Functions
	/** The preview scrolls by keyboard as one stop. Links and form controls in the email stay inactive. */
	const preparePreview = (frame: HTMLIFrameElement) => {
		const preview = frame.contentDocument;
		if (!preview) return;
		//* A focused child document doesn't match :focus-visible on its iframe.
		const reflectFocus = () =>
			frame.toggleAttribute("data-focused", preview.hasFocus());
		preview.defaultView?.addEventListener("focus", reflectFocus);
		preview.defaultView?.addEventListener("blur", reflectFocus);
		reflectFocus();

		for (const element of preview.querySelectorAll<HTMLElement>(
			"a, area, button, input, select, textarea, summary, [controls], [tabindex], [contenteditable]",
		)) {
			element.tabIndex = -1;
		}
		preview.addEventListener("keydown", (event) => {
			if (event.key === "Escape") props.close();
		});
	};

	// ----------------------------------------
	// Render
	return (
		<>
			<Drawer.Header border={false}>
				<div class="flex flex-wrap items-center justify-between gap-y-2">
					<Drawer.Title>{T()("panels.email.preview.title")}</Drawer.Title>
					<Show when={previewHtml()}>
						<div class="me-10">
							<Tabs.Root
								size="xs"
								iconOnly
								label={T()("email.preview.color.scheme")}
								value={colorScheme()}
								onChange={setColorScheme}
								items={[
									{
										value: "light",
										label: T()("settings.interface.cms.appearance.light"),
										icon: <TbOutlineSun size={12} />,
									},
									{
										value: "dark",
										label: T()("settings.interface.cms.appearance.dark"),
										icon: <TbOutlineMoon size={12} />,
									},
								]}
							/>
						</div>
					</Show>
				</div>
			</Drawer.Header>
			<Drawer.Body stack>
				<Show
					when={previewHtml()}
					fallback={<StateNote>{T()("email.preview.missing")}</StateNote>}
				>
					<iframe
						class="block h-[min(50dvh,24rem)] w-full shrink-0 rounded-md border border-border bg-white focus-ring data-focused:outline-focus"
						style={{ "color-scheme": colorScheme() }}
						srcdoc={previewHtml()}
						title={T()("common.preview")}
						sandbox="allow-same-origin"
						referrerpolicy="no-referrer"
						onLoad={(event) => preparePreview(event.currentTarget)}
					/>
				</Show>
				<Show when={props.email.attachments.length}>
					<EmailAttachments items={props.email.attachments} />
				</Show>
				<EmailDetails email={props.email} />
			</Drawer.Body>
			<Drawer.Footer>
				<Drawer.Actions>
					<Button variant="outline" onClick={props.close}>
						{T()("common.close")}
					</Button>
				</Drawer.Actions>
			</Drawer.Footer>
		</>
	);
};

export default PreviewEmailDrawer;
