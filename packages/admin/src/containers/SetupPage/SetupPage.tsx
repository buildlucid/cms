import { useLocation, useNavigate } from "@solidjs/router";
import { TbOutlineLink, TbOutlineLinkOff } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	Match,
	Switch,
} from "solid-js";
import AuthHeading from "@/components/AuthShell/parts/AuthHeading";
import AuthLoadError from "@/components/AuthShell/parts/AuthLoadError";
import AuthSkeleton from "@/components/AuthSkeleton/AuthSkeleton";
import EmptyState from "@/components/EmptyState/EmptyState";
import ErrorState from "@/components/ErrorState/ErrorState";
import Link from "@/components/Link/Link";
import SetupForm from "@/components/SetupForm/SetupForm";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import useSetupRequired from "@/services/api/auth/useSetupRequired";
import useGetCaptchaSettings from "@/services/api/captcha/useGetSettings";
import T from "@/translations";

/** Creates the first account. It needs the token from the setup link the server prints while no account exists. */
const SetupPage: Component = () => {
	// ----------------------------------------
	// State & Hooks
	usePageTitle(() => T()("routes.auth.setup.page.title"));
	const location = useLocation();
	const navigate = useNavigate();
	const [tokenError, setTokenError] = createSignal<string>();

	// ----------------------------------------
	// Queries
	const setupRequired = useSetupRequired({
		queryParams: {},
	});
	//* pages with captcha forms wait for its settings, so the widget's space is there from the first paint
	const captchaSettings = useGetCaptchaSettings();

	// ----------------------------------------
	// Memos
	const token = createMemo(() =>
		new URLSearchParams(location.search).get("token"),
	);
	const isRequired = createMemo(
		() => setupRequired.isSuccess && setupRequired.data.data.setupRequired,
	);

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
			<Match when={isRequired() && tokenError()}>
				{(message) => (
					<ErrorState
						headingLevel={1}
						icon={<TbOutlineLinkOff />}
						title={T()("auth.setup.link.invalid.title")}
						description={`${message()} ${T()("auth.setup.link.invalid.description")}`}
					/>
				)}
			</Match>
			<Match when={isRequired() && token()}>
				{(token) => (
					<>
						<AuthHeading title={T()("routes.auth.setup.title")}>
							{T()("routes.auth.setup.description")}
						</AuthHeading>
						<SetupForm
							token={token()}
							onError={(error) => {
								if (error?.status === 401) setTokenError(error.message);
							}}
						/>
					</>
				)}
			</Match>
			<Match when={isRequired()}>
				<EmptyState
					headingLevel={1}
					icon={<TbOutlineLink />}
					title={T()("auth.setup.link.needed.title")}
					description={T()("auth.setup.link.needed.description")}
				/>
			</Match>
		</Switch>
	);
};

export default SetupPage;
