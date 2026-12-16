import { useNavigate, useParams } from "@solidjs/router";
import { useQueryClient } from "@tanstack/solid-query";
import { TbOutlineSortDescending } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	Show,
} from "solid-js";
import Alert from "@/components/Alert/Alert";
import Button from "@/components/Button/Button";
import ContentLocaleSelect from "@/components/ContentLocaleSelect/ContentLocaleSelect";
import CreateMenu, {
	type CreateMenuAction,
} from "@/components/CreateMenu/CreateMenu";
import { DocumentsList } from "@/components/DocumentsList/DocumentsList";
import {
	type FilterPreset,
	findActiveFilterPreset,
} from "@/components/FilterPanel/preset-state";
import ImportModal from "@/components/ImportModal/ImportModal";
import Listing from "@/components/Listing/Listing";
import PageLayout from "@/components/PageLayout/PageLayout";
import ShowDeletedToggle from "@/components/ShowDeletedToggle/ShowDeletedToggle";
import { useAgentScreen } from "@/hooks/useAgentScreen/useAgentScreen";
import { createDocumentLocalization } from "@/hooks/useDocumentLocalization/useDocumentLocalization";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import useQueryState, { sort } from "@/hooks/useQueryState/useQueryState";
import api from "@/services/api";
import { queryKeys } from "@/services/query-keys";
import contentLocaleStore from "@/store/contentLocaleStore/contentLocaleStore";
import T from "@/translations";
import { screenLabel } from "@/utils/agent-screen";
import {
	buildDocumentFilterSchema,
	documentFilterPanelFields,
} from "@/utils/document-filter-fields";
import {
	collectionFieldIncludes,
	collectionFieldSorts,
	getDocumentSearchKey,
} from "@/utils/document-table-helpers";
import helpers from "@/utils/helpers";
import { getDocumentCreateActions, getLatestAccess } from "@/utils/requests";
import { getDocumentRoute } from "@/utils/route-helpers";
import { tabId } from "@/utils/tab-id";

