import classNames from "classnames";
import {
	createEffect,
	createSignal,
	type ParentComponent,
	Repeat,
	Show,
	untrack,
} from "solid-js";
import FullPageLoading from "@/components/FullPageLoading/FullPageLoading";
import ReauthenticateModal from "@/components/ReauthenticateModal/ReauthenticateModal";
import UpdatePasswordModal from "@/components/UpdatePasswordModal/UpdatePasswordModal";
import useGetAuthenticatedUser from "@/services/api/account/useGetAuthenticatedUser";
import navigationStore from "@/store/navigationStore/navigationStore";
import userPreferencesStore from "@/store/userPreferencesStore/userPreferencesStore";
import {
	getLocale,
	getReady,
	initAdminTranslations,
	setLocale,
} from "@/translations";

/** Checks the session before mounting protected layouts and route components. */
const AuthenticatedRoutes: ParentComponent = (props) => {
	// ----------------------------------
	// State & Hooks
	const [translationsInitialized, setTranslationsInitialized] = createSignal(
		untrack(getReady),
	);
	const [forcedPasswordModalOpen, setForcedPasswordModalOpen] =
		createSignal(false);

	// ----------------------------------
	// Queries
	const authenticatedUser = useGetAuthenticatedUser({
		queryParams: {},
	});

	// ----------------------------------
	// Effects
	createEffect(
		() =>
			[
				authenticatedUser.isSuccess
					? authenticatedUser.data.data.triggerPasswordReset === true
					: undefined,
				translationsInitialized(),
			] as const,
		([passwordReset, initialized]) => {
			if (passwordReset === undefined) return;
			setForcedPasswordModalOpen(passwordReset);
			if (!initialized) {
				void initAdminTranslations(
					untrack(userPreferencesStore.getInterfaceLocale),
				).finally(() => setTranslationsInitialized(true));
			}
		},
	);
	createEffect(
		() =>
			[
				userPreferencesStore.getInterfaceLocale(),
				translationsInitialized(),
			] as const,
		([locale, initialized]) => {
			if (!locale || !initialized) return;
			if (locale !== untrack(getLocale)) setLocale(locale);
		},
	);

	// ----------------------------------
	// Render
	return (
		<Show
			when={authenticatedUser.isSuccess && translationsInitialized()}
			fallback={
				//* sketches the navigation shell. Translations may not be ready, so FullPageLoading carries the only label
				<div class="grid min-h-screen grid-cols-1 md:grid-cols-main-layout">
					<aside
						class={classNames(
							"hidden flex-col gap-1 bg-sidebar pt-6 md:flex",
							navigationStore.collapsed() ? "w-rail px-2.5" : "w-sidebar px-4",
						)}
						aria-hidden="true"
					>
						<span class="skeleton block h-8 w-full max-w-24" />
						<span class="skeleton mt-4 mb-6 block h-9 w-full" />
						<Repeat count={6}>
							{() => <span class="skeleton block h-8 w-full" />}
						</Repeat>
					</aside>
					<main class="relative min-h-screen md:mt-4 md:min-h-0 md:pe-4">
						<FullPageLoading />
					</main>
				</div>
			}
		>
			<Show when={!authenticatedUser.data?.data.triggerPasswordReset}>
				{props.children}
				<ReauthenticateModal />
			</Show>
			<UpdatePasswordModal
				state={{
					open: forcedPasswordModalOpen(),
					setOpen: setForcedPasswordModalOpen,
				}}
				options={{ forced: true }}
			/>
		</Show>
	);
};

export default AuthenticatedRoutes;
