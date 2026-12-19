import {
	QueryCache,
	QueryClient,
	QueryClientProvider,
} from "@tanstack/solid-query";
import { type Component, createEffect, onSettled, untrack } from "solid-js";
import ToastRegion from "@/components/CustomToast/ToastRegion";
import { EntityDrawersContext } from "@/components/FilterPanel/EntityDrawersContext";
import Router from "@/Router";
import T, { getLocale, getReady, initAdminTranslations } from "@/translations";
import lazyPage from "@/utils/lazy-page";
import spawnToast from "@/utils/spawn-toast";
import { LucidError } from "./utils/error-handling";

const DocumentSelectDrawer = lazyPage(
	() => import("@/components/DocumentSelectDrawer/DocumentSelectDrawer"),
);
const MediaSelectDrawer = lazyPage(
	() => import("@/components/MediaSelectDrawer/MediaSelectDrawer"),
);
const UserSelectDrawer = lazyPage(
	() => import("@/components/UserSelectDrawer/UserSelectDrawer"),
);

const App: Component = () => {
	const failedRefreshes = new Set<string>();
	const queryClient = new QueryClient({
		queryCache: new QueryCache({
			onError: (error, query) => {
				if (query.state.data === undefined) return;
				if (failedRefreshes.has(query.queryHash)) return;
				if (error instanceof DOMException && error.name === "AbortError") {
					return;
				}
				if (
					error instanceof LucidError &&
					(error.toasted || error.errorRes.status === 401)
				) {
					return;
				}

				failedRefreshes.add(query.queryHash);
				spawnToast({
					title: T()("states.refresh.failed.title"),
					message: T()("states.refresh.failed.message"),
					status: "error",
				});
			},
			onSuccess: (_data, query) => {
				failedRefreshes.delete(query.queryHash);
			},
		}),
		defaultOptions: {
			queries: {
				retry: (failureCount, error) => {
					if (failureCount >= 2) return false;
					if (
						error instanceof LucidError &&
						error.errorRes.status >= 400 &&
						error.errorRes.status < 500
					) {
						return false;
					}
					return !(
						error instanceof DOMException && error.name === "AbortError"
					);
				},
			},
		},
	});

	// ---------------------------------
	// Effects
	onSettled(() => {
		void initAdminTranslations();
	});

	createEffect(
		getLocale,
		() => {
			if (!untrack(getReady)) return;
			void queryClient.invalidateQueries();
		},
		{ defer: true },
	);

	// ---------------------------------
	// Render
	return (
		<QueryClientProvider client={queryClient}>
			<EntityDrawersContext
				value={{ DocumentSelectDrawer, MediaSelectDrawer, UserSelectDrawer }}
			>
				<ToastRegion />
				<Router />
			</EntityDrawersContext>
		</QueryClientProvider>
	);
};

export default App;
