import { useParams } from "@solidjs/router";
import classNames from "classnames";
import {
	TbOutlineCheck,
	TbOutlineChevronDown,
	TbOutlineShieldHalf,
} from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	For,
	Match,
	Show,
	Switch,
} from "solid-js";
import Alert from "@/components/Alert/Alert";
import AuthLoadError from "@/components/AuthShell/parts/AuthLoadError";
import Button from "@/components/Button/Button";
import ErrorState from "@/components/ErrorState/ErrorState";
import IconContainer from "@/components/IconContainer/IconContainer";
import Pill from "@/components/Pill/Pill";
import RadioCards from "@/components/RadioCards/RadioCards";
import Skeleton from "@/components/Skeleton/Skeleton";
import ThemeLogoIcon from "@/components/ThemeLogoIcon/ThemeLogoIcon";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import api from "@/services/api";
import T, { translateAdminCopy } from "@/translations";
import { LucidError, isInvalidLinkError } from "@/utils/error-handling";
import mediaUrl from "@/utils/media-url";

const OAuthConsentPage: Component = () => {
	// ----------------------------------------
	// State & Hooks
	usePageTitle(() => T()("oauth.consent.title"));
	const params = useParams<{ requestId: string }>();
	const [unavailableScopesOpen, setUnavailableScopesOpen] = createSignal(false);

	// ----------------------------------------
	// Queries
	const request = api.oauthConnections.useGetAuthorizationRequest({
		requestId: () => params.requestId,
	});

	// ----------------------------------------
	// Mutations
	const complete = api.oauthConnections.useCompleteAuthorization();

	// ----------------------------------------
	// Memos
	//* holds the chosen principal, and falls back to the user when the client can't connect as the system
	const [principalType, setPrincipalType] = createSignal<"user" | "system">(
		(current = "user") =>
			request.isSuccess && !request.data.data.canConnectAsSystem
				? "user"
				: current,
	);
	const clientHostname = createMemo(() => {
		const authorization = request.data?.data;
		if (!authorization) return "";
		//* Use the client ID's origin; metadata can claim any website.
		if (URL.canParse(authorization.clientId)) {
			return new URL(authorization.clientId).hostname;
		}
		if (authorization.clientUri && URL.canParse(authorization.clientUri)) {
			return new URL(authorization.clientUri).hostname;
		}
		return authorization.clientName;
	});
	const usesMetadataClientId = createMemo(() => {
		const clientId = request.data?.data.clientId;
		return clientId ? URL.canParse(clientId) : false;
	});
	const effectiveScopes = createMemo(() => {
		const authorization = request.data?.data;
		if (!authorization) return [];
		return principalType() === "system"
			? authorization.systemScopes
			: authorization.userScopes;
	});
	const effectiveScopeSet = createMemo(
		() => new Set<string>(effectiveScopes()),
	);
	const scopeGroups = createMemo(
		() =>
			request.data?.data.scopeGroups
				.map((group) => ({
					...group,
					scopes: group.scopes.filter((scope) =>
						effectiveScopeSet().has(scope.key),
					),
				}))
				.filter((group) => group.scopes.length > 0) ?? [],
	);
	const unavailableScopes = createMemo(() => {
		const authorization = request.data?.data;
		if (!authorization) return [];

		const grantedScopes = new Set<string>(effectiveScopes());
		return authorization.scopes.filter((scope) => !grantedScopes.has(scope));
	});
	const canAllow = createMemo(
		() =>
			effectiveScopes().length > 0 &&
			!request.isFetching &&
			!complete.action.isPending,
	);
	const requestErrorCode = createMemo(() =>
		request.error instanceof LucidError
			? request.error.errorRes.code
			: undefined,
	);
	const invalidScopeRequest = createMemo(
		() => requestErrorCode() === "invalid_scope",
	);

	// ----------------------------------------
	// Functions
	const denyAuthorization = () => {
		complete.action.mutate({
			requestId: params.requestId,
			body: { decision: "deny" },
		});
	};
	const allowAuthorization = () => {
		complete.action.mutate({
			requestId: params.requestId,
			body: {
				decision: "allow",
				principalType: principalType(),
			},
		});
	};

	// ----------------------------------------
	// Render
	return (
		<Switch>
			{/* Loading */}
			<Match when={request.isLoading}>
				<Skeleton class="mx-auto w-full max-w-160">
					<span class="skeleton mx-auto mb-2 block h-5 w-48" />
					<span class="skeleton mx-auto mb-5 block h-3 w-72 max-w-full" />
					<div class="overflow-hidden rounded-xl border border-border bg-card">
						<div class="h-20 border-b border-border p-4">
							<span class="skeleton block h-full" />
						</div>
						<div class="grid gap-3 border-b border-border p-4 sm:grid-cols-2">
							<span class="skeleton block h-24" />
							<span class="skeleton block h-24" />
						</div>
						<div class="h-32 border-b border-border p-4">
							<span class="skeleton block h-full" />
						</div>
						<div class="h-16 bg-input/25" />
					</div>
				</Skeleton>
			</Match>

			{/* Invalid, expired or completed request */}
			<Match when={request.isError && !isInvalidLinkError(request.error)}>
				<AuthLoadError onRetry={() => request.refetch()} />
			</Match>
			<Match when={request.isError}>
				<ErrorState
					headingLevel={1}
					title={
						invalidScopeRequest()
							? T()("oauth.consent.error.scopes.title")
							: T()("oauth.consent.error.title")
					}
					description={
						invalidScopeRequest()
							? T()("oauth.consent.error.scopes.description")
							: T()("oauth.consent.error.description")
					}
					actions={
						<p class="max-w-sm text-sm">
							{T()("oauth.consent.error.next.step")}
						</p>
					}
				/>
			</Match>

			{/* Consent request */}
			<Match when={request.data?.data}>
				{(authorization) => (
					<div class="mx-auto w-full max-w-160">
						<header class="mb-6 text-center">
							<div class="mb-2.5 flex items-center justify-center">
								<IconContainer theme="default">
									<ThemeLogoIcon alt="" class="size-5" />
								</IconContainer>
								<Show when={authorization().clientLogo}>
									{(logo) => (
										<>
											<span class="h-px w-7 bg-border" aria-hidden="true" />
											<IconContainer theme="logo">
												<img
													src={mediaUrl(logo(), "thumbnail-small")}
													alt={T()("oauth.consent.client.logo.alt", {
														name: authorization().clientName,
													})}
													class="size-full object-contain p-1"
												/>
											</IconContainer>
										</>
									)}
								</Show>
							</div>
							<h1 class="mx-auto max-w-lg text-lg text-balance wrap-anywhere sm:text-xl">
								{T()("oauth.consent.application.request", {
									name: authorization().clientName,
								})}
							</h1>
						</header>

						<div class="overflow-hidden rounded-xl border border-border bg-card shadow-raised wrap-anywhere">
							{/* Application identity */}
							<section class="border-b border-border p-4">
								<div class="flex items-start justify-between gap-3">
									<div class="min-w-0">
										<h2 class="text-sm font-semibold">
											{authorization().clientName}
										</h2>
										<p class="mt-0.5 text-xs">
											{usesMetadataClientId()
												? T()("oauth.consent.verified.by", {
														hostname: clientHostname(),
													})
												: T()("oauth.consent.registered.application")}
										</p>
									</div>
									<Pill variant="outline" class="shrink-0">
										{T()(
											effectiveScopes().length === 1
												? "oauth.connections.permission.count"
												: "oauth.connections.permissions.count",
											{ count: effectiveScopes().length },
										)}
									</Pill>
								</div>
							</section>

							{/* Connection identity */}
							<section class="border-b border-border p-4">
								<div class="mb-3">
									<h2
										id="oauth-identity-title"
										class="mb-0.5 text-sm font-semibold"
									>
										{T()("oauth.consent.principal.title")}
									</h2>
									<p class="text-xs">
										{T()("oauth.consent.principal.description")}
									</p>
								</div>
								<RadioCards<"user" | "system">
									id="oauth-identity"
									aria-labelledby="oauth-identity-title"
									value={principalType()}
									onChange={setPrincipalType}
									columns={authorization().canConnectAsSystem ? 2 : 1}
									options={[
										{
											value: "user",
											label: T()("oauth.consent.connect.as.me"),
											description: T()(
												"oauth.consent.connect.as.me.description",
											),
										},
										...(authorization().canConnectAsSystem
											? [
													{
														value: "system" as const,
														label: T()("oauth.consent.connect.as.system"),
														description: T()(
															"oauth.consent.connect.as.system.description",
														),
													},
												]
											: []),
									]}
								/>
								<Alert
									class="mt-3"
									variant={principalType() === "system" ? "warning" : "info"}
								>
									{principalType() === "system"
										? T()("oauth.consent.system.warning")
										: T()("oauth.consent.user.notice")}
								</Alert>
							</section>

							{/* Permissions */}
							<section class="border-b border-border p-4">
								<div class="mb-3">
									<h2 class="text-sm font-semibold">
										{T()("oauth.consent.scopes.title")}
									</h2>
									<p class="mt-0.5 text-xs">
										{T()("oauth.consent.scopes.description", {
											count: effectiveScopes().length,
										})}
									</p>
								</div>
								<Show when={unavailableScopes().length > 0}>
									<Alert class="mb-3" variant="warning">
										<button
											type="button"
											class="flex min-h-6 w-full items-start justify-between gap-2 rounded-sm text-start hover:text-title focus-ring"
											aria-expanded={unavailableScopesOpen() ? "true" : "false"}
											aria-controls={
												unavailableScopesOpen()
													? "unavailable-oauth-scopes"
													: undefined
											}
											onClick={() =>
												setUnavailableScopesOpen(!unavailableScopesOpen())
											}
										>
											<span class="text-xs">
												{T()(
													unavailableScopes().length === 1
														? "oauth.consent.scopes.reduced"
														: "oauth.consent.scopes.reduced.multiple",
													{
														count: unavailableScopes().length,
													},
												)}
											</span>
											<TbOutlineChevronDown
												class={classNames(
													"mt-1 size-2 shrink-0 text-warning-low-foreground",
													{ "rotate-180": unavailableScopesOpen() },
												)}
											/>
										</button>
										<Show when={unavailableScopesOpen()}>
											<ul
												id="unavailable-oauth-scopes"
												class="mt-2 flex flex-wrap gap-x-1.5 gap-y-0 rounded-md border border-border bg-background px-2 py-1"
											>
												<For each={unavailableScopes()}>
													{(scope) => (
														<li class="min-w-0">
															<code class="font-mono text-xs text-subtitle wrap-anywhere">
																{scope}
															</code>
														</li>
													)}
												</For>
											</ul>
										</Show>
									</Alert>
								</Show>

								<div class="rounded-md border border-border">
									<For each={scopeGroups()}>
										{(group) => (
											<div class="border-b border-border p-3 last:border-b-0">
												<h3 class="mb-2 text-ui font-semibold text-title">
													{translateAdminCopy(group.details.label)}
												</h3>
												<ul class="space-y-1.5">
													<For each={group.scopes}>
														{(scope) => (
															<li class="flex items-center gap-2">
																<span class="grid size-3.5 shrink-0 place-items-center rounded-full bg-primary-low text-primary-low-foreground">
																	<TbOutlineCheck class="size-2" />
																</span>
																<span class="min-w-0">
																	<strong class="block text-ui font-medium leading-4 text-subtitle">
																		{translateAdminCopy(scope.details.label)}
																	</strong>
																	<Show when={scope.details.description}>
																		{(description) => (
																			<span class="block text-xs text-body">
																				{translateAdminCopy(description())}
																			</span>
																		)}
																	</Show>
																</span>
															</li>
														)}
													</For>
												</ul>
											</div>
										)}
									</For>
									<Show when={effectiveScopes().length === 0}>
										<p class="m-0 px-3 py-5 text-center text-xs">
											{T()("oauth.consent.scopes.none")}
										</p>
									</Show>
								</div>
							</section>

							{/* Actions */}
							<footer class="flex flex-col gap-4 bg-input/20 p-4 lg:flex-row lg:items-center lg:justify-between">
								<div class="flex max-w-xs items-start gap-2">
									<TbOutlineShieldHalf class="mt-0.5 size-3 shrink-0 text-muted" />
									<p class="m-0 text-xs text-muted">
										{T()("oauth.consent.security.notice", {
											hostname: clientHostname(),
										})}
									</p>
								</div>
								<div class="flex shrink-0 flex-wrap items-center justify-start gap-2 lg:justify-end">
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={complete.action.isPending}
										onClick={denyAuthorization}
									>
										{T()("common.cancel")}
									</Button>
									<Button
										type="button"
										variant="primary"
										size="sm"
										loading={complete.action.isPending}
										disabled={!canAllow()}
										onClick={allowAuthorization}
									>
										{T()("oauth.consent.allow.action")}
									</Button>
								</div>
							</footer>
						</div>

						<Show when={complete.action.isError}>
							<Alert class="mt-3" variant="danger">
								{complete.errors()?.message ?? T()("errors.generic.message")}
							</Alert>
						</Show>
					</div>
				)}
			</Match>
		</Switch>
	);
};

export default OAuthConsentPage;
