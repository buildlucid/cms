import { dynamic, type JSX } from "@solidjs/web";
import type { IconTypes } from "solid-icons";
import {
	type Component,
	type Accessor,
	createContext,
	createSignal,
	onCleanup,
	Show,
	useContext,
} from "solid-js";
import Menu from "@/components/Menu/Menu";
import type { createMenuAim } from "@/components/Menu/menuAim";
import { InNavigationMenu } from "@/components/NavigationLink/NavigationLink";
import { getDirection } from "@/translations";
import { NavigationCount } from "./NavigationCount";

/** Only one group in the collapsed sidebar can be hovered at a time. */
export const HoveredMenu = createContext<{
	current: Accessor<symbol | undefined>;
	aim: ReturnType<typeof createMenuAim>;
	setCurrent: (id: symbol | undefined) => void;
} | null>(null);

interface NavigationMenuProps {
	title: string;
	icon: IconTypes;
	active?: boolean;
	count?: number;
	ariaLabel?: string;
	mobile?: boolean;
	children: JSX.Element;
}

/** Opens the same group of links from the icon rail or the mobile bar. */
export const NavigationMenu: Component<NavigationMenuProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const menus = useContext(HoveredMenu);
	const id = Symbol();
	const [opened, setOpened] = createSignal(false);
	const hovering = () => menus?.current() === id;
	let closeTimer: ReturnType<typeof setTimeout> | undefined;
	let pin = false;
	let panel: HTMLElement | undefined;
	let focusEdge: "first" | "last" | undefined;

	// ----------------------------------------
	// Memos
	const Icon = dynamic(() => props.icon);

	// ----------------------------------------
	// Functions
	const cancelClose = () => {
		clearTimeout(closeTimer);
		document.removeEventListener("pointermove", crossGap);
	};
	const closeSoon = () => {
		clearTimeout(closeTimer);
		closeTimer = setTimeout(() => {
			cancelClose();
			if (hovering()) menus?.setCurrent(undefined);
		}, 160);
	};
	const crossGap = (event: PointerEvent) => {
		if (hovering() && menus?.aim.headingToPanel(event)) closeSoon();
	};
	const enter = (event: PointerEvent) => {
		if (event.pointerType !== "mouse" || !menus || opened()) return;
		const show = () => {
			cancelClose();
			if (!hovering()) menus.setCurrent(id);
		};
		if (event.currentTarget instanceof HTMLButtonElement) {
			if (menus.aim.defer(event, event.currentTarget, show)) return;
		} else {
			menus.aim.reset();
		}
		show();
	};
	const leave = (event: PointerEvent) => {
		if (event.pointerType !== "mouse" || !hovering()) return;
		closeSoon();
		document.addEventListener("pointermove", crossGap);
	};

	// oxlint-disable-next-line lucid/comments -- Kobalte remembers the last keyboard opening strategy
	// Kobalte remembers the last keyboard opening strategy on subsequent hovers.
	// Choose the link only for an explicit keyboard open, including an already visible menu.
	const focusLink = () => {
		if (!focusEdge || !panel) return;
		const links = panel.querySelectorAll<HTMLElement>('[role="menuitem"]');
		const target = links[focusEdge === "last" ? links.length - 1 : 0];
		focusEdge = undefined;
		target?.focus();
	};
	const bindRailKeys = (button: HTMLElement) => {
		if (!menus) return;
		button.addEventListener(
			"keydown",
			(event) => {
				if (!["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) return;
				event.preventDefault();
				event.stopPropagation();
				menus.aim.reset();
				focusEdge = event.key === "ArrowUp" ? "last" : "first";
				menus.setCurrent(undefined);
				setOpened(true);
				if (panel?.isConnected) focusLink();
			},
			true,
		);
	};

	// ----------------------------------------
	// Effects
	onCleanup(cancelClose);

	// ----------------------------------------
	// Render
	return (
		<Menu.Root
			open={hovering() || opened()}
			onOpenChange={(next) => {
				if (!next) focusEdge = undefined;
				setOpened(next || pin);
				pin = false;
				if (hovering()) menus?.setCurrent(undefined);
			}}
			placement={
				props.mobile
					? "top"
					: getDirection() === "rtl"
						? "left-start"
						: "right-start"
			}
		>
			<Menu.Trigger
				ref={bindRailKeys}
				onPointerMove={enter}
				onPointerLeave={leave}
				onPointerDown={(event) => {
					pin = event.button === 0 && hovering();
				}}
				class={props.mobile ? "navigation-shortcut" : "navigation-item"}
				aria-label={props.ariaLabel ?? props.title}
				aria-current={props.active ? "true" : undefined}
			>
				<Icon class="size-4" />
				<Show when={props.mobile}>
					<span>{props.title}</span>
				</Show>
				<NavigationCount count={props.count ?? 0} floating />
			</Menu.Trigger>

			<Menu.Content
				class="w-64"
				preserveFocus={hovering()}
				ref={(element) => {
					panel = element;
					element.addEventListener("focus", focusLink);
				}}
				onPointerEnter={enter}
				onPointerLeave={leave}
			>
				<Show when={!props.mobile}>
					<Menu.Label>{props.title}</Menu.Label>
				</Show>
				<InNavigationMenu value={true}>{props.children}</InNavigationMenu>
			</Menu.Content>
		</Menu.Root>
	);
};
