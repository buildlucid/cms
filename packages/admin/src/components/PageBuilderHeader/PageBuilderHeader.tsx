import type { JSX } from "@solidjs/web";
import { createHotkey, formatForDisplay } from "@tanstack/solid-hotkeys";
import type {
	Collection,
	DocumentVersionUpdateResponse,
	InternalCollectionDocument,
	PreviewMode,
} from "@types";
import classNames from "classnames";
import {
	TbOutlineArrowBackUp,
	TbOutlineArrowForwardUp,
	TbOutlineEye,
	TbOutlineForms,
	TbOutlineLanguage,
	TbOutlineLayoutColumns,
	TbOutlineLock,
} from "solid-icons/tb";
import {
	type Accessor,
	type Component,
	createMemo,
	createSignal,
	onSettled,
	Show,
	untrack,
} from "solid-js";
import Button from "@/components/Button/Button";
import ContentLocaleSelect from "@/components/ContentLocaleSelect/ContentLocaleSelect";
import RevokePreviewLinksModal from "@/components/RevokePreviewLinksModal/RevokePreviewLinksModal";
import Tabs, { type TabsIconItem } from "@/components/Tabs/Tabs";
import Tooltip from "@/components/Tooltip/Tooltip";
import { useBrickStore } from "@/hooks/useBrickStore/useBrickStore";
import type { UseBuilderEdits } from "@/hooks/useBuilderEdits/useBuilderEdits";
import type { UseDocumentAutoSave } from "@/hooks/useDocumentAutoSave/useDocumentAutoSave";
import { useDocumentLocalization } from "@/hooks/useDocumentLocalization/useDocumentLocalization";
import type { UseDocumentMutations } from "@/hooks/useDocumentMutations/useDocumentMutations";
import type { UseDocumentUiState } from "@/hooks/useDocumentUiState/useDocumentUiState";
import api from "@/services/api";
import siteStore from "@/store/siteStore/siteStore";
import userPreferencesStore from "@/store/userPreferencesStore/userPreferencesStore";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import {
	createAiFeatureAccessState,
	spawnAiFeatureAccessToast,
} from "@/utils/ai-feature-access";
import { getDocumentEnvironmentStatus } from "@/utils/document-environment-status";
import { formatRelationFilterValue } from "@/utils/document-filter-fields";
import helpers from "@/utils/helpers";
import { getLiveDocumentUrl } from "@/utils/live-document-url";
import { getLocaleLabel } from "@/utils/locale-label";
import { getDocumentProposals } from "@/utils/requests";
import { getDocumentRoute, getRequestRoute } from "@/utils/route-helpers";
import { shortcuts } from "@/utils/shortcuts";
import spawnToast from "@/utils/spawn-toast";
import {
	countLocaleTranslations,
	describeTranslationNeeds,
} from "@/utils/translation-status";
import { DocumentActions } from "./parts/DocumentActions";
import { DraftStatus } from "./parts/DraftStatus";
import {
	PublishTrigger,
	type PublishTriggerAction,
	type PublishTriggerOption,
} from "./parts/PublishTrigger";
import { ViewSelector, type ViewSelectorOption } from "./parts/ViewSelector";

/** What sits beside the page builder's fields. */
export type BuilderView = "fields" | "preview" | "compare";

