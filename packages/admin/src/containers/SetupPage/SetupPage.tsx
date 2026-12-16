import { useNavigate } from "@solidjs/router";
import { type Component, createEffect, Match, Switch } from "solid-js";
import AuthHeading from "@/components/AuthShell/parts/AuthHeading";
import AuthLoadError from "@/components/AuthShell/parts/AuthLoadError";
import AuthSkeleton from "@/components/AuthSkeleton/AuthSkeleton";
import Link from "@/components/Link/Link";
import SetupForm from "@/components/SetupForm/SetupForm";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import useSetupRequired from "@/services/api/auth/useSetupRequired";
import useGetCaptchaSettings from "@/services/api/captcha/useGetSettings";
import T from "@/translations";

const SetupPage: Component = () => {
	// ----------------------------------------
	// State & Hooks
	usePageTitle(() => T()("routes.auth.setup.page.title"));
	const navigate = useNavigate();

	// ----------------------------------------
	// Queries
	const setupRequired = useSetupRequired({
		queryParams: {},
	});
	//* pages with captcha forms wait for its settings, so the widget's space is there from the first paint
	const captchaSettings = useGetCaptchaSettings();

	// ----------------------------------------
	// Effects
	createEffect(
		() => setupRequired.isSuccess && !setupRequired.data.data.setupRequired,
		(complete) => {
			if (complete) navigate("/admin/login");
		},
	);

	// ----------------------------------------
	// Render
	return (
		<Switch>
			<Match when={setupRequired.isLoading || captchaSettings.isPending}>
				<AuthSkeleton fields={6} />
			</Match>
			<Match when={setupRequired.isError}>
				<AuthLoadError onRetry={() => setupRequired.refetch()}>
					<Link variant="outline" size="sm" href="/admin/login">
						{T()("common.back.to.login")}
					</Link>
				</AuthLoadError>
			</Match>
			<Match
				when={setupRequired.isSuccess && setupRequired.data.data.setupRequired}
			>
				<AuthHeading title={T()("routes.auth.setup.title")}>
					{T()("routes.auth.setup.description")}
				</AuthHeading>

				<SetupForm />
			</Match>
		</Switch>
	);
};

export default SetupPage;
