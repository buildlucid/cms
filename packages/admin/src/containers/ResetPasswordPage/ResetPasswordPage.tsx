import { useLocation, useNavigate } from "@solidjs/router";
import { TbOutlineKeyOff } from "solid-icons/tb";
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
import ErrorState from "@/components/ErrorState/ErrorState";
import Link from "@/components/Link/Link";
import ResetPasswordForm from "@/components/ResetPasswordForm/ResetPasswordForm";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import api from "@/services/api";
import T from "@/translations";
import { isInvalidLinkError } from "@/utils/error-handling";

const ResetPasswordPage: Component = () => {
	// ----------------------------------------
	// State
	usePageTitle(() => T()("routes.auth.reset.password.title"));
	const location = useLocation();
	const navigate = useNavigate();

	// get token from url
	const token = createMemo(() =>
		new URLSearchParams(location.search).get("token"),
	);

	// ----------------------------------------
	// Queries / Mutations
	const providers = api.auth.useGetProviders({
		displayErrorToast: false,
		queryParams: {},
	});
	//* pages with captcha forms wait for its settings, so the widget's space is there from the first paint
	const captchaSettings = api.captcha.useGetSettings();
	const checkToken = api.account.useVerifyResetToken({
		queryParams: {
			location: {
				get token() {
					return token() ?? "";
				},
			},
		},
		enabled: () => token() !== null,
	});

	// ----------------------------------------
	// Memos
	const isLoading = createMemo(
		() =>
			providers.isLoading || checkToken.isLoading || captchaSettings.isPending,
	);
	const isError = createMemo(() => providers.isError || checkToken.isError);

	// ----------------------------------------
	// Effects
	createEffect(
		() =>
			!token() ||
			(providers.isSuccess && providers.data?.data.disablePassword === true),
		(leave) => {
			if (leave) navigate("/admin/login");
		},
	);

	// ----------------------------------------
	// Render
	return (
		<Switch>
			<Match when={isLoading()}>
				<AuthSkeleton fields={2} />
			</Match>
			<Match
				when={
					providers.isLoadingError ||
					(checkToken.isError && !isInvalidLinkError(checkToken.error))
				}
			>
				<AuthLoadError
					onRetry={() => {
						if (providers.isLoadingError) void providers.refetch();
						if (checkToken.isError) void checkToken.refetch();
					}}
				/>
			</Match>
			<Match when={isError()}>
				<ErrorState
					headingLevel={1}
					icon={<TbOutlineKeyOff />}
					title={T()("auth.tokens.invalid.title")}
					description={T()("auth.tokens.invalid.description")}
					actions={
						<>
							<Link variant="primary" size="sm" href="/admin/forgot-password">
								{T()("auth.tokens.request.new")}
							</Link>
							<Link variant="outline" size="sm" href="/admin/login">
								{T()("common.back.to.login")}
							</Link>
						</>
					}
				/>
			</Match>
			<Match
				when={
					checkToken.isSuccess &&
					providers.isSuccess &&
					providers.data?.data.disablePassword === false
				}
			>
				<AuthHeading title={T()("routes.auth.reset.password.title")}>
					{T()("routes.auth.reset.password.description")}
				</AuthHeading>
				<div class="mb-6 last:mb-0">
					<ResetPasswordForm token={token() as string} />
				</div>
			</Match>
		</Switch>
	);
};

export default ResetPasswordPage;
