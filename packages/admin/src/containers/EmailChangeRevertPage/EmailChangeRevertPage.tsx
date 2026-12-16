import { useLocation } from "@solidjs/router";
import { TbOutlineMailX } from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	Match,
	Switch,
} from "solid-js";
import AuthHeading from "@/components/AuthShell/parts/AuthHeading";
import AuthLoadError from "@/components/AuthShell/parts/AuthLoadError";
import AuthSkeleton from "@/components/AuthSkeleton/AuthSkeleton";
import Button from "@/components/Button/Button";
import ErrorState from "@/components/ErrorState/ErrorState";
import Link from "@/components/Link/Link";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import api from "@/services/api";
import T from "@/translations";
import { isInvalidLinkError } from "@/utils/error-handling";

const EmailChangeRevertPage: Component = () => {
	// ---------------------------------------
	// State & Hooks
	usePageTitle(() => T()("routes.auth.email.change.revert.title"));
	const location = useLocation();
	const [completed, setCompleted] = createSignal(false);

	// ---------------------------------------
	// Memos
	const token = createMemo(() => {
		const urlParams = new URLSearchParams(location.search);
		return urlParams.get("token");
	});

	// ---------------------------------------
	// Queries & Mutations
	const checkToken = api.account.useVerifyEmailChangeRevert({
		queryParams: {
			location: {
				get token() {
					return token() ?? "";
				},
			},
		},
		enabled: () => token() !== null,
	});
	const revertEmailChange = api.account.useRevertEmailChange({
		onSuccess: () => {
			setCompleted(true);
		},
	});

	// ---------------------------------------
	// Memos
	const isInvalid = createMemo(() => token() === null || checkToken.isError);

	// ---------------------------------------
	// Render
	return (
		<Switch>
			<Match when={token() !== null && checkToken.isLoading}>
				<AuthSkeleton fields={0} />
			</Match>
			<Match when={checkToken.isError && !isInvalidLinkError(checkToken.error)}>
				<AuthLoadError onRetry={() => checkToken.refetch()} />
			</Match>
			<Match when={isInvalid()}>
				<ErrorState
					headingLevel={1}
					icon={<TbOutlineMailX />}
					title={T()("auth.email.change.token.invalid.title")}
					description={T()("auth.email.change.token.invalid.description")}
					actions={
						<Link variant="primary" size="sm" href="/admin/login">
							{T()("common.back.to.login")}
						</Link>
					}
				/>
			</Match>
			<Match when={completed()}>
				<div class="text-center max-w-sm mx-auto">
					<AuthHeading title={T()("routes.auth.email.change.reverted.title")}>
						{T()("routes.auth.email.change.reverted.description")}
					</AuthHeading>
					<Link variant="primary" size="md" href="/admin/login">
						{T()("common.back.to.login")}
					</Link>
				</div>
			</Match>
			<Match when={checkToken.isSuccess}>
				<div class="text-center max-w-sm mx-auto">
					<AuthHeading title={T()("routes.auth.email.change.revert.title")}>
						{T()("routes.auth.email.change.revert.description")}
					</AuthHeading>
					<div class="flex justify-center">
						<Button
							variant="danger"
							size="md"
							type="button"
							loading={revertEmailChange.action.isPending}
							onClick={() => {
								const validToken = token();
								if (!validToken) return;
								revertEmailChange.action.mutate({
									token: validToken,
								});
							}}
						>
							{T()("auth.email.change.cancel.or.revert.action")}
						</Button>
					</div>
				</div>
			</Match>
		</Switch>
	);
};

export default EmailChangeRevertPage;