export const PageBuilderHeader: Component<{
	mode: "create" | "edit" | undefined;
	version?: Accessor<"latest" | string>;
	versionId?: Accessor<number | undefined>;
	/** What sits beside the fields, picked with the header's view switch. Left out where neither the preview nor a comparison is available. */
	view?: {
		value: Accessor<BuilderView>;
		/** The views offered besides the fields alone. */
		options: Accessor<Exclude<BuilderView, "fields">[]>;
		/** Offered views with nothing to show yet, eg. a comparison before there's another version, kept in place so the switch doesn't move. */
		disabled?: Accessor<Exclude<BuilderView, "fields">[]>;
		onChange: (view: BuilderView) => void;
	};
	/** While previewing, the header splits at the same point as the columns below it. */
	previewBar?: {
		fieldsWidth: Accessor<number>;
		/** Receives the element the preview renders its own controls into. */
		setToolbar: (element: HTMLDivElement) => void;
	};
	documentLabel?: string;
	/** Runs once the document's preview links are revoked, which ends the builder's own preview too. */
	onPreviewLinksRevoked?: () => void;
	currentViewLabel?: Accessor<string | undefined>;
	requestHref?: string;
	/** Undo and redo controls, omitted when the document cannot be edited. */
	edits?: UseBuilderEdits;
	state: {
		collection: Accessor<Collection | undefined>;
		collectionKey: Accessor<string>;
		collectionName: Accessor<string>;
		collectionSingularName: Accessor<string>;
		documentId: Accessor<number | undefined>;
		document: Accessor<InternalCollectionDocument | undefined>;
		autoSaveMetadata?: Accessor<DocumentVersionUpdateResponse | null>;
		ui: UseDocumentUiState;
		autoSave?: UseDocumentAutoSave;
		autoSaveUserEnabled?: Accessor<boolean>;
		showRevisionNavigation: Accessor<boolean>;
		isDocumentMutated?: Accessor<boolean>;
	};
	actions: {
		upsertDocumentAction?: UseDocumentMutations["upsertDocumentAction"];
		publishDocumentAction?: UseDocumentMutations["publishDocumentAction"];
		restoreRevisionAction?: UseDocumentMutations["restoreRevisionAction"];
		beforeVersionChange?: (
			option: ViewSelectorOption,
		) => Promise<string | null>;
		/** Opens the align modal. Left out when the document has nothing to align with. */
		requestAlignment?: () => void;
	};
}> = (props) => {
	// ----------------------------------
	// State / Hooks
	let headerRef: HTMLElement | undefined;
	const documentLocalization = useDocumentLocalization();
	const brickStore = useBrickStore();
	const [revokeOpen, setRevokeOpen] = createSignal(false);

	// -------------------------------
	// Queries & Mutations
	const createPreview = api.documents.useCreatePreview();
	const proposals = api.requests.useGetMultiple({
		queryParams: {
			filters: {
				status: () => "open",
				document: () => {
					const id = props.state.documentId();
					if (id === undefined) return undefined;
					return formatRelationFilterValue({
						collectionKey: props.state.collectionKey(),
						id,
					});
				},
			},
			perPage: 100,
		},
		enabled: () =>
			props.mode === "edit" && props.state.documentId() !== undefined,
	});

	// ----------------------------------
	// Memos
	const defaultLocale = createMemo(() => {
		return documentLocalization.locales().find((locale) => locale.isDefault);
	});
	const displayLocale = createMemo(() => {
		return defaultLocale() ?? documentLocalization.locales()[0];
	});
	const hasMultipleLocales = createMemo(() => {
		return documentLocalization.locales().length > 1;
	});
	//* locale-limited proposals show their other locales, which can't be edited
	const lockedLocales = createMemo(() => {
		const editable = documentLocalization.editableLocales();
		if (editable === null) return undefined;
		return Object.fromEntries(
			documentLocalization
				.locales()
				.filter((locale) => !editable.includes(locale.code))
				.map((locale) => [
					locale.code,
					T()("requests.locales.locked", {
						locale: getLocaleLabel(locale.code),
					}),
				]),
		);
	});
	//* counted from the builder's content each time it changes, so filling in translations clears the dots
	const translationNotes = createMemo(() => {
		brickStore.get.contentRevision;
		const defaultLocaleCode = documentLocalization.defaultLocale();
		if (!defaultLocaleCode) return undefined;

		const counts = untrack(() =>
			countLocaleTranslations({
				fields: brickStore.get.bricks.flatMap((brick) => brick.fields),
				locales: documentLocalization.localeCodes(),
				defaultLocale: defaultLocaleCode,
			}),
		);
		return Object.fromEntries(
			[...counts].flatMap(([locale, count]) => {
				const needs = describeTranslationNeeds(count);
				return needs ? [[locale, needs]] : [];
			}),
		);
	});
	//* like other AI features, translate stays offered without a Lucid connection and explains why it can't run
	const translateAccess = createAiFeatureAccessState({
		hasPermission: props.state.ui.hasTranslatePermission,
		connection: () => siteStore.get.connection ?? undefined,
	});
	const translateDisabledToast = createMemo(() => {
		const access = translateAccess();
		return access.disabled
			? { title: access.title, message: access.message }
			: undefined;
	});
	const actionCollectionSingularName = createMemo(() =>
		helpers.getLocaleValue({
			value: props.state.collection()?.details.labels.singular,
		}),
	);
	const versionContentId = (versionType: string) => {
		const metadata = props.state.autoSaveMetadata?.();
		if (metadata?.versionType === versionType) return metadata.contentId;

		return props.state.document()?.versions[versionType]?.contentId;
	};
	const viewOptions = createMemo(() => {
		const options: ViewSelectorOption[] = [
			{
				label: T()("common.status.latest"),
				disabled: false,
				type: "latest",
				compareKey: "latest",
				location: getDocumentRoute("edit", {
					collectionKey: props.state.collectionKey(),
					documentId: props.state.documentId(),
				}),
			},
		];

		if (
			props.version?.() === "revision" &&
			props.state.documentId() !== undefined
		) {
			options.push({
				label: `${T()("common.revision")} #${props.versionId?.()}`,
				disabled: false,
				type: "link",
				hideInDropdown: true,
				location: getDocumentRoute("edit", {
					collectionKey: props.state.collectionKey(),
					documentId: props.state.documentId(),
					version: "revision",
					versionId: props.versionId?.(),
				}),
			});
		}

		if (
			props.version?.() === "snapshot" &&
			props.state.documentId() !== undefined &&
			props.versionId?.() !== undefined
		) {
			options.push({
				label: `${T()("common.snapshot")} #${props.versionId?.()}`,
				disabled: false,
				type: "link",
				hideInDropdown: true,
				location: getDocumentRoute("edit", {
					collectionKey: props.state.collectionKey(),
					documentId: props.state.documentId(),
					version: "snapshot",
					versionId: props.versionId?.(),
				}),
			});
		}

		for (const environment of props.state.collection()?.publishing
			.environments ?? []) {
			const status = getDocumentEnvironmentStatus({
				versions: props.state.document()?.versions,
				environmentKey: environment.key,
				latestContentId: versionContentId("latest"),
			});
			const isPublished = status !== "unpublished";

			options.push({
				label: helpers.getLocaleValue({ value: environment.label }),
				disabled: !isPublished,
				type: "environment",
				compareKey: environment.key,
				location: getDocumentRoute("edit", {
					collectionKey: props.state.collectionKey(),
					documentId: props.state.documentId(),
					version: environment.key,
				}),
				status: {
					isPublished: isPublished,
					upToDate: status === "in-sync",
				},
			});
		}

		for (const { request, document } of getDocumentProposals(
			proposals.data?.data ?? [],
			{
				collectionKey: props.state.collectionKey(),
				documentId: props.state.documentId(),
			},
		)) {
			options.push({
				label: request.title,
				type: "proposal",
				compareKey: `proposal:${request.id}`,
				disabled: false,
				location: getRequestRoute({ requestId: request.id, content: document }),
			});
		}

		if (props.state.showRevisionNavigation()) {
			options.push({
				label: T()("common.revision.history"),
				disabled: props.state.documentId() === undefined,
				type: "link",
				icon: "history",
				location:
					props.state.documentId() !== undefined
						? `/admin/collections/${props.state.collectionKey()}/${props.state.documentId()}/history`
						: "#",
			});
		}

		return options;
	});
	const publishOptions = createMemo<PublishTriggerOption[]>(() => {
		const collection = props.state.collection();
		const document = props.state.document();
		if (
			props.currentViewLabel?.() !== undefined ||
			props.mode !== "edit" ||
			!collection ||
			!document ||
			collection.locked ||
			document.isDeleted
		) {
			return [];
		}

		const environments = collection.publishing.environments ?? [];
		const publishReview = collection.publishing.review;
		const workflow = collection.publishing.workflow;
		const workflowStage = workflow?.stages.find(
			(stage) => stage.key === document.workflow?.stage,
		);
		const environmentLabels = new Map(
			environments.map((environment) => [
				environment.key,
				helpers.getLocaleValue({ value: environment.label }) || environment.key,
			]),
		);

		const options: PublishTriggerOption[] = environments.map((environment) => {
			const label = environmentLabels.get(environment.key) || environment.key;

			const environmentStatus = getDocumentEnvironmentStatus({
				versions: document.versions,
				environmentKey: environment.key,
				latestContentId: versionContentId("latest"),
			});
			const isPromoted = environmentStatus === "in-sync";

			const reviewRequired =
				publishReview?.publish.includes(environment.key) === true;

			//* starting a request needs publish or its request permission, approving and completing are checked later
			const canPublish = userStore.get.hasPermission([
				environment.permissions.publish,
			]).all;
			const canCompose = userStore.get.hasPermission([
				collection.permissions.publish,
				collection.permissions.publishRequest,
			]).some;

			//* only targets some stage lists are gated by the workflow
			const workflowAllowsTarget =
				!workflow?.stages.some((stage) =>
					stage.targets.includes(environment.key),
				) || workflowStage?.targets.includes(environment.key) === true;

			const latestContentId = versionContentId("latest");
			const unmetPublishRequirementLabels =
				latestContentId === undefined
					? []
					: (environment.requires ?? [])
							.filter(
								(requiredTarget) =>
									versionContentId(requiredTarget) !== latestContentId,
							)
							.map(
								(requiredTarget) =>
									environmentLabels.get(requiredTarget) || requiredTarget,
							);
			//* anything stopping a direct publish sends the document to a request instead, which
			//* can include the required targets and shows the workflow stage to move on
			const action: PublishTriggerOption["action"] =
				reviewRequired ||
				!canPublish ||
				!workflowAllowsTarget ||
				unmetPublishRequirementLabels.length > 0
					? "compose"
					: "publish";
			const permission = action === "compose" ? canCompose : canPublish;

			let disabledToast: PublishTriggerOption["disabledToast"];
			if (isPromoted) {
				disabledToast = {
					title: T()("toasts.publish.current.disabled.title"),
					message: T()("toasts.publish.current.disabled.message", {
						environment: label,
					}),
				};
			} else if (!permission) {
				disabledToast = {
					title: T()("toasts.publish.permission.disabled.title"),
					message: T()("toasts.publish.permission.disabled.message", {
						environment: label,
					}),
				};
			} else if (
				props.state.ui.isSaving?.() ||
				props.state.ui.isAutoSaving?.()
			) {
				disabledToast = {
					title: T()("toasts.publish.saving.disabled.title"),
					message: T()("toasts.publish.saving.disabled.message", {
						environment: label,
					}),
				};
			} else if (props.state.ui.isPublishing?.()) {
				disabledToast = {
					title: T()("toasts.publish.publishing.disabled.title"),
					message: T()("toasts.publish.publishing.disabled.message", {
						environment: label,
					}),
				};
			} else if (props.state.isDocumentMutated?.()) {
				disabledToast = {
					title: T()("toasts.publish.unsaved.disabled.title"),
					message: T()("toasts.publish.unsaved.disabled.message", {
						environment: label,
					}),
				};
			} else if (props.state.ui.canPublishDocument?.() === false) {
				disabledToast = {
					title: T()("toasts.publish.error.disabled.title"),
					message: T()("toasts.publish.error.disabled.message", {
						environment: label,
					}),
				};
			}

			return {
				label,
				value: environment.key,
				action,
				route: getDocumentRoute("edit", {
					collectionKey: props.state.collectionKey(),
					documentId: props.state.documentId(),
					version: environment.key,
				}),
				disabled: disabledToast !== undefined,
				...(disabledToast ? { disabledToast } : {}),
				status: {
					isPublished: environmentStatus !== "unpublished",
					upToDate: isPromoted,
				},
			};
		});

		return options;
	});
	const currentEnvironmentPublishOption = createMemo(() => {
		const version = props.version?.();
		if (!version || version === "latest") return undefined;

		const isEnvironment = props.state
			.collection()
			?.publishing.environments.some(
				(environment) => environment.key === version,
			);
		if (!isEnvironment) return undefined;

		return publishOptions().find((option) => option.value === version);
	});
	//* the create screen creates by default, or requests when creating isn't available
	const isBusy = createMemo(
		() =>
			props.state.ui.isSaving() ||
			props.state.ui.isAutoSaving() ||
			props.state.ui.isPublishing(),
	);
	const createDefault = createMemo(() =>
		props.mode === "create" ? props.state.ui.createActions()[0] : undefined,
	);
	//* the other way to save: requesting a new document instead of creating it, or proposing unsaved changes to latest, which auto-save would otherwise save first
	const saveAlternatives = createMemo((): PublishTriggerAction[] => {
		if (
			createDefault() === "create" &&
			props.state.ui.createActions().includes("request")
		) {
			return [
				{
					label: T()("documents.request.instead"),
					icon: "send",
					disabled: props.state.ui.isSaving(),
					onSelect: () => props.state.ui.setDocumentRequestOpen(true),
				},
			];
		}
		if (
			props.mode === "edit" &&
			props.version?.() === "latest" &&
			props.state.ui.latestAccess() === "direct" &&
			!props.state.ui.isAutoSaveActive()
		) {
			return [
				{
					label: T()("documents.propose.action"),
					icon: "send",
					disabled: props.state.ui.saveDisabled(),
					onSelect: () => props.state.ui.setProposeOpen(true),
				},
			];
		}
		return [];
	});
	const showViewSelector = createMemo(() => {
		const collection = props.state.collection();
		if (!collection) return false;
		//* a requested document only exists as its create request's proposal
		if (props.state.document()?.createRequestId) return false;

		const environments = collection.publishing.environments ?? [];

		return (
			props.mode !== "create" &&
			(props.currentViewLabel?.() !== undefined ||
				(proposals.data?.data.length ?? 0) > 0 ||
				collection.revisions.enabled ||
				environments.length > 0 ||
				(collection.publishing.review?.publish.length ?? 0) > 0)
		);
	});
	const showCopyPreview = createMemo(() => {
		const version = props.version?.() ?? "latest";
		const requiresVersionId =
			version === "revision" ||
			version === "snapshot" ||
			version === "proposal";

		return (
			props.mode === "edit" &&
			props.state.documentId() !== undefined &&
			(!requiresVersionId || props.versionId?.() !== undefined) &&
			props.state.document()?.isDeleted !== true &&
			props.state.collection()?.preview?.mode === "site"
		);
	});
	const liveDocumentUrl = createMemo(() => {
		const collection = props.state.collection();
		const document = props.state.document();
		if (props.mode !== "edit" || !collection || !document) return null;

		const locale = documentLocalization.contentLocale() || null;
		return getLiveDocumentUrl({
			siteUrl: siteStore.get.getSiteUrl(locale),
			environments: collection.publishing.environments,
			document,
			locale,
		});
	});
	const scopedPreviewOnly = createMemo(() => {
		const version = props.version?.() ?? "latest";
		return (
			version === "revision" || version === "snapshot" || version === "proposal"
		);
	});
	const hasPreviewPermission = createMemo(() => {
		const permission = props.state.collection()?.permissions.read;
		if (!permission) return false;

		return userStore.get.hasPermission([permission]).some;
	});
	const hasRevokePermission = createMemo(() => {
		const permission = props.state.collection()?.permissions.update;
		if (!permission) return false;

		return userStore.get.hasPermission([permission]).some;
	});
	const showAutoSave = createMemo(
		() =>
			props.mode === "edit" && props.state.ui.hasAutoSavePermission() === true,
	);
	const showActions = createMemo(
		() =>
			props.state.ui.showDeleteButton() ||
			props.state.ui.unpublishTarget() !== undefined ||
			props.state.ui.showDuplicateButton() ||
			props.state.ui.showExportButton() ||
			props.state.ui.showTranslateButton() ||
			props.requestHref !== undefined ||
			props.actions.requestAlignment !== undefined ||
			showCopyPreview() ||
			showAutoSave() ||
			liveDocumentUrl() !== null,
	);
	const viewSwitchItems = createMemo((): TabsIconItem<BuilderView>[] => {
		const offered = props.view?.options() ?? [];
		return [
			{
				value: "fields",
				label: T()("builder.view.fields"),
				icon: <TbOutlineForms size={14} />,
			},
			...(offered.includes("preview")
				? [
						{
							value: "preview" as const,
							label: `${T()("common.preview")} (${formatForDisplay(shortcuts.togglePreview.hotkey)})`,
							icon: <TbOutlineEye size={14} />,
						},
					]
				: []),
			...(offered.includes("compare")
				? [
						{
							value: "compare" as const,
							label: props.view?.disabled?.().includes("compare")
								? T()("documents.compare.none")
								: T()("documents.compare.action"),
							icon: <TbOutlineLayoutColumns size={14} />,
							disabled: props.view?.disabled?.().includes("compare"),
						},
					]
				: []),
		];
	});
	// ----------------------------------
	// Functions
	const openTranslate = () => {
		if (spawnAiFeatureAccessToast(translateAccess())) return;
		props.state.ui.setTranslateOpen(true);
	};
	const save = () => {
		if (createDefault() === "request") {
			props.state.ui.setDocumentRequestOpen(true);
			return;
		}
		if (props.state.ui.isProposing()) {
			props.state.ui.setProposeOpen(true);
			return;
		}
		props.state.autoSave?.debouncedAutoSave.clear();
		props.actions?.upsertDocumentAction?.();
	};
	//* mirrors the save button, which explains a missing permission and is disabled while there's nothing to save
	const saveFromShortcut = () => {
		if (!props.state.ui.hasSavePermission()) {
			spawnToast({
				title: T()("toasts.common.no.permission.title"),
				message: T()("toasts.common.no.permission.message"),
				status: "warning",
			});
			return;
		}
		if (props.state.ui.saveDisabled() || isBusy()) return;
		save();
	};
	const openPublishOption = (option: PublishTriggerOption) => {
		if (option.disabledToast) {
			spawnToast({
				...option.disabledToast,
				status: option.disabledToast.status ?? "warning",
			});
			return;
		}

		props.state.autoSave?.debouncedAutoSave.clear();
		props.state.ui.setPublishTarget(option.value);
		props.state.ui.setPublishAction(option.action ?? "publish");
		props.state.ui.setPublishOpen(true);
	};
	const copyPreviewUrl = async (mode: PreviewMode) => {
		const documentId = props.state.documentId();
		if (documentId === undefined) return;

		if (props.state.isDocumentMutated?.()) {
			spawnToast({
				title: T()("preview.saved.url.title"),
				message: T()("preview.saved.url.message"),
				status: "warning",
			});
		}

		try {
			const response = await createPreview.action.mutate({
				collectionKey: props.state.collectionKey(),
				documentId,
				versionType: props.version?.() ?? "latest",
				versionId: props.versionId?.(),
				mode,
				locale: documentLocalization.contentLocale() || undefined,
			});
			if (!response.data.url) {
				spawnToast({
					title: T()("preview.unavailable.title"),
					message: T()("preview.unavailable.message"),
					status: "warning",
				});
				return;
			}

			await navigator.clipboard.writeText(response.data.url);
			spawnToast({
				title: T()("toasts.common.copy.to.clipboard.title"),
				status: "success",
			});
		} catch {
			return;
		}
	};

	// ----------------------------------
	// Effects
	createHotkey(shortcuts.save.hotkey, saveFromShortcut, () => ({
		enabled: props.state.ui.showUpsertButton(),
		//* the browser's save page dialog never helps here, even while saving can't run
		preventDefault: "always",
	}));
	createHotkey(
		shortcuts.togglePreview.hotkey,
		() =>
			props.view?.onChange(
				props.view.value() === "preview" ? "fields" : "preview",
			),
		() => ({ enabled: props.view?.options().includes("preview") === true }),
	);
	onSettled(() => {
		if (!headerRef) return;
		const header = headerRef;

		//* The preview, details and comparison bar stick directly below the whole header.
		const resizeObserver = new ResizeObserver(() => {
			const top = Number.parseFloat(getComputedStyle(header).top) || 0;
			document.documentElement.style.setProperty(
				"--document-header-bar-height",
				`${header.offsetHeight + top}px`,
			);
		});
		resizeObserver.observe(header);
		return () => {
			resizeObserver.disconnect();
			document.documentElement.style.removeProperty(
				"--document-header-bar-height",
			);
		};
	});
	// ----------------------------------
	// Render
	const title = (): JSX.Element => (
		<div class="flex min-h-8 min-w-0 items-center gap-2 pointer-coarse:min-h-9">
			<h1 class="min-w-0 text-base font-semibold text-title">
				<Show when={props.mode === "create"}>
					<span class="block truncate">
						{T()("actions.create.document", {
							collectionSingle: props.state.collectionSingularName(),
						})}
					</span>
				</Show>
				<Show when={props.mode !== "create" && !showViewSelector()}>
					<span class="block truncate">
						{props.currentViewLabel?.() ||
							props.documentLabel ||
							props.state.collectionName()}
					</span>
				</Show>
				<Show when={showViewSelector()}>
					<ViewSelector
						options={viewOptions}
						collectionSingularName={props.state.collectionSingularName}
						isDocumentMutated={props.state.isDocumentMutated}
						currentViewLabel={props.currentViewLabel}
						onBeforeVersionChange={props.actions.beforeVersionChange}
						comparing={() => props.view?.value() === "compare"}
					/>
				</Show>
			</h1>
			<Show
				when={props.mode !== undefined && props.state.ui.isDocumentLocked()}
			>
				<span
					role="img"
					class="flex size-6 shrink-0 items-center justify-center text-icon"
					title={T()("documents.locked.message")}
					aria-label={T()("documents.locked.message")}
				>
					<TbOutlineLock size={14} />
				</span>
			</Show>
		</div>
	);
	const edits = (): JSX.Element => (
		<Show when={props.edits}>
			{(edits) => (
				<div class="flex shrink-0 items-center gap-1">
					<Button
						type="button"
						variant="toolbar"
						size="xs"
						shape="square"
						tooltip={`${T()("builder.undo")} (${formatForDisplay(shortcuts.undo.hotkey)})`}
						aria-label={T()("builder.undo")}
						disabled={!edits().canUndo()}
						onClick={() => edits().undo()}
					>
						<TbOutlineArrowBackUp size={12} />
					</Button>
					<Button
						type="button"
						variant="toolbar"
						size="xs"
						shape="square"
						tooltip={`${T()("builder.redo")} (${formatForDisplay(shortcuts.redo.hotkey)})`}
						aria-label={T()("builder.redo")}
						disabled={!edits().canRedo()}
						onClick={() => edits().redo()}
					>
						<TbOutlineArrowForwardUp size={12} />
					</Button>
				</div>
			)}
		</Show>
	);
	const divider = (): JSX.Element => (
		<span
			aria-hidden="true"
			class="hidden h-4 w-px shrink-0 bg-border @xs/builder-header:block"
		/>
	);
	const locale = (): JSX.Element => (
		<Show when={props.mode !== undefined}>
			<Show
				when={
					Boolean(props.state.collection()?.localized) && hasMultipleLocales()
				}
				fallback={
					<Show when={displayLocale()}>
						{(locale) => (
							<Tooltip
								as="span"
								role="img"
								tabindex={0}
								content={T()("builder.locale.label", {
									locale: `${locale().label} (${locale().code})`,
								})}
								class="flex size-7 shrink-0 items-center justify-center rounded-md text-icon focus-ring"
							>
								<TbOutlineLanguage size={12} />
							</Tooltip>
						)}
					</Show>
				}
			>
				<ContentLocaleSelect
					compact="toolbar"
					locales={documentLocalization.locales()}
					lockedLocales={lockedLocales()}
					invalid={props.state.ui.brickTranslationErrors?.()}
					errorLocales={props.state.ui.errorLocales?.()}
					translationNotes={translationNotes()}
					translate={
						props.state.ui.showTranslateButton() &&
						props.state.ui.hasTranslatePermission()
							? {
									onTranslate: openTranslate,
									unavailable: translateAccess().disabled,
								}
							: undefined
					}
					showShortcut={true}
				/>
			</Show>
		</Show>
	);
	const viewSwitch = (): JSX.Element => (
		<Show when={props.view}>
			{(view) => (
				<Tabs.Root
					size="sm"
					iconOnly
					class="shrink-0"
					label={T()("builder.view.label")}
					value={view().value()}
					items={viewSwitchItems()}
					onChange={(next) => view().onChange(next)}
				/>
			)}
		</Show>
	);
	const actions = (): JSX.Element => (
		<Show when={showActions()}>
			<DocumentActions
				requestHref={props.requestHref}
				collectionSingularName={actionCollectionSingularName()}
				autoSave={
					showAutoSave()
						? {
								enabled: props.state.autoSaveUserEnabled?.() ?? true,
								onToggle: userPreferencesStore.toggleAutoSaveEnabled,
							}
						: undefined
				}
				liveUrl={liveDocumentUrl() ?? undefined}
				duplicate={
					props.state.ui.showDuplicateButton?.()
						? {
								onDuplicate: () => props.state.ui.setDuplicateOpen(true),
								permission: props.state.ui.hasDuplicatePermission(),
								disabled: props.state.ui.duplicateDisabled(),
							}
						: undefined
				}
				translate={
					props.state.ui.showTranslateButton()
						? {
								onTranslate: openTranslate,
								permission: props.state.ui.hasTranslatePermission(),
								disabledToast: translateDisabledToast(),
							}
						: undefined
				}
				export={
					props.state.ui.showExportButton()
						? {
								onExport: () => props.state.ui.setExportOpen(true),
								permission: true,
							}
						: undefined
				}
				align={
					props.actions.requestAlignment
						? {
								onAlign: props.actions.requestAlignment,
								permission: props.state.ui.hasSavePermission(),
								disabled:
									props.state.ui.isSaving() ||
									props.state.ui.isAutoSaving() ||
									props.state.autoSave?.isDraftCheckPending() === true,
							}
						: undefined
				}
				onDelete={
					props.state.ui.showDeleteButton?.()
						? () => props.state.ui?.setDeleteOpen?.(true)
						: undefined
				}
				deletePermission={props.state.ui.hasDeletePermission?.()}
				unpublish={
					props.state.ui.unpublishTarget() !== undefined
						? {
								onUnpublish: () => props.state.ui.setUnpublishOpen(true),
								permission: props.state.ui.hasUnpublishPermission(),
							}
						: undefined
				}
				preview={
					showCopyPreview()
						? {
								onCopy: (mode) => void copyPreviewUrl(mode),
								onRevoke: () => setRevokeOpen(true),
								permission: hasPreviewPermission(),
								revokePermission: hasRevokePermission(),
								loading: createPreview.action.isPending,
								scopedOnly: scopedPreviewOnly(),
							}
						: undefined
				}
			/>
		</Show>
	);
	const primaryActions = (): JSX.Element => (
		<div class="flex shrink-0 items-center gap-2">
			<Show when={currentEnvironmentPublishOption()}>
				{(option) => (
					<Button
						type="button"
						variant="secondary"
						size="sm"
						aria-disabled={option().disabled === true ? "true" : undefined}
						loading={props.state.ui.isPublishing?.()}
						onClick={() => openPublishOption(option())}
					>
						{T()("documents.publish.update.environment", {
							environment: option().label,
						})}
					</Button>
				)}
			</Show>
			<Show when={props.state.ui.showUpsertButton?.()}>
				<PublishTrigger
					options={publishOptions}
					onSelect={openPublishOption}
					actions={saveAlternatives()}
					onSave={save}
					saveLabel={
						createDefault() === "request"
							? T()("documents.request.action")
							: createDefault() === "create"
								? T()("common.create")
								: props.state.ui.isProposing()
									? T()("documents.propose.action")
									: undefined
					}
					saveDisabled={props.state.ui.saveDisabled?.()}
					savePermission={props.state.ui.hasSavePermission?.()}
					loading={isBusy()}
				/>
			</Show>
			<Show when={props.state.ui.showRestoreRevisionButton?.()}>
				<Button
					type="button"
					variant="secondary"
					size="sm"
					onClick={() => {
						const versionId = props.versionId?.();
						if (!versionId) return;
						props.state.ui.setRestoreRevisionVersionId(versionId);
						props.state.ui.setRestoreRevisionOpen(true);
					}}
					permission={props.state.ui.restorePermission?.()}
				>
					{T()("documents.revisions.restore.action")}
				</Button>
			</Show>
		</div>
	);

	return (
		<>
			<header
				ref={headerRef}
				data-drag-scroll-header
				style={{ "view-transition-name": "document-builder-header" }}
				class="@container/builder-header sticky top-(--page-layout-sticky-top) z-30 w-full shrink-0 bg-background"
			>
				<div
					class={classNames(
						"relative flex items-center border-b border-line",
						props.previewBar
							? "h-14"
							: "flex-wrap gap-x-2 gap-y-3 px-4 py-3 md:px-6 @3xl/builder-header:h-14 @3xl/builder-header:flex-nowrap @3xl/builder-header:py-0",
					)}
				>
					<div
						class={
							props.previewBar
								? "flex h-full shrink-0 items-center gap-2 border-e border-line ps-4 pe-2 md:ps-6"
								: "contents"
						}
						style={
							props.previewBar
								? { width: `${props.previewBar.fieldsWidth() + 1}px` }
								: undefined
						}
					>
						<div
							class={classNames(
								"@container/builder-title flex min-w-0 flex-1 items-center gap-2",
								{
									"@max-3xl/builder-header:basis-full": !props.previewBar,
									"@max-3xl/builder-header:pe-10 pointer-coarse:@max-3xl/builder-header:pe-11":
										!props.previewBar && showActions(),
								},
							)}
						>
							<div class="min-w-0 flex-1">{title()}</div>
							<Show when={props.mode === "edit" && props.state.autoSave}>
								{(draft) => <DraftStatus draft={draft()} />}
							</Show>
						</div>
						{edits()}
						<Show when={props.edits && displayLocale()}>{divider()}</Show>
						{locale()}
					</div>
					<div
						class={
							props.previewBar
								? "@container/preview-bar flex min-w-0 flex-1 items-center gap-1 ps-2 pe-3 md:pe-4"
								: "contents"
						}
					>
						<Show when={props.previewBar} keyed>
							{(bar) => (
								<div
									ref={bar.setToolbar}
									class="scrollbar-none -my-1 flex min-w-0 items-center overflow-x-auto py-1"
								/>
							)}
						</Show>
						<div
							class={
								props.previewBar
									? "ms-auto flex shrink-0 items-center gap-2"
									: "contents"
							}
						>
							<Show
								when={
									!props.previewBar &&
									props.view &&
									(props.edits || displayLocale())
								}
							>
								{divider()}
							</Show>
							{viewSwitch()}
							<div
								class={classNames("empty:hidden", {
									"@max-3xl/builder-header:absolute @max-3xl/builder-header:top-3 @max-3xl/builder-header:end-4 md:@max-3xl/builder-header:end-6":
										!props.previewBar,
								})}
							>
								{actions()}
							</div>

							<div
								class={
									props.previewBar
										? undefined
										: "ms-auto has-[>div:empty]:hidden @max-3xl/builder-header:order-2 @3xl/builder-header:ms-0"
								}
							>
								{primaryActions()}
							</div>
						</div>
					</div>
				</div>
			</header>
			<RevokePreviewLinksModal
				collectionKey={props.state.collectionKey()}
				documentId={props.state.documentId()}
				open={revokeOpen()}
				onOpenChange={setRevokeOpen}
				onRevoked={props.onPreviewLinksRevoked}
			/>
		</>
	);
};
