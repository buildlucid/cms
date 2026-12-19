import { isFieldTypeRichTextVariable } from "@field-capabilities";
import type { DocumentRef, RichTextUserVariableField, UserRef } from "@types";
import { TbOutlineArrowLeft } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	onSettled,
	Show,
} from "solid-js";
import Button from "@/components/Button/Button";
import { DocumentSelectContent } from "@/components/DocumentSelectDrawer/DocumentSelectDrawer";
import Drawer from "@/components/Drawer/Drawer";
import RadioCards, {
	type RadioCardOption,
} from "@/components/RadioCards/RadioCards";
import {
	getRichTextUserFieldText,
	isRichTextUserVariableField,
} from "@/components/RichText/helpers";
import type {
	RichTextVariableReference,
	RichTextVariableSelection,
} from "@/components/RichText/types";
import Select from "@/components/Select/Select";
import SelectionFooter from "@/components/SelectionFooter/SelectionFooter";
import { UserSelectContent } from "@/components/UserSelectDrawer/UserSelectDrawer";
import { resolveCollectionContentLocales } from "@/hooks/useDocumentLocalization/useDocumentLocalization";
import { usePageBuilderState } from "@/hooks/usePageBuilderState/usePageBuilderState";
import api from "@/services/api";
import contentLocaleStore from "@/store/contentLocaleStore/contentLocaleStore";
import T from "@/translations";
import type { CollectionLeafFieldConfig } from "@/types/collection-config";
import { formatDocumentFieldValue } from "@/utils/document-table-helpers";
import helpers from "@/utils/helpers";

