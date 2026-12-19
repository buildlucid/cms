import { useParams } from "@solidjs/router";
import {
	TbOutlineClockX,
	TbOutlineDownload,
	TbOutlineLinkOff,
	TbOutlineShare,
} from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	Match,
	Show,
	Switch,
} from "solid-js";
import AuthHeading from "@/components/AuthShell/parts/AuthHeading";
import AuthLoadError from "@/components/AuthShell/parts/AuthLoadError";
import Button from "@/components/Button/Button";
import CaptchaWidget from "@/components/CaptchaWidget/CaptchaWidget";
import DetailsList from "@/components/DetailsList/DetailsList";
import ErrorState from "@/components/ErrorState/ErrorState";
import { Form } from "@/components/Form/Form";
import { InsetLabelInput } from "@/components/InsetLabelInput/InsetLabelInput";
import ShareLinkModal from "@/components/ShareLinkModal/ShareLinkModal";
import Skeleton from "@/components/Skeleton/Skeleton";
import { useCaptcha } from "@/hooks/useCaptcha/useCaptcha";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import api from "@/services/api";
import T from "@/translations";
import dateHelpers from "@/utils/date-helpers";
import { LucidError, isInvalidLinkError } from "@/utils/error-handling";
import helpers from "@/utils/helpers";
import SharedMediaPreview from "./parts/SharedMediaPreview";

const MediaSharePage: Component = () => {
	// --------------------------------------------
	// State & Hooks
	const params = useParams<{ token: string }>();
	const captcha = useCaptcha("sharePassword");
	const [password, setPassword] = createSignal("");
	const [shareOpen, setShareOpen] = createSignal(false);
	const pageUrl = `${window.location.origin}${window.location.pathname}`;

	const token = createMemo(() => params.token);

	// --------------------------------------------
	// Queries & Mutations
	const shareAccess = api.share.useGetAccess({
		queryParams: {
			location: {
				token,
			},
		},
		enabled: () => token() !== undefined,
	});
	const authorizeShare = api.share.useAuthorize();
	const requestDownload = api.share.useRequestDownload();

	// --------------------------------------------
	// Memos
	const accessData = createMemo(() => shareAccess.data?.data);
	const accessError = createMemo(() => {
		const error = shareAccess.error;
		if (error instanceof LucidError) return error.errorRes;
		return undefined;
	});
	const grantedAccess = createMemo(() => {
		const access = accessData();
		if (!access || access.passwordRequired) return undefined;
		return access;
	});
	const title = createMemo(() => {
		const access = grantedAccess();
		if (!access) return T()("media.share.route.page.title");
		return (
			access.name?.trim() || T()(`media.share.route.title.${access.media.type}`)
		);
	});
	const isExpired = createMemo(() => {
		if (accessError()?.status === 410) return true;
		return grantedAccess()?.hasExpired === true;
	});
	const formattedExpiresAt = createMemo(() => {
		const expiresAt = grantedAccess()?.expiresAt;
		if (!expiresAt) return T()("media.share.route.expiry.none");
		return (
			dateHelpers.formatFullDate(expiresAt) ||
			T()("media.share.route.expiry.none")
		);
	});

	// --------------------------------------------
	// Effects
	usePageTitle(title);

	// --------------------------------------------
	// Render
	return (
		<Switch>
			<Match when={shareAccess.isLoading}>
				<Skeleton class="w-full max-w-lg mx-auto space-y-3">
					<span class="skeleton block h-64 w-full" />
					<span class="skeleton block h-48 w-full" />
				</Skeleton>
			</Match>
			<Match when={isExpired()}>
				<ErrorState
					headingLevel={1}
					icon={<TbOutlineClockX />}
					title={T()("media.share.links.expired.title")}
					description={T()("media.share.links.expired.message")}
				/>
			</Match>
			<Match
				when={shareAccess.isError && !isInvalidLinkError(shareAccess.error)}
			>
				<AuthLoadError onRetry={() => shareAccess.refetch()} />
			</Match>
			<Match when={shareAccess.isError}>
				<ErrorState
					headingLevel={1}
					icon={<TbOutlineLinkOff />}
					title={T()("media.share.route.error.title")}
					description={T()("media.share.route.error.description")}
				/>
			</Match>
			<Match when={grantedAccess()}>
				{(file) => (
					<div class="mx-auto w-full max-w-lg space-y-3">
						<SharedMediaPreview media={file().media} title={title()} />
						<div class="space-y-4 rounded-md border border-border bg-card p-4">
							<div>
								<h1 class="text-lg wrap-anywhere">{title()}</h1>
								<Show when={file().description}>
									<p class="mt-1 text-sm wrap-anywhere">{file().description}</p>
								</Show>
							</div>
							<DetailsList
								layout="columns"
								padding="sm"
								items={[
									{
										label: T()("common.file.size"),
										value: helpers.bytesToSize(file().media.fileSize),
									},
									{
										label: T()("common.type"),
										value: file().media.mimeType,
									},
									{
										label: T()("common.expires.at"),
										value: formattedExpiresAt(),
									},
								]}
							/>
						</div>
						<div class="flex flex-wrap gap-3">
							<Button
								variant="primary"
								size="md"
								loading={requestDownload.action.isPending}
								onClick={() => {
									if (!token()) return;
									requestDownload.action.mutate({ token: token() });
								}}
								class="flex-1"
							>
								<TbOutlineDownload />
								{T()("media.share.route.download")}
							</Button>
							<Button
								variant="outline"
								size="md"
								onClick={() => setShareOpen(true)}
								class="flex-1"
							>
								<TbOutlineShare />
								{T()("media.share.route.share")}
							</Button>
						</div>
						<ShareLinkModal
							url={pageUrl}
							token={token()}
							title={title()}
							share={true}
							state={{ open: shareOpen(), setOpen: setShareOpen }}
						/>
					</div>
				)}
			</Match>
			<Match when={accessData()?.passwordRequired}>
				<div class="mx-auto w-full max-w-md">
					<AuthHeading title={T()("media.share.route.password.title")}>
						{T()("media.share.route.password.description")}
					</AuthHeading>
					<Form
						state={{
							isLoading: authorizeShare.action.isPending || captcha.isPending(),
							errors: authorizeShare.errors(),
						}}
						content={{
							submit: T()("media.share.route.password.button"),
						}}
						options={{
							buttonFullWidth: true,
							buttonSize: "lg",
							submitSpacing: "lg",
						}}
						onSubmit={() => {
							if (!token()) return;
							void captcha.submit((captchaToken) =>
								authorizeShare.action.mutate(
									{
										token: token(),
										body: { password: password() },
										captchaToken,
									},
									{
										onSuccess: () => {
											setPassword("");
											void shareAccess.refetch();
										},
									},
								),
							);
						}}
					>
						<InsetLabelInput
							id="sharePassword"
							name="sharePassword"
							type="password"
							value={password()}
							onChange={setPassword}
							copy={{
								label: T()("common.password"),
							}}
							required={true}
							autofocus={true}
							autoComplete="current-password"
						/>
						<CaptchaWidget captcha={captcha} />
					</Form>
				</div>
			</Match>
		</Switch>
	);
};

export default MediaSharePage;
