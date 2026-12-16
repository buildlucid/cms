import { useLocation, useNavigate } from "@solidjs/router";
import {
	type Component,
	createEffect,
	createMemo,
	Match,
	Switch,
} from "solid-js";
import AuthHeading from "@/components/AuthShell/parts/AuthHeading";
import AuthLoadError from "@/components/AuthShell/parts/AuthLoadError";
import AuthSkeleton from "@/components/AuthSkeleton/AuthSkeleton";
import MagicLinkCodeForm from "@/components/MagicLinkCodeForm/MagicLinkCodeForm";
import MagicLinkRequestForm from "@/components/MagicLinkRequestForm/MagicLinkRequestForm";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import api from "@/services/api";
import T from "@/translations";

/** History state that moves the page from the email step to the code step. */
export type MagicLinkPageState = {
	email?: string;
};

const MagicLinkPage: Component = () => {
	// ----------------------------------------
	// State & Hooks
	const location = useLocation<MagicLinkPageState>();
	const navigate = useNavigate();
	usePageTitle(() =>
		location.state?.email
			? T()("routes.auth.magic.link.code.title")
			: T()("routes.auth.magic.link.title"),
	);

	// ----------------------------------------
	// Queries
	const providers = api.auth.useGetProviders({
		displayErrorToast: false,
		queryParams: {},
	});
	//* pages with captcha forms wait for its settings, so the widget's space is there from the first paint
	const captchaSettings = api.captcha.useGetSettings();

	// ----------------------------------------
	// Memos
	const sentTo = createMemo(() => location.state?.email);
	const isReady = createMemo(
		() => providers.isSuccess && providers.data?.data.magicLink === true,
	);

	// ----------------------------------------
	// Effects
	createEffect(
		() =>
			providers.isSuccess && providers.data?.data.magicLink === false
				? `/admin/login${location.search}`
				: undefined,
		(redirect) => {
			if (redirect) navigate(redirect, { replace: true });
		},
	);

	// ----------------------------------------
	// Render
	return (
		<Switch>
			<Match when={providers.isLoading || captchaSettings.isPending}>
				<AuthSkeleton />
			</Match>
			<Match when={providers.isError}>
				<AuthLoadError onRetry={() => providers.refetch()} />
			</Match>
			<Match when={isReady() && sentTo()}>
				{(email) => (
					<>
						<AuthHeading title={T()("routes.auth.magic.link.code.title")}>
							{T()("routes.auth.magic.link.code.description")}{" "}
							<span class="font-medium text-subtitle break-words">
								{email()}
							</span>
							.
						</AuthHeading>
						<div class="mb-6 last:mb-0">
							<MagicLinkCodeForm email={email()} />
						</div>
					</>
				)}
			</Match>
			<Match when={isReady()}>
				<AuthHeading title={T()("routes.auth.magic.link.title")}>
					{T()("routes.auth.magic.link.description")}
				</AuthHeading>
				<div class="mb-6 last:mb-0">
					<MagicLinkRequestForm
						showBackToLogin={true}
						onSent={(email) => {
							navigate(`${location.pathname}${location.search}`, {
								state: { email } satisfies MagicLinkPageState,
							});
						}}
					/>
				</div>
			</Match>
		</Switch>
	);
};

export default MagicLinkPage;
