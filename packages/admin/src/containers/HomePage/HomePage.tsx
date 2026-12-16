import { TbOutlineAdjustmentsHorizontal, TbOutlineLock } from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	Match,
	Show,
	Switch,
} from "solid-js";
import Button from "@/components/Button/Button";
import ErrorState from "@/components/ErrorState/ErrorState";
import Link from "@/components/Link/Link";
import PageLayout from "@/components/PageLayout/PageLayout";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import { getGreeting } from "@/utils/greeting";
import { canUseAskView, getHomeView } from "@/utils/home-view";
import lazyPage, { LazyPageFallback } from "@/utils/lazy-page";
import HomeOverview from "./parts/HomeOverview";
import HomeViewSwitch from "./parts/HomeViewSwitch";

const AgentHome = lazyPage(() => import("@/components/AgentHome/AgentHome"));

/** Admin landing page with Ask for chat and Overview for customizable widgets. */
const HomePage: Component = () => {
	// ----------------------------------------
	// State & Hooks
	usePageTitle(() => T()("common.home"));
	const [editing, setEditing] = createSignal(false);
	let customize: HTMLButtonElement | undefined;

	// ----------------------------------------
	// Memos
	const hasAnyPermissions = createMemo(() => {
		const user = userStore.get.user;
		if (!user) return true;
		return user.superAdmin === true || (user.permissions?.length ?? 0) > 0;
	});
	const greeting = createMemo(getGreeting);
	const overview = createMemo(() => getHomeView() === "overview");

	// ----------------------------------------
	// Functions
	const finishEditing = () => {
		setEditing(false);
		requestAnimationFrame(() => customize?.focus());
	};

	// ----------------------------------------
	// Render
	return (
		<PageLayout.Root>
			<PageLayout.Body
				padding="md"
				class={overview() ? undefined : "blur-background"}
			>
				<div class="flex min-w-0 grow flex-col">
					{/* Keep the tabs mounted so switching views preserves keyboard focus. */}
					<header class="flex flex-wrap-reverse items-start gap-4 md:-mt-1">
						<Show when={overview()}>
							<div class="min-w-0">
								<h1 class="flex min-h-8 items-center wrap-anywhere text-pretty pointer-coarse:min-h-9">
									{editing() ? T()("home.customize.title") : greeting()}
								</h1>
								<Show when={editing()}>
									<p class="mt-0.5 max-w-prose text-sm text-pretty text-muted">
										{T()("home.customize.description")}
									</p>
								</Show>
							</div>
						</Show>
						<Show when={!editing() && hasAnyPermissions()}>
							<div class="ms-auto flex min-w-0 flex-wrap-reverse items-center justify-end gap-2">
								<Show when={overview()}>
									<Button
										variant="outline"
										size="sm"
										ref={customize}
										onClick={() => setEditing(true)}
									>
										<TbOutlineAdjustmentsHorizontal
											size={14}
											class="hidden sm:block"
										/>
										{T()("home.customize")}
									</Button>
								</Show>
								<Show when={canUseAskView()}>
									<HomeViewSwitch />
								</Show>
							</div>
						</Show>
					</header>
					<Switch>
						<Match when={!overview()}>
							<LazyPageFallback value={() => null}>
								<AgentHome />
							</LazyPageFallback>
						</Match>
						<Match when={overview()}>
							<div class="mt-4 flex grow flex-col md:mt-5">
								<Show
									when={hasAnyPermissions()}
									fallback={
										<div class="flex flex-1 items-center justify-center">
											<ErrorState
												icon={<TbOutlineLock />}
												title={T()("home.no.access.title")}
												description={T()("home.no.access.description")}
												actions={
													<Link
														variant="primary"
														size="sm"
														href="/admin/account"
													>
														{T()("home.no.access.account")}
													</Link>
												}
											/>
										</div>
									}
								>
									<HomeOverview editing={editing()} onFinish={finishEditing} />
								</Show>
							</div>
						</Match>
					</Switch>
				</div>
			</PageLayout.Body>
		</PageLayout.Root>
	);
};

export default HomePage;
