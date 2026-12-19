import type { JSX } from "@solidjs/web";
import type {
	DocumentRef,
	InternalCollectionDocument,
	RelationFieldValue,
} from "@types";
import {
	TbOutlineCalendar,
	TbOutlineLock,
	TbOutlineProgress,
	TbOutlineUser,
	TbOutlineUserCheck,
} from "solid-icons/tb";
import {
	children,
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	Show,
	untrack,
} from "solid-js";
import DocumentSelectSingle from "@/components/DocumentSelectSingle/DocumentSelectSingle";
import DocumentTableRow from "@/components/DocumentTableRow/DocumentTableRow";
import Drawer from "@/components/Drawer/Drawer";
import EmptyState from "@/components/EmptyState/EmptyState";
import ErrorState from "@/components/ErrorState/ErrorState";
import Pagination from "@/components/Pagination/Pagination";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import QueryToolbar from "@/components/QueryToolbar/QueryToolbar";
import Select from "@/components/Select/Select";
import SelectionFooter from "@/components/SelectionFooter/SelectionFooter";
import Table from "@/components/Table/Table";
import { getCollectionPermission } from "@/constants/permissions";
import { usePageBuilderState } from "@/hooks/usePageBuilderState/usePageBuilderState";
import useQueryState, {
	numberFilter,
	pagination,
	sort,
} from "@/hooks/useQueryState/useQueryState";
import useScopedListState from "@/hooks/useScopedListState/useScopedListState";
import api from "@/services/api";
import contentLocaleStore from "@/store/contentLocaleStore/contentLocaleStore";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import {
	buildDocumentFilterSchema,
	documentFilterPanelFields,
} from "@/utils/document-filter-fields";
import {
	collectionFieldIncludes,
	collectionFieldSorts,
	documentListingRefIncludes,
	getDocumentSearchKey,
	tableHeadColumns,
} from "@/utils/document-table-helpers";
import helpers from "@/utils/helpers";
import {
	documentResponseToRef,
	getDocumentKey,
} from "@/utils/relation-field-helpers";

interface PickedDocument {
	value: RelationFieldValue;
	ref?: DocumentRef;
	document?: InternalCollectionDocument;
}

interface DocumentSelectOptions {
	collectionKeys: string[] | undefined;
	multiple?: boolean;
	maxItems?: number;
	selected?: RelationFieldValue[];
	selectedRefs?: DocumentRef[];
	excludeDocument?: RelationFieldValue;
	/** Documents that are listed but can't be picked, eg. already added. */
	disabledDocuments?: RelationFieldValue[];
}

interface DocumentSelectDrawerProps {
	state: DocumentSelectOptions & {
		open: boolean;
		setOpen: (state: boolean) => void;
		zIndex?: number;
	};
	callbacks: Pick<DocumentSelectContentProps, "onSelect">;
}

interface DocumentSelectContentProps extends DocumentSelectOptions {
	topbarSlot?: JSX.Element;
	nextStep?: boolean;
	onClose: () => void;
	onSelect: (selection: {
		value: RelationFieldValue[];
		refs: DocumentRef[];
		/** The picked documents as listed, for callers that need more than a ref. */
		documents: InternalCollectionDocument[];
	}) => void;
}

const DocumentSelectDrawer: Component<DocumentSelectDrawerProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Drawer.Root
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			zIndex={props.state.zIndex}
		>
			<Drawer.Header>
				<Drawer.Title>
					{props.state.multiple
						? T()("documents.select.title.multiple")
						: T()("documents.select.title")}
				</Drawer.Title>
			</Drawer.Header>
			<Drawer.Body>
				<DocumentSelectContent
					collectionKeys={props.state.collectionKeys}
					multiple={props.state.multiple}
					maxItems={props.state.maxItems}
					selected={props.state.selected}
					selectedRefs={props.state.selectedRefs}
					excludeDocument={props.state.excludeDocument}
					disabledDocuments={props.state.disabledDocuments}
					onClose={() => props.state.setOpen(false)}
					onSelect={(selection) => {
						props.callbacks.onSelect(selection);
						props.state.setOpen(false);
					}}
				/>
			</Drawer.Body>
		</Drawer.Root>
	);
};

