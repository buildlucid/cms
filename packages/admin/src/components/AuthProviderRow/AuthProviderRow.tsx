import type { AuthProviders, User } from "@types";
import { TbOutlineLink, TbOutlineUnlink, TbOutlineUser } from "solid-icons/tb";
import { type Component, createMemo, Show } from "solid-js";
import AuthMethodRow from "@/components/AuthMethodRow/AuthMethodRow";
import Button from "@/components/Button/Button";
import ConfirmIconButton from "@/components/ConfirmIconButton/ConfirmIconButton";
import T from "@/translations";
import dateHelpers from "@/utils/date-helpers";

const AuthProviderRow: Component<{
	provider: AuthProviders["providers"][number];
	linkedProvider?: NonNullable<User["authProviders"]>[number];
	onUnlink?: () => void;
	onLink?: () => void;
	isLoading?: boolean;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const linked = createMemo(() => props.linkedProvider !== undefined);
	const formattedLinkedDate = createMemo(() =>
		dateHelpers.formatFullDate(props.linkedProvider?.linkedAt ?? undefined),
	);

	const detail = createMemo(() => {
		if (!linked()) return T()("common.status.not.linked");
		const date = formattedLinkedDate();
		return date
			? T()("common.linked.on", { date })
			: T()("common.status.linked");
	});

	// ----------------------------------------
	// Render
	return (
		<AuthMethodRow
			icon={
				<Show
					when={props.provider.icon}
					fallback={<TbOutlineUser class="size-4.5" />}
				>
					{(src) => <img src={src()} alt="" class="size-4.5 object-contain" />}
				</Show>
			}
			title={props.provider.label}
			detail={detail()}
			action={
				<>
					<Show when={linked() && props.onUnlink}>
						<ConfirmIconButton
							confirmLabel={T()("common.unlink")}
							label={T()("auth.providers.unlink.action", {
								provider: props.provider.label,
							})}
							loading={props.isLoading}
							onConfirm={() => props.onUnlink?.()}
						>
							<TbOutlineUnlink class="size-3.5" />
						</ConfirmIconButton>
					</Show>
					<Show when={!linked() && props.onLink}>
						<Button
							variant="ghost"
							size="xs"
							shape="square"
							tooltip={T()("auth.providers.link.action", {
								provider: props.provider.label,
							})}
							aria-label={T()("auth.providers.link.action", {
								provider: props.provider.label,
							})}
							loading={props.isLoading}
							onClick={props.onLink}
						>
							<TbOutlineLink class="size-3.5" />
						</Button>
					</Show>
				</>
			}
		/>
	);
};

export default AuthProviderRow;
