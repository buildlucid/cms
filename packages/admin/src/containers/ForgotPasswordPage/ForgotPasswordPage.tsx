import { useNavigate } from "@solidjs/router";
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
import ForgotPasswordForm from "@/components/ForgotPasswordForm/ForgotPasswordForm";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import api from "@/services/api";
import T from "@/translations";

const ForgotPasswordPage: Component = () => {
	// ----------------------------------------
	// State & Hooks
	usePageTitle(() => T()("routes.auth.forgot.password.title"));
	const navigate = useNavigate();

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
	const isLoading = createMemo(
		() => providers.isLoading || captchaSettings.isPending,
	);
	const isError = createMemo(() => providers.isError);
	const isSuccess = createMemo(() => providers.isSuccess);

	// ----------------------------------------
	// Effects
	createEffect(
		() => providers.isSuccess && providers.data?.data.disablePassword === true,
		(disabled) => {
			if (disabled) navigate("/admin/login");
		},
	);

	// ----------------------------------------
	// Render
	return (
		<Switch>
			<Match when={isLoading()}>
				<AuthSkeleton />
			</Match>
			<Match when={isError()}>
				<AuthLoadError onRetry={() => providers.refetch()} />
			</Match>
			<Match
				when={isSuccess() && providers.data?.data.disablePassword === false}
			>
				<AuthHeading title={T()("routes.auth.forgot.password.title")}>
					{T()("routes.auth.forgot.password.description")}
				</AuthHeading>
				<div class="mb-6 last:mb-0">
					<ForgotPasswordForm showBackToLogin={true} />
				</div>
			</Match>
		</Switch>
	);
};

export default ForgotPasswordPage;