const DocumentsPage: Component = () => {
	let filterSchemaKey: string | undefined;

	// ----------------------------------
	// Hooks & State
	const queryClient = useQueryClient();
	const params = useParams();
	const navigate = useNavigate();
	const searchParams = useQueryState({
		mode: "url",
		schema: {
			sorts: {
				updatedAt: sort({ defaultValue: "desc" }),
				createdAt: sort(),
			},
		},
		awaitSchema: true,
		singleSort: true,
	});
	const [showingDeleted, setShowingDeleted] = createSignal(false);
	const [orderMode, setOrderMode] = createSignal(false);
	const [filterSectionOpen, setFilterPanelOpen] = createSignal(false);
	const [importOpen, setImportOpen] = createSignal(false);

	// ----------------------------------
	// Memos
	const collectionKey = createMemo(() => params.collectionKey);

	// ----------------------------------
	// Functions
	//* order mode pins drag positions to ascending manual order
	const enterOrderMode = () => {
		setOrderMode(true);
		searchParams.setParams({
			sorts: {
				order: "asc",
			},
		});
	};
	const exitOrderMode = () => {
		setOrderMode(false);
		searchParams.setParams({
			sorts: {
				updatedAt: "desc",
			},
		});
	};

	// ----------------------------------
	// Queries
	const collection = api.collections.useGetSingle({
		queryParams: {
			location: {
				collectionKey: collectionKey,
			},
		},
		refetchOnWindowFocus: false,
		enabled: () => !!collectionKey(),
	});
	const collectionData = createMemo(() => collection.data?.data);
	const documentLocalization = createDocumentLocalization(collectionData);

	// ----------------------------------
	// Memos
	const collectionIsSuccess = createMemo(() => collection.isSuccess);
	const getCollectionFieldIncludes = createMemo(() =>
		collectionFieldIncludes(collectionData()),
	);
	//* requested documents are listed through their create requests, which core limits to the ones people can read
	const canSeeRequests = createMemo(
		() => collectionData()?.mode === "multiple",
	);
	const getFilterFields = createMemo(() =>
		documentFilterPanelFields(collectionData(), {
			requests: canSeeRequests(),
		}),
	);
	const searchKey = createMemo(() => getDocumentSearchKey(collectionData()));
	const getFilterPresets = createMemo((): FilterPreset[] => [
		...(canSeeRequests()
			? [
					{
						key: "requests",
						label: T()("requests.filter.requests"),
						filters: { pending: { value: true, operator: "=" } },
					},
				]
			: []),
		//* grouped by status, so each status's environments sit together
		...(["unpublished", "out-of-sync"] as const).flatMap((status) =>
			(collectionData()?.publishing.environments ?? []).map((environment) => ({
				key: `${status}.${environment.key}`,
				label: T()(
					status === "unpublished"
						? "documents.filter.unpublished"
						: "documents.filter.out.of.sync",
					{
						environment:
							helpers.getLocaleValue({
								value: environment.label,
								fallback: environment.key,
							}) || environment.key,
					},
				),
				filters: {
					[`envStatus.${environment.key}`]: { value: status, operator: "=" },
				},
			})),
		),
	]);
	const showingRequests = createMemo(
		() => searchParams.filters().get("pending") === true,
	);
	const getCollectionFieldSorts = createMemo(() =>
		collectionFieldSorts(collectionData()),
	);
	const relationCollectionLookupEnabled = createMemo(() =>
		getCollectionFieldIncludes().some((field) => field.type === "relation"),
	);
	const relationCollections = api.collections.useGetAll({
		queryParams: {
			include: {
				fields: true,
			},
		},
		enabled: () => relationCollectionLookupEnabled(),
	});
	const relationCollectionData = createMemo(() => {
		const map = new Map(
			(relationCollections.data?.data ?? []).map((collection) => [
				collection.key,
				collection,
			]),
		);
		const activeCollection = collectionData();
		if (activeCollection) map.set(activeCollection.key, activeCollection);
		return Array.from(map.values());
	});
	const collectionName = createMemo(() =>
		helpers.getLocaleValue({
			value: collectionData()?.details.labels.plural,
		}),
	);
	const collectionSingularName = createMemo(() =>
		helpers.getLocaleValue({
			value: collectionData()?.details.labels.singular,
		}),
	);
	const collectionSummary = createMemo(() =>
		helpers
			.getLocaleValue({
				value: collectionData()?.details.description,
			})
			.trim(),
	);

	// ----------------------------------
	// Effects
	usePageTitle(collectionName);
	useAgentScreen(() => {
		const collection = collectionData();
		if (collection?.mode !== "multiple") return undefined;
		return {
			type: "documents",
			tabId,
			label: screenLabel(collectionName()),
			collectionKey: collection.key,
			contentLocale: contentLocaleStore.get.contentLocale ?? null,
			filter:
				findActiveFilterPreset(getFilterPresets(), searchParams)?.label ?? null,
		};
	});

	//* reset order mode and the filter section when switching collections -
	//* closing the section also clears its uncommitted draft rows
	createEffect(
		collectionKey,
		() => {
			setOrderMode(false);
			setFilterPanelOpen(false);
		},
		{ defer: true },
	);
	createEffect(
		() => {
			if (!collectionData()) return null;
			const locale = documentLocalization.contentLocale();
			return contentLocaleStore.get.contentLocale === locale
				? null
				: { locale };
		},
		(change) => {
			if (change) contentLocaleStore.get.setContentLocale(change.locale);
		},
	);
	createEffect(
		() => {
			const activeCollection = collectionData();
			if (!collectionIsSuccess() || activeCollection?.mode !== "single") {
				return undefined;
			}
			return activeCollection.documentId
				? getDocumentRoute("edit", {
						collectionKey: activeCollection.key,
						documentId: activeCollection.documentId,
					})
				: getDocumentRoute("create", {
						collectionKey: activeCollection.key,
					});
		},
		(route) => {
			if (route) navigate(route, { replace: true });
		},
	);
	createEffect(
		() => {
			const activeCollectionKey = collectionKey();
			const activeCollection = collectionData();
			if (!collectionIsSuccess() || !activeCollection || !activeCollectionKey) {
				return undefined;
			}

			const filterFields = getFilterFields();
			return {
				filterFields,
				key: JSON.stringify({
					collectionKey: activeCollectionKey,
					fields: filterFields.map((field) => ({
						key: field.key,
						type: field.type,
					})),
					workflow: activeCollection.publishing.workflow !== undefined,
				}),
			};
		},
		(next) => {
			if (!next || filterSchemaKey === next.key) return;
			filterSchemaKey = next.key;

			searchParams.setSchema({
				filters: buildDocumentFilterSchema(next.filterFields),
			});
		},
	);

	// ----------------------------------
	// Memos
	const contentLocales = createMemo(() =>
		collectionData()?.localized ? documentLocalization.locales() : undefined,
	);
	//* the editor offers requesting as well, so the menu links to the default
	const createAction = createMemo(
		() => getDocumentCreateActions(collectionData())[0],
	);
	//* imports add documents, or update ones already here, which people who can only propose changes do through update requests
	const canImport = createMemo(() => {
		const collection = collectionData();
		if (collection?.transfer.import !== true || collection.locked) return false;

		return createAction() !== undefined || getLatestAccess(collection) !== null;
	});
	const createActions = createMemo<CreateMenuAction[]>(() => {
		if (collectionData()?.locked === true) return [];

		const actions: CreateMenuAction[] = [];
		const action = createAction();
		if (action !== undefined) {
			actions.push({
				type: "link",
				label: T()(
					action === "request"
						? "documents.request.create"
						: "actions.create.dynamic",
					{ name: collectionSingularName() || "" },
				),
				icon: "plus",
				href: getDocumentRoute("create", {
					collectionKey: collectionKey() || "",
				}),
			});
		}
		if (canImport()) {
			actions.push({
				type: "button",
				label: T()("common.import"),
				icon: "import",
				onClick: () => setImportOpen(true),
			});
		}
		return actions;
	});

	// ----------------------------------
	// Render
	return (
		<PageLayout.Root>
			<Show when={collectionData()?.locked === true}>
				<Alert variant="warning" appearance="bar">
					{T()("collections.locked.message")}
				</Alert>
			</Show>
			<Listing.Root
				title={collectionName()}
				description={collectionSummary()}
				loading={collection.isLoading}
				actions={
					<>
						<Show when={orderMode()}>
							<Button
								size="sm"
								variant="outline"
								type="button"
								onClick={exitOrderMode}
							>
								<TbOutlineSortDescending
									size={14}
									class="@max-lg/header:hidden"
								/>
								{T()("documents.order.mode.exit")}
							</Button>
						</Show>
						<CreateMenu actions={createActions()} />
					</>
				}
				toolbarActions={
					<>
						<Show when={(contentLocales()?.length ?? 0) > 1}>
							<ContentLocaleSelect
								compact="listing"
								locales={contentLocales()}
								showShortcut={true}
							/>
						</Show>
						<Show
							when={!orderMode() && (!showingRequests() || showingDeleted())}
						>
							<ShowDeletedToggle
								variant="listing"
								value={showingDeleted()}
								onChange={setShowingDeleted}
							/>
						</Show>
					</>
				}
				queryState={searchParams}
				onResetFilters={() => {
					searchParams.resetFilters();
					setFilterPanelOpen(false);
				}}
				onRefresh={() => {
					queryClient.invalidateQueries({
						queryKey: queryKeys.documents.all(),
					});
				}}
				filtersOpen={filterSectionOpen()}
				onFiltersOpenChange={setFilterPanelOpen}
				searchKey={searchKey()}
				preserveFilterSubjectCase
				filterFields={orderMode() ? undefined : getFilterFields()}
				filterPresets={orderMode() ? undefined : getFilterPresets()}
				sorts={
					orderMode()
						? undefined
						: [
								...getCollectionFieldSorts(),
								...(collectionData()?.orderable === true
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
							]
				}
			>
				<ImportModal
					open={importOpen()}
					onOpenChange={setImportOpen}
					title={T()("transfer.import.collection.title", {
						name: collectionName(),
					})}
				/>

				<DocumentsList
					onEnterOrderMode={enterOrderMode}
					state={{
						collection: collectionData(),
						listing: getCollectionFieldIncludes,
						relationCollections: relationCollectionData,
						isLoading: collection.isLoading,
						collectionIsSuccess: collectionIsSuccess,
						showingDeleted: showingDeleted,
						showingRequests: showingRequests,
						orderMode: orderMode,
					}}
				/>
			</Listing.Root>
		</PageLayout.Root>
	);
};

export default DocumentsPage;
