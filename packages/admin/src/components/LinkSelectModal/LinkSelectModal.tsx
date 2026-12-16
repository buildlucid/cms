import type { LinkResValue } from "@types";
import { type Component, createSignal, createUniqueId } from "solid-js";
import Button from "@/components/Button/Button";
import Input from "@/components/Input/Input";
import Modal from "@/components/Modal/Modal";
import Switch from "@/components/Switch/Switch";
import T from "@/translations";

interface LinkSelectModalProps {
	state: {
		open: boolean;
		setOpen: (state: boolean) => void;
		selectedLink: LinkResValue;
	};
	callbacks: {
		onSelect: (link: LinkResValue) => void;
	};
}

const LinkSelectModal: Component<LinkSelectModalProps> = (props) => {
	// ------------------------------
	// State
	const id = createUniqueId();
	//* each follows the selected link, and holds edits until it changes
	const [getLabel, setLabel] = createSignal(
		() => props.state.selectedLink?.label || "",
	);
	const [getUrl, setUrl] = createSignal(
		() => props.state.selectedLink?.url || "",
	);
	const [getOpenInNewTab, setOpenInNewTab] = createSignal(
		() => props.state.selectedLink?.target === "_blank",
	);

	// ----------------------------------
	// Functions
	const closeModal = () => {
		props.state.setOpen(false);
	};
	const linkIsEmpty = (link: LinkResValue) =>
		!link?.url?.trim() && !link?.label?.trim();
	const editing = () => !linkIsEmpty(props.state.selectedLink);
	const updateLink = () => {
		const updatedLink: NonNullable<LinkResValue> = {
			url: getUrl(),
			target: getOpenInNewTab() ? "_blank" : "_self",
			label: getLabel(),
		};

		if (linkIsEmpty(updatedLink) && !editing()) {
			closeModal();
			return;
		}

		props.callbacks.onSelect(updatedLink);
		closeModal();
	};

	// ------------------------------
	// Render
	return (
		<Modal.Root
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			size="sm"
		>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					updateLink();
				}}
			>
				<Modal.Header>
					<Modal.Title>
						{editing() ? T()("selectors.link.edit") : T()("selectors.link")}
					</Modal.Title>
				</Modal.Header>
				<Modal.Body>
					<div class="flex flex-col gap-3">
						<Input
							id={`${id}-url`}
							inputmode="url"
							spellcheck={false}
							autocapitalize="none"
							value={getUrl()}
							onChange={(value) => setUrl(value)}
							name="url"
							type="text"
							label={T()("common.url")}
						/>
						<Input
							id={`${id}-label`}
							value={getLabel()}
							onChange={(value) => setLabel(value)}
							name="label"
							type="text"
							label={T()("selectors.link.text")}
						/>
						<Switch
							id={`${id}-new-tab`}
							value={getOpenInNewTab()}
							onChange={(value) => setOpenInNewTab(value)}
							name="open_in_new_tab"
							label={T()("common.open.in.new.tab")}
							trueLabel={T()("common.yes")}
							falseLabel={T()("common.no")}
						/>
					</div>
				</Modal.Body>
				<Modal.Footer>
					<Modal.Actions>
						<Button
							type="button"
							variant="outline"
							size="md"
							onClick={closeModal}
						>
							{T()("common.cancel")}
						</Button>
						<Button type="submit" variant="primary" size="md">
							{editing() ? T()("common.save") : T()("selectors.link")}
						</Button>
					</Modal.Actions>
				</Modal.Footer>
			</form>
		</Modal.Root>
	);
};

export default LinkSelectModal;