export const DocumentSelectContent: Component<DocumentSelectContentProps> = (
	props,
) => {
	// ----------------------------------------
	// State & Hooks
	//* A saved document can still be selected if its preview is missing.
	const [selectedDocuments, setSelectedDocuments] = createSignal<
		ReadonlyMap<string, PickedDocument>
	>(() => {
		const refs = new Map(
			props.selectedRefs?.map((ref) => [getDocumentKey(ref), ref]),
		);
		return new Map(
			(props.selected ?? props.selectedRefs ?? []).map(
				({ id, collectionKey }) => {
					const value = { id, collectionKey };
					const key = getDocumentKey(value);
					return [key, { value, ref: refs.get(key) }];
				},
			),
		);
	});
	const [collectionKey, setCollectionKey] = createSignal<string>();
	const [filterPanelOpen, setFilterPanelOpen] = createSignal(false);
	const pageBuilderState = usePageBuilderState();
	const topbarSlot = children(() => props.topbarSlot);
	//* collection key the filter schema was last built for - documents only
	//* query once this matches, so stale filters never hit a new collection
	const [filterSchemaContextKey, setFilterSchemaContextKey] =
		createSignal<string>();
	let previousActiveCollectionKey: string | undefined;

	const searchParams = useQueryState({
		mode: "memory",
		schema: {
			filters: {},
			sorts: {
				updatedAt: sort({ defaultValue: "desc" }),
				createdAt: sort(),
			},
			pagination: pagination({ defaultPerPage: 20 }),
		},
		singleSort: true,
	});

	// ----------------------------------------
	// Memos
	const allowedCollectionKeys = createMemo(() => props.collectionKeys ?? []);
	const canReadCollection = (key: string) =>
		userStore.get.hasPermission([getCollectionPermission(key, "read")]).all;
	//* collections the user can't read stay selectable so the drawer can say why they're empty
	const activeReadable = createMemo(() => {
		const key = collectionKey();
		return key !== undefined && canReadCollection(key);
	});
	const excludedDocumentId = createMemo(() => {
		const excludeDocument = props.excludeDocument;
		if (
			excludeDocument === undefined ||
			excludeDocument.collectionKey !== collectionKey()
		) {
			return undefined;
		}
		return excludeDocument.id;
	});
	const filterSchemaContext = createMemo(
		() => `${collectionKey() ?? ""}:${excludedDocumentId() ?? ""}`,
	);
	const isMultiple = createMemo(() => props.multiple === true);
	const contentLocale = createMemo(
		() => contentLocaleStore.get.contentLocale ?? "",
	);
	const limit = () => (isMultiple() ? props.maxItems : undefined);
	const isSelected = (document: RelationFieldValue) =>
		selectedDocuments().has(getDocumentKey(document));
	const isDisabled = (document: RelationFieldValue) => {
		const max = limit();
		return (
			(max !== undefined &&
				selectedDocuments().size >= max &&
				!isSelected(document)) ||
			props.disabledDocuments?.some(
				(item) => getDocumentKey(item) === getDocumentKey(document),
			)
		);
	};
	const pageBuilderCollections = createMemo(() =>
		pageBuilderState.documentState?.collections?.(),
	);

	// ----------------------------------------
	// Queries
	const collectionQuery = api.collections.useGetSingle({
		queryParams: {
			location: {
				collectionKey,
			},
		},
		enabled: () =>
			pageBuilderCollections() === undefined &&
			!!collectionKey() &&
			activeReadable(),
	});

	// ----------------------------------------
	// Memos
	const activeCollection = createMemo(() => {
		if (!activeReadable()) return undefined;
		const activeKey = collectionKey();
		return (
			pageBuilderCollections()?.find(
				(collection) => collection.key === activeKey,
			) ?? collectionQuery.data?.data
		);
	});
	const getCollectionFieldIncludes = createMemo(() =>
		collectionFieldIncludes(activeCollection()),
	);
	const getListingRefIncludes = createMemo(() =>
		documentListingRefIncludes(getCollectionFieldIncludes()),
	);

	// ----------------------------------------
	// Queries
	const collectionsQuery = api.collections.useGetAll({
		queryParams: {
			include: {
				fields: true,
			},
		},
		enabled: () =>
			pageBuilderCollections() === undefined &&
			(allowedCollectionKeys().length > 1 ||
				getCollectionFieldIncludes().some(
					(field) => field.type === "relation",
				)),
	});
	const collections = createMemo(
		() => pageBuilderCollections() ?? collectionsQuery.data?.data ?? [],
	);
	const activeCollectionQuery = () =>
		pageBuilderCollections() === undefined
			? collectionQuery
			: pageBuilderState.documentState?.collectionsQuery;
	const collectionIsLoading = () => activeCollectionQuery()?.isLoading === true;
	const collectionIsError = () =>
		activeCollectionQuery()?.isLoadingError === true;
	const documents = api.documents.useGetMultiple({
		queryParams: {
			queryString: searchParams.queryString,
			location: {
				collectionKey,
				versionType: "latest",
			},
			filters: {
				isDeleted: 0,
				"id:!=": excludedDocumentId,
			},
			include: {
				"refs.media": () => getListingRefIncludes()["refs.media"],
				"refs.documents": () => getListingRefIncludes()["refs.documents"],
				"refs.users": () => getListingRefIncludes()["refs.users"],
				"refs.agents": () => getListingRefIncludes()["refs.agents"],
			},
		},
		enabled: () =>
			searchParams.ready() &&
			activeCollection() !== undefined &&
			activeCollection()?.mode !== "single" &&
			filterSchemaContextKey() === filterSchemaContext(),
	});
	const documentsList = useScopedListState(documents, collectionKey);
	const singleDocument = api.documents.useGetSingle({
		queryParams: {
			location: {
				collectionKey,
				id: () => activeCollection()?.documentId ?? undefined,
				version: "latest",
			},
			//* single-document consumers (including variables) need the full field
			//* payload; the endpoint only loads fields when refs or bricks are included
			include: { refs: true },
		},
		enabled: () =>
			activeCollection()?.mode === "single" &&
			typeof activeCollection()?.documentId === "number",
	});
	// ----------------------------------------
	// Memos
	const canQuery = () => !isSingleCollection() && activeReadable();
	const getFilterFields = createMemo(() =>
		documentFilterPanelFields(activeCollection()),
	);
	const relationCollectionsByKey = createMemo(() => {
		const map = new Map(
			collections().map((collection) => [collection.key, collection]),
		);
		const active = activeCollection();
		if (active) map.set(active.key, active);
		return map;
	});
	const getTableHeadColumns = createMemo(() =>
		tableHeadColumns(getCollectionFieldIncludes()),
	);
	const workflowHeadColumn = createMemo(() =>
		activeCollection()?.publishing.workflow
			? [
					{
						label: T()("documents.workflow.stage"),
						key: "workflowStage",
						icon: TbOutlineProgress,
					},
					{
						label: T()("documents.workflow.assigned.to"),
						key: "workflowAssignee",
						icon: TbOutlineUserCheck,
						minWidth: 200,
					},
				]
			: [],
	);
	const collectionName = createMemo(() =>
		helpers.getLocaleValue({
			value: activeCollection()?.details.labels.plural,
		}),
	);
	const collectionSingularName = createMemo(
		() =>
			helpers.getLocaleValue({
				value: activeCollection()?.details.labels.singular,
			}) || T()("common.collection"),
	);
	const isSingleCollection = createMemo(
		() => activeCollection()?.mode === "single",
	);
	const singleDocumentExcluded = createMemo(
		() =>
			isSingleCollection() &&
			typeof activeCollection()?.documentId === "number" &&
			activeCollection()?.documentId === excludedDocumentId(),
	);
	const collectionOptions = createMemo(() =>
		allowedCollectionKeys().map((collectionKey) => {
			const collection = relationCollectionsByKey().get(collectionKey);
			return {
				value: collectionKey,
				description: canReadCollection(collectionKey)
					? undefined
					: T()("permissions.no.access"),
				label:
					helpers.getLocaleValue({
						value: collection?.details.labels.plural,
						fallback: collectionKey,
					}) || collectionKey,
			};
		}),
	);
	const documentSortOptions = createMemo(() => [
		...collectionFieldSorts(activeCollection()),
		...(activeCollection()?.orderable === true
			? [
					{
						label: T()("documents.order.sort.label"),
						key: "order",
					},
				]
			: []),
		{
			label: T()("common.updated.at"),
			key: "updatedAt",
		},
		{
			label: T()("common.created.at"),
			key: "createdAt",
		},
	]);

	// ----------------------------------------
	// Effects
	createEffect(
		() => {
			const allowed = allowedCollectionKeys();
			const active = collectionKey();

			if (allowed.length === 0) return { key: undefined };
			if (active && allowed.includes(active)) return null;

			const selectedCollectionKey =
				props.selectedRefs?.[0]?.collectionKey ??
				props.selected?.[0]?.collectionKey;

			return {
				key:
					selectedCollectionKey &&
					allowed.includes(selectedCollectionKey) &&
					canReadCollection(selectedCollectionKey)
						? selectedCollectionKey
						: (allowed.find(canReadCollection) ?? allowed[0]),
			};
		},
		(next) => {
			if (next) setCollectionKey(next.key);
		},
	);
	createEffect(
		() => {
			const active = collectionKey();
			//* Build filters only after the active collection's config loads.
			return Boolean(
				active &&
				activeCollection()?.key === active &&
				filterSchemaContextKey() !== filterSchemaContext(),
			);
		},
		(stale) => {
			if (!stale) return;
			untrack(resetFilterSchema);
		},
	);
	createEffect(
		() => [collectionKey(), isMultiple()] as const,
		([active, multiple]) => {
			if (!active) return;

			const changed =
				previousActiveCollectionKey !== undefined &&
				previousActiveCollectionKey !== active;
			previousActiveCollectionKey = active;

			if (changed && !multiple) setSelectedDocuments(new Map());
		},
	);

	// ----------------------------------------
	// Functions
	/** Resets search and builds filters before enabling the documents query. */
	const resetFilterSchema = () => {
		const filterSchema = buildDocumentFilterSchema(getFilterFields());
		const excludedId = excludedDocumentId();
		if (excludedId !== undefined) {
			filterSchema.id = numberFilter({
				defaultValue: excludedId,
				defaultOperator: "!=",
			});
		}
		searchParams.setSchema({
			filters: filterSchema,
		});
		searchParams.resetFilters();
		searchParams.setParams({
			sorts: {
				updatedAt: "desc",
			},
			pagination: {
				page: 1,
				perPage: searchParams.pagination().perPage,
			},
		});
		setFilterPanelOpen(false);
		setFilterSchemaContextKey(filterSchemaContext());
	};

	const toggleSelectedDocument = (document: InternalCollectionDocument) => {
		if (isDisabled(document)) return;
		const key = getDocumentKey(document);
		const next = new Map(selectedDocuments());
		if (!next.delete(key)) {
			if (!isMultiple()) next.clear();
			next.set(key, {
				value: { id: document.id, collectionKey: document.collectionKey },
				ref: documentResponseToRef(document),
				document,
			});
		}
		setSelectedDocuments(next);
	};
	const confirmSelection = () => {
		const selected = Array.from(selectedDocuments().values());
		props.onSelect({
			value: selected.map((item) => item.value),
			refs: selected.flatMap((item) => item.ref ?? []),
			documents: selected.flatMap((item) => item.document ?? []),
		});
	};

	// ----------------------------------------
	// Render
	return (
		<div class="flex flex-col h-full">
			<Show
				when={canQuery() || allowedCollectionKeys().length > 1 || topbarSlot()}
			>
				<QueryToolbar
					queryState={searchParams}
					padding="none"
					class="mb-4"
					search={getDocumentSearchKey(activeCollection()) ?? true}
					filterSubject={collectionName()}
					filterFields={canQuery() ? getFilterFields() : undefined}
					sorts={canQuery() ? documentSortOptions() : undefined}
					preserveFilterSubjectCase
					filtersOpen={filterPanelOpen()}
					onFiltersOpenChange={setFilterPanelOpen}
				>
					{topbarSlot()}
					<Show when={allowedCollectionKeys().length > 1}>
						<div class="w-full @lg/toolbar:w-52">
							<Select
								id="document-select-collection"
								name="document-select-collection"
								aria-label={T()("common.collection")}
								value={collectionKey()}
								onChange={(value) => {
									if (typeof value === "string") {
										setCollectionKey(value);
									}
								}}
								options={collectionOptions()}
								size="sm"
							/>
						</div>
					</Show>
				</QueryToolbar>
			</Show>

			<Show
				when={activeReadable()}
				fallback={
					<div class="flex flex-1 items-center justify-center rounded-md border border-border bg-card">
						<ErrorState
							icon={<TbOutlineLock />}
							title={T()("permissions.denied.title")}
							description={T()("permissions.denied.description")}
						/>
					</div>
				}
			>
				<Show
					when={isSingleCollection() && activeCollection()}
					fallback={
						<QueryBoundary
							error={documents.isLoadingError || collectionIsError()}
							onRetry={() => {
								if (documents.isLoadingError) void documents.refetch();
								if (collectionIsError()) {
									void activeCollectionQuery()?.refetch();
								}
							}}
							empty={
								!collectionIsLoading() && documents.data?.data.length === 0
							}
							queryState={searchParams}
							onResetFilters={searchParams.resetFilters}
							emptyFallback={
								<EmptyState
									title={T()("empty.states.documents.title", {
										collectionMultiple: collectionName(),
									})}
									description={T()(
										"empty.states.documents.select.description",
										{
											collectionMultiple: collectionName(),
											collectionSingle: collectionSingularName(),
										},
									)}
								/>
							}
							appearance="panel"
						>
							<Table.Root
								id={`documents.list.${activeCollection()?.key ?? ""}`}
								rowCount={documents.data?.data.length || 0}
								queryState={searchParams}
								columns={[
									{
										label: T()("common.select"),
										hideLabel: true,
										key: "select",
									},
									...getTableHeadColumns(),
									...workflowHeadColumn(),
									{
										label: T()("common.created.by"),
										key: "createdBy",
										icon: TbOutlineUser,
										minWidth: 180,
									},
									{
										label: T()("common.updated.by"),
										key: "updatedBy",
										icon: TbOutlineUser,
										minWidth: 180,
									},
									{
										label: T()("common.updated.at"),
										key: "updatedAt",
										icon: TbOutlineCalendar,
									},
								]}
								loading={documentsList.loading() || collectionIsLoading()}
								stale={documentsList.stale()}
								padding="sm"
								variant="secondary"
							>
								<Show when={activeCollection()}>
									{(collection) => (
										<For keyed={false} each={documents.data?.data}>
											{(doc, i) => (
												<DocumentTableRow
													index={i}
													document={doc()}
													refs={documents.data?.refs}
													fieldInclude={getCollectionFieldIncludes()}
													collection={collection()}
													collectionsByKey={relationCollectionsByKey()}
													contentLocale={contentLocale()}
													selection={{
														selected: isSelected(doc()),
														onChange: () => toggleSelectedDocument(doc()),
														disabled: isDisabled(doc()),
													}}
												/>
											)}
										</For>
									)}
								</Show>
							</Table.Root>
							<Pagination
								perPage={[10, 20, 40]}
								queryState={searchParams}
								pagination={documents.data?.pagination}
								loading={documentsList.loading()}
								padding="sm"
								class="mt-auto"
							/>
						</QueryBoundary>
					}
				>
					{(activeCollection) => (
						<DocumentSelectSingle
							collection={activeCollection()}
							document={singleDocument.data?.data}
							contentLocale={contentLocale()}
							isLoading={
								collectionIsLoading() ||
								(typeof activeCollection().documentId === "number" &&
									singleDocument.isLoading)
							}
							isError={collectionIsError() || singleDocument.isLoadingError}
							onRetry={() => {
								if (singleDocument.isLoadingError) {
									void singleDocument.refetch();
								}
								if (collectionIsError()) {
									void activeCollectionQuery()?.refetch();
								}
							}}
							isExcluded={singleDocumentExcluded()}
							selected={
								!!singleDocument.data?.data &&
								isSelected(singleDocument.data.data)
							}
							disabled={
								singleDocument.data?.data &&
								isDisabled(singleDocument.data.data)
							}
							onSelect={() => {
								const document = singleDocument.data?.data;
								if (document) toggleSelectedDocument(document);
							}}
						/>
					)}
				</Show>
			</Show>
			<SelectionFooter
				count={selectedDocuments().size}
				max={limit()}
				allowClear={
					!props.nextStep &&
					(props.selected?.length ?? props.selectedRefs?.length ?? 0) > 0
				}
				confirmLabel={props.nextStep ? T()("common.continue") : undefined}
				onClose={props.onClose}
				onConfirm={confirmSelection}
			/>
		</div>
	);
};

export default DocumentSelectDrawer;
