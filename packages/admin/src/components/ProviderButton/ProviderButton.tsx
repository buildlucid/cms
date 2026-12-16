import type { AuthProviders } from "@types";
import { TbOutlineUserCircle } from "solid-icons/tb";
import type { Component } from "solid-js";
import Button from "@/components/Button/Button";
import T from "@/translations";

/** A "Continue with" button for an auth provider, used on the login and invitation pages. */
const ProviderButton: Component<{
	provider: AuthProviders["providers"][number];
	onClick: () => void;
	disabled: boolean;
	isLoading?: boolean;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Button
			variant="outline"
			size="lg"
			class="w-full"
			onClick={props.onClick}
			disabled={props.disabled}
			loading={props.isLoading}
		>
			{props.provider.icon ? (
				<img src={props.provider.icon} alt="" class="size-4" />
			) : (
				<TbOutlineUserCircle class="size-4" />
			)}
			{T()("auth.providers.continue.with", { provider: props.provider.label })}
		</Button>
	);
};

export default ProviderButton;
