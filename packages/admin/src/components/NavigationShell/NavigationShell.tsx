import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	Show,
} from "solid-js";
import AgentPanel from "@/components/AgentPanel/AgentPanel";
import Button from "@/components/Button/Button";
import ErrorState from "@/components/ErrorState/ErrorState";
import FullPageLoading from "@/components/FullPageLoading/FullPageLoading";
import { Navigation } from "@/components/Navigation/Navigation";
import PageLayout from "@/components/PageLayout/PageLayout";
import ShortcutFeedback from "@/components/ShortcutFeedback/ShortcutFeedback";
import ShortcutsModal from "@/components/ShortcutsModal/ShortcutsModal";
import constants from "@/constants";
import { AgentSessionProvider } from "@/hooks/useAgentSession/useAgentSession";
import { useMediaQuery } from "@/hooks/useMediaQuery/useMediaQuery";
import useGetConnectionStatus from "@/services/api/connection/useGetStatus";
import useGetLocales from "@/services/api/locales/useGetMultiple";
import useGetSettings from "@/services/api/settings/useGetSettings";
import aiModalsStore from "@/store/aiModalsStore/aiModalsStore";
import navigationStore from "@/store/navigationStore/navigationStore";
import siteStore from "@/store/siteStore/siteStore";
import T from "@/translations";
import lazyPage, { LazyPageFallback } from "@/utils/lazy-page";

const MediaAltGenerationModal = lazyPage(
	() => import("@/components/MediaAltGenerationModal/MediaAltGenerationModal"),
);
const MediaGenerationModal = lazyPage(
	() => import("@/components/MediaGenerationModal/MediaGenerationModal"),
);

const NavigationShell: Component<{
	children?: JSX.Element;
}> = (props) => {
	// ----------------------------------
	// Hooks
	const desktop = useMediaQuery("(width >= 48rem)");
	const [synced, setSynced] = createSignal(false);
	let main!: HTMLElement;

	// ----------------------------------
	// Mutations & Queries
	const locales = useGetLocales({
		queryParams: {},
		staleTime: constants.configStaleTime,
	});
	const connection = useGetConnectionStatus({
		queryParams: {},
	});
	const settings = useGetSettings({
		queryParams: {
			include: {
				ai: true,
				site: true,
			},
		},
		staleTime: constants.configStaleTime,
	});

	// ----------------------------------
	// Memos
	const isLoading = createMemo(() => {
		return locales.isLoading || connection.isLoading || settings.isLoading;
	});
	//* pages render once the stores are filled, so guards such as the agent's see real values
	const loaded = createMemo(
		() =>
			locales.data !== undefined &&
			connection.data !== undefined &&
			settings.data !== undefined,
	);
	const ready = () => loaded() && synced();
	//* Mount AI modals on first open and keep them mounted for close animations.
	const altGenerationOpened = createMemo<boolean>(
		(was = false) => was || aiModalsStore.isOpen("mediaAltGeneration"),
	);
	const generationOpened = createMemo<boolean>(
		(was = false) => was || aiModalsStore.isOpen("mediaGeneration"),
	);

	// ----------------------------------------
	// Functions
	const retry = () => {
		for (const query of [locales, connection, settings]) {
			if (query.data === undefined) void query.refetch();
		}
	};

	// ----------------------------------------
	// Effects
	createEffect(
		() => ({
			connection: connection.data
				? { status: connection.data.data }
				: undefined,
			settings: settings.data
				? { ai: settings.data.data.ai, site: settings.data.data.site }
				: undefined,
		}),
		(loaded) => {
			if (loaded.connection) {
				siteStore.setConnection(loaded.connection.status);
			}

			if (loaded.settings) {
				siteStore.setAi(loaded.settings.ai);
				siteStore.setSite(loaded.settings.site);
			}

			if (loaded.connection && loaded.settings) setSynced(true);
		},
	);

	// ------------------------------------------------------
	// Render
	return (
		<Show
			when={isLoading() || loaded()}
			fallback={
				<main class="flex min-h-dvh items-center justify-center">
					<ErrorState
						headingLevel={1}
						title={T()("navigation.load.failed")}
						description={T()("navigation.load.retry")}
						actions={
							<Button size="sm" onClick={retry}>
								{T()("common.try.again")}
							</Button>
						}
					/>
				</main>
			}
		>
			<AgentSessionProvider>
				<div
					class={classNames(
						"relative grid min-h-full grid-cols-1 md:grid-cols-main-layout",
						{
							"[--spacing-navigation:var(--spacing-rail)]":
								navigationStore.collapsed(),
						},
					)}
				>
					<a
						href="#main"
						class="fixed start-4 top-4 z-50 -translate-y-[200%] rounded-md bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground focus-ring hover:text-secondary-foreground focus:translate-y-0"
						onClick={(event) => {
							event.preventDefault();
							main.focus();
							main
								.querySelector("h1:not(.sr-only)")
								?.scrollIntoView({ block: "nearest" });
						}}
					>
						{T()("navigation.skip")}
					</a>
					<Navigation desktop={desktop()} />
					<main
						id="main"
						ref={main}
						tabindex={-1}
						class="relative mt-2 flex w-full min-w-0 flex-col px-2 pb-mobile-nav focus-ring-inset md:mt-4 md:min-w-[calc(100vw-var(--spacing-navigation)-var(--spacing-agent-panel)-(--spacing(4)))] md:ps-0 md:pe-4 md:pb-0"
						aria-busy={isLoading() ? "true" : undefined}
					>
						<Show
							when={ready()}
							fallback={
								<PageLayout.Root>
									<PageLayout.Body>
										<div />
									</PageLayout.Body>
								</PageLayout.Root>
							}
						>
							<LazyPageFallback value={() => <PageLayout.Root />}>
								{props.children}
							</LazyPageFallback>
						</Show>
						<Show when={isLoading()}>
							<FullPageLoading />
						</Show>
					</main>
					<Show when={ready()}>
						<AgentPanel />
						<Show when={altGenerationOpened()}>
							<MediaAltGenerationModal />
						</Show>
						<Show when={generationOpened()}>
							<MediaGenerationModal />
						</Show>
						<ShortcutsModal />
						<ShortcutFeedback />
					</Show>
				</div>
			</AgentSessionProvider>
		</Show>
	);
};

export default NavigationShell;
