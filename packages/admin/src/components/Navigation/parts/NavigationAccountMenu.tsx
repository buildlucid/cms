import type { User } from "@types";
import {
	TbOutlineBook,
	TbOutlineCircleHalf2,
	TbOutlineDots,
	TbOutlineExternalLink,
	TbOutlineKeyboard,
	TbOutlineLanguage,
	TbOutlineLogout,
	TbOutlineUser,
} from "solid-icons/tb";
import { type Component, createMemo, For, Show } from "solid-js";
import Menu from "@/components/Menu/Menu";
import { openShortcutsModal } from "@/components/ShortcutsModal/ShortcutsModal";
import UserDisplay from "@/components/UserDisplay/UserDisplay";
import constants from "@/constants";
import themeStore, {
	type ThemePreference,
} from "@/store/themeStore/themeStore";
import T, { getLocale, localesConfig, setLocale } from "@/translations";
import helpers from "@/utils/helpers";
import { shortcuts } from "@/utils/shortcuts";
import { NavigationHint } from "./NavigationHint";

const NavigationAccountMenu: Component<{
	user: Pick<User, "username" | "firstName" | "lastName" | "profilePicture">;
	compact?: boolean;
	logoutPending?: boolean;
	onLogout?: () => void;
	onNavigate?: () => void;
}> = (props) => {
	// -------------------------------
	// Memos
	const themeOptions = createMemo<
		Array<{ label: string; value: ThemePreference }>
	>(() => [
		{
			label: T()("settings.interface.cms.appearance.system"),
			value: "system",
		},
		{
			label: T()("settings.interface.cms.appearance.light"),
			value: "light",
		},
		{
			label: T()("settings.interface.cms.appearance.dark"),
			value: "dark",
		},
	]);
	const selectedThemeLabel = createMemo(
		() =>
			themeOptions().find((option) => option.value === themeStore.preference())
				?.label ?? T()("settings.interface.cms.appearance.system"),
	);
	const selectedLocaleLabel = createMemo(
		() =>
			localesConfig.find((locale) => locale.code === getLocale())?.label ??
			getLocale(),
	);

	// -------------------------------
	// Render
	return (
		<Menu.Root placement="top-start">
			<NavigationHint
				label={props.compact ? T()("routes.account.title") : undefined}
			>
				<Menu.Trigger class="navigation-item py-1.5">
					<span class="sr-only">
						{T()("navigation.account", {
							name: helpers.formatUserName(props.user, "name"),
						})}
					</span>
					<div
						aria-hidden="true"
						class={props.compact ? undefined : "-ms-1 min-w-0 flex-1"}
					>
						<UserDisplay
							user={props.user}
							variant={props.compact ? "icon" : "horizontal"}
							size="sm"
							nameFormat="name"
						/>
					</div>
					<Show when={!props.compact}>
						<TbOutlineDots class="-me-px size-3 shrink-0 text-icon" />
					</Show>
				</Menu.Trigger>
			</NavigationHint>

			<Menu.Content matchTriggerWidth={!props.compact}>
				<Menu.Item
					href="/admin/account"
					icon={<TbOutlineUser class="size-3.5 shrink-0" />}
					onSelect={props.onNavigate}
				>
					{T()("routes.account.title")}
				</Menu.Item>
				<Menu.Item
					href={constants.documentationUrl}
					target="_blank"
					rel="noreferrer"
					icon={<TbOutlineBook class="size-3.5 shrink-0" />}
					end={<TbOutlineExternalLink class="size-2.5 shrink-0" />}
				>
					{T()("common.documentation")}
				</Menu.Item>
				<Menu.Item
					icon={<TbOutlineKeyboard class="size-3.5 shrink-0" />}
					end={
						<kbd class="font-sans text-xs text-muted">
							{shortcuts.showShortcuts.hotkey}
						</kbd>
					}
					onSelect={() => {
						props.onNavigate?.();
						openShortcutsModal();
					}}
				>
					{T()("shortcuts.title")}
				</Menu.Item>
				<Menu.Separator />
				<Menu.Sub
					label={T()("settings.interface.cms.appearance.title")}
					icon={<TbOutlineCircleHalf2 class="size-3.5 shrink-0" />}
					end={
						<span class="max-w-16 truncate text-xs text-muted">
							{selectedThemeLabel()}
						</span>
					}
				>
					<Menu.RadioGroup
						value={themeStore.preference()}
						onChange={(value) => {
							const theme = themeOptions().find(
								(option) => option.value === value,
							);
							if (theme) themeStore.setThemePreference(theme.value);
						}}
					>
						<For each={themeOptions()}>
							{(option) => (
								<Menu.RadioItem value={option.value}>
									{option.label}
								</Menu.RadioItem>
							)}
						</For>
					</Menu.RadioGroup>
				</Menu.Sub>
				<Menu.Sub
					label={T()("settings.interface.cms.locale.title")}
					icon={<TbOutlineLanguage class="size-3.5 shrink-0" />}
					end={
						<span class="max-w-16 truncate text-xs text-muted">
							{selectedLocaleLabel()}
						</span>
					}
				>
					<Menu.RadioGroup value={getLocale()} onChange={setLocale}>
						<For each={localesConfig}>
							{(locale) => (
								<Menu.RadioItem value={locale.code}>
									{locale.label || locale.code}
								</Menu.RadioItem>
							)}
						</For>
					</Menu.RadioGroup>
				</Menu.Sub>
				<Menu.Separator />
				<Menu.Item
					icon={<TbOutlineLogout class="size-3.5 shrink-0" />}
					loading={props.logoutPending}
					disabled={props.logoutPending}
					onSelect={props.onLogout}
				>
					{T()("common.logout")}
				</Menu.Item>
			</Menu.Content>
		</Menu.Root>
	);
};

export default NavigationAccountMenu;