type VariableSource = RichTextVariableReference["source"];
type UserReference = NonNullable<UserRef>;
const RichTextVariableSelectDrawer: Component<{
	state: {
		open: boolean;
		setOpen: (open: boolean) => void;
		zIndex?: number;
		collectionKeys: string[];
		userFields: RichTextUserVariableField[];
		selected?: RichTextVariableReference;
		selectedDocumentRef?: DocumentRef;
		selectedUserRef?: UserReference;
	};
	callbacks: {
		onSelect: (selection: RichTextVariableSelection) => void;
	};
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [source, setSource] = createSignal<VariableSource>("document");
	const [step, setStep] = createSignal<"target" | "field">("target");
	const [documentRef, setDocumentRef] = createSignal<DocumentRef>();
	const [userRef, setUserRef] = createSignal<UserReference>();
	const [selectedFieldKey, setSelectedFieldKey] = createSignal<string>();
	const pageBuilderState = usePageBuilderState();

	// ----------------------------------------
	// Queries
	const collectionKey = createMemo(() => documentRef()?.collectionKey);
	const collectionQuery = api.collections.useGetSingle({
		queryParams: {
			location: { collectionKey },
		},
		enabled: () =>
			pageBuilderState.documentState === undefined &&
			props.state.open &&
			source() === "document" &&
			!!collectionKey(),
	});

	// ----------------------------------------
	// Memos
	const collection = createMemo(() => {
		const key = collectionKey();
		return (
			(key
				? pageBuilderState.documentState?.collectionsByKey().get(key)
				: undefined) ?? collectionQuery.data?.data
		);
	});
	const collectionIsLoading = createMemo(() =>
		pageBuilderState.documentState
			? pageBuilderState.documentState.collectionsQuery.isLoading
			: collectionQuery.isLoading,
	);
	const collectionIsError = createMemo(() =>
		pageBuilderState.documentState
			? pageBuilderState.documentState.collectionsQuery.isError
			: collectionQuery.isError,
	);
	const documentEnabled = createMemo(
		() => props.state.collectionKeys.length > 0,
	);
	const userEnabled = createMemo(() => props.state.userFields.length > 0);
	const sourceOptions = createMemo(() => {
		const options: Array<{ value: VariableSource; label: string }> = [];
		if (documentEnabled()) {
			options.push({
				value: "document",
				label: T()("common.document"),
			});
		}
		if (userEnabled()) {
			options.push({
				value: "user",
				label: T()("common.user"),
			});
		}
		return options;
	});
	const stepDescription = createMemo(() => {
		if (step() === "field") {
			return T()("editor.rich.text.variable.select.field");
		}
		if (sourceOptions().length > 1) {
			return T()("editor.rich.text.variable.select.description");
		}
		return source() === "user"
			? T()("editor.rich.text.variable.select.user")
			: T()("editor.rich.text.variable.select.document");
	});
	const documentFields = createMemo(() =>
		(collection()?.fields ?? []).filter(
			(field): field is CollectionLeafFieldConfig =>
				isFieldTypeRichTextVariable(field.type),
		),
	);
	const documentLocales = createMemo(() =>
		resolveCollectionContentLocales(
			contentLocaleStore.get.locales,
			collection()?.localized,
		),
	);
	const currentDocumentSelection = createMemo(() => {
		const document = documentRef();
		if (!document) return undefined;
		return {
			values: [{ collectionKey: document.collectionKey, id: document.id }],
			refs: [document],
		};
	});
	const currentUserSelection = createMemo(() => {
		const user = userRef();
		if (!user) return undefined;
		return { values: [user.id], refs: [user] };
	});
	const documentFieldOptions = (
		contentLocale: string,
	): RadioCardOption<string>[] =>
		documentFields().map((field) => ({
			value: field.key,
			label: helpers.getLocaleValue({
				value: field.details.label,
				fallback: field.key,
			}),
			description:
				formatDocumentFieldValue({
					fieldConfig: field,
					fieldData: documentRef()?.fields?.[field.key],
					contentLocale,
					collectionLocalized: Boolean(collection()?.localized),
				}) || T()("common.empty"),
		}));
	const userFieldOptions = createMemo<RadioCardOption<string>[]>(() => {
		const user = userRef();
		if (!user) return [];
		return props.state.userFields.map((fieldKey) => ({
			value: fieldKey,
			label: getUserFieldLabel(fieldKey),
			description:
				getRichTextUserFieldText(user, fieldKey) || T()("common.empty"),
		}));
	});
	const variableFieldOptions = (contentLocale: string) =>
		source() === "document"
			? documentFieldOptions(contentLocale)
			: userFieldOptions();
	// ----------------------------------------
	// Effects
	createEffect(
		() =>
			props.state.open
				? {
						selected: props.state.selected,
						documentRef: props.state.selectedDocumentRef,
						userRef: props.state.selectedUserRef,
						documentEnabled: documentEnabled(),
						userEnabled: userEnabled(),
					}
				: undefined,
		(opened) => {
			if (!opened) return;

			const { selected, documentRef, userRef } = opened;
			if (
				selected?.source === "document" &&
				opened.documentEnabled &&
				documentRef?.id === selected.documentId &&
				documentRef.collectionKey === selected.collectionKey
			) {
				setSource("document");
				setDocumentRef(documentRef);
				setUserRef(undefined);
				setSelectedFieldKey(selected.fieldKey);
				setStep("field");
				return;
			}

			if (
				selected?.source === "user" &&
				opened.userEnabled &&
				userRef?.id === selected.userId
			) {
				setSource("user");
				setUserRef(userRef);
				setDocumentRef(undefined);
				setSelectedFieldKey(selected.fieldKey);
				setStep("field");
				return;
			}

			setSource(opened.documentEnabled ? "document" : "user");
			setDocumentRef(undefined);
			setUserRef(undefined);
			setSelectedFieldKey(undefined);
			setStep("target");
		},
	);

	// ----------------------------------------
	// Functions
	const changeSource = (nextSource: VariableSource) => {
		if (nextSource === source()) return;
		setSource(nextSource);
		setSelectedFieldKey(undefined);
		setStep("target");
	};
	const confirmSelection = () => {
		const fieldKey = selectedFieldKey();
		if (!fieldKey) return;

		if (source() === "document") {
			const document = documentRef();
			if (!document) return;
			props.callbacks.onSelect({
				source: "document",
				collectionKey: document.collectionKey,
				documentId: document.id,
				fieldKey,
				document,
			});
			return;
		}

		const user = userRef();
		if (!user || !isRichTextUserVariableField(fieldKey)) return;
		props.callbacks.onSelect({
			source: "user",
			userId: user.id,
			fieldKey,
			user,
		});
	};

	// ----------------------------------------
	// Render
	return (
		<Drawer.Root
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			loading={
				source() === "document" && step() === "field" && collectionIsLoading()
			}
			error={
				source() === "document" && step() === "field" && collectionIsError()
					? T()("errors.generic.message")
					: undefined
			}
			locales={documentLocales()}
			zIndex={props.state.zIndex}
		>
			{(contentLocale) => (
				<>
					<Drawer.Header>
						<div class="flex items-start gap-2">
							<Show when={step() === "field"}>
								<Button
									type="button"
									variant="ghost"
									size="xs"
									shape="square"
									class="-ms-1.5 -mt-0.5 pointer-coarse:-mt-1"
									aria-label={T()("common.back")}
									tooltip={T()("common.back")}
									onClick={() => setStep("target")}
								>
									<TbOutlineArrowLeft size={16} class="rtl:-scale-x-100" />
								</Button>
							</Show>
							<div class="min-w-0 flex-1">
								<Drawer.Title>
									{props.state.selected
										? T()("editor.rich.text.variable.select.edit")
										: T()("editor.rich.text.variable.select.title")}
								</Drawer.Title>
								<Drawer.Description>{stepDescription()}</Drawer.Description>
							</div>
						</div>
					</Drawer.Header>
					<Drawer.Body>
						<div class="flex h-full min-h-0 flex-col">
							<div class="min-h-0 grow">
								<Show
									when={step() === "field"}
									fallback={
										<Show
											when={source() === "document"}
											fallback={
												<UserSelectContent
													topbarSlot={
														sourceOptions().length > 1 ? (
															<VariableSourceSelect
																source={source()}
																options={sourceOptions()}
																onChange={changeSource}
															/>
														) : undefined
													}
													multiple={false}
													nextStep
													selected={currentUserSelection()?.values}
													selectedRefs={currentUserSelection()?.refs}
													onClose={() => props.state.setOpen(false)}
													onSelect={(selection) => {
														const selected = selection.refs[0];
														if (!selected) return;
														setUserRef(selected);
														setSelectedFieldKey(undefined);
														setStep("field");
													}}
												/>
											}
										>
											<DocumentSelectContent
												topbarSlot={
													sourceOptions().length > 1 ? (
														<VariableSourceSelect
															source={source()}
															options={sourceOptions()}
															onChange={changeSource}
														/>
													) : undefined
												}
												collectionKeys={props.state.collectionKeys}
												multiple={false}
												nextStep
												selected={currentDocumentSelection()?.values}
												selectedRefs={currentDocumentSelection()?.refs}
												onClose={() => props.state.setOpen(false)}
												onSelect={(selection) => {
													const selected = selection.refs[0];
													if (!selected) return;
													setDocumentRef(selected);
													setSelectedFieldKey(undefined);
													setStep("field");
												}}
											/>
										</Show>
									}
								>
									<div class="flex h-full flex-col">
										<VariableFields
											options={variableFieldOptions(contentLocale() ?? "")}
											value={selectedFieldKey()}
											onChange={setSelectedFieldKey}
										/>
										<SelectionFooter
											count={selectedFieldKey() ? 1 : 0}
											confirmLabel={
												props.state.selected
													? T()("common.update")
													: T()("editor.rich.text.variable.insert")
											}
											onClose={() => props.state.setOpen(false)}
											onConfirm={confirmSelection}
										/>
									</div>
								</Show>
							</div>
						</div>
					</Drawer.Body>
				</>
			)}
		</Drawer.Root>
	);
};

/** The button for the first step disappears, so move focus to the selected field or the first choice. */
const VariableFields: Component<{
	options: RadioCardOption<string>[];
	value?: string;
	onChange: (fieldKey: string) => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	let fields!: HTMLDivElement;
	onSettled(() => {
		const current = fields.querySelector<HTMLInputElement>("input:checked");
		(current ?? fields.querySelector<HTMLInputElement>("input"))?.focus();
	});

	// ----------------------------------------
	// Render
	return (
		<div ref={fields} class="grow">
			<Show
				when={props.options.length > 0}
				fallback={
					<p role="status" class="text-sm text-subtitle">
						{T()("editor.rich.text.variable.select.empty")}
					</p>
				}
			>
				<RadioCards
					id="rich-text-variable-field"
					label={T()("common.fields")}
					columns={2}
					value={props.value ?? ""}
					options={props.options}
					onChange={props.onChange}
				/>
			</Show>
		</div>
	);
};

const VariableSourceSelect: Component<{
	source: VariableSource;
	options: Array<{ value: VariableSource; label: string }>;
	onChange: (source: VariableSource) => void;
}> = (props) => (
	<div class="w-full @lg/toolbar:w-44">
		<Select
			id="rich-text-variable-source"
			name="rich-text-variable-source"
			value={props.source}
			onChange={(value) => {
				if (value === "document" || value === "user") props.onChange(value);
			}}
			options={props.options}
			aria-label={T()("common.type")}
			size="sm"
		/>
	</div>
);

const getUserFieldLabel = (fieldKey: RichTextUserVariableField): string => {
	switch (fieldKey) {
		case "firstName":
			return T()("common.first.name");
		case "lastName":
			return T()("common.last.name");
		case "username":
			return T()("common.username");
	}
};

export default RichTextVariableSelectDrawer;
