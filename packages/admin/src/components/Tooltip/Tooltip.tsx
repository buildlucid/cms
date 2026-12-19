import {
	Tooltip as KobalteTooltip,
	useTooltipContext,
} from "@kobalte/core/tooltip";
import type { JSX } from "@solidjs/web";
import {
	type Component,
	createEffect,
	createSignal,
	omit,
	onCleanup,
	Show,
} from "solid-js";
import Kbd from "@/components/Kbd/Kbd";

export type TooltipPlacement = "top" | "bottom" | "left" | "right";

interface TooltipBaseProps {
	/** What the tooltip says. Nothing shows while it's empty. */
	content: string | undefined;
	/** A keyboard shortcut shown after the text. */
	shortcut?: string;
	/** @default "top" */
	placement?: TooltipPlacement;
}

export type TooltipButtonProps = TooltipBaseProps &
	Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
		as?: "button";
		/** @default "button" */
		type?: "button" | "submit" | "reset";
	};

export type TooltipSpanProps = TooltipBaseProps &
	JSX.HTMLAttributes<HTMLSpanElement> & {
		as: "span";
	};

export type TooltipAnchorProps = TooltipBaseProps &
	JSX.AnchorHTMLAttributes<HTMLAnchorElement> & {
		as: "a";
	};

export type TooltipProps =
	| TooltipButtonProps
	| TooltipSpanProps
	| TooltipAnchorProps;

/**
 * An element with a short hint that shows on hover or keyboard focus. It
 * renders the element itself, a button by default, so it takes the element's
 * own props. Use `as="a"` for links or `as="span"` for static text.
 * An icon-only trigger takes its name from the hint.
 * A disabled button falls back to the browser's `title`,
 * so a hint that explains why it's disabled still shows.
 *
 * @example
 * ```tsx
 * import { Tooltip } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<Tooltip content={t("common.refresh")} shortcut="R" onClick={refresh}>
 * 		<RefreshIcon />
 * 	</Tooltip>
 * );
 * ```
 */
const Tooltip: Component<TooltipProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const internal = ["as", "content", "shortcut", "placement", "ref"] as const;
	const [open, setOpen] = createSignal(false);
	let trigger: HTMLElement | undefined;
	const disabled = () =>
		(!props.as || props.as === "button") &&
		(props.disabled === true || props.disabled === "");

	// ----------------------------------------
	// Effects
	//* a trigger with no text of its own, such as an icon button, takes the hint as its name
	createEffect(
		() => props.content,
		(content) => {
			if (!content) {
				setOpen(false);
				return;
			}
			const element = trigger;
			if (
				!element ||
				element.textContent?.trim() ||
				element.hasAttribute("aria-label") ||
				element.hasAttribute("aria-labelledby")
			) {
				return;
			}

			element.setAttribute("aria-label", content);
			return () => {
				if (element.getAttribute("aria-label") === content) {
					element.removeAttribute("aria-label");
				}
			};
		},
	);

	// ----------------------------------------
	// Render
	const Trigger = () => {
		const { cancelOpening } = useTooltipContext();
		//* A quick click can finish before the hover delay. Cancel the pending hint when pressing.
		const setTrigger = <E extends HTMLElement>(
			element: E,
			ref: JSX.HTMLAttributes<E>["ref"],
		) => {
			trigger = element;
			element.addEventListener("pointerdown", cancelOpening);
			if (typeof ref === "function") ref(element);
		};
		onCleanup(() => trigger?.removeEventListener("pointerdown", cancelOpening));

		if (props.as === "a") {
			const rest = omit(props, ...internal);
			return (
				<KobalteTooltip.Trigger
					as="a"
					{...rest}
					ref={(element) => setTrigger(element, props.ref)}
				/>
			);
		}
		if (props.as === "span") {
			const rest = omit(props, ...internal);
			return (
				<KobalteTooltip.Trigger
					as="span"
					{...rest}
					ref={(element) => setTrigger(element, props.ref)}
				/>
			);
		}

		const rest = omit(props, ...internal);
		return (
			<KobalteTooltip.Trigger
				as="button"
				{...rest}
				//* a forwarded type={undefined} must not turn this into a submit button
				type={props.type ?? "button"}
				title={disabled() ? props.content : undefined}
				ref={(element) => setTrigger(element, props.ref)}
			/>
		);
	};

	return (
		<KobalteTooltip
			open={open()}
			onOpenChange={(next) => {
				//* A dialog restoring focus after a tap shouldn't leave a hint over the next control.
				if (
					next &&
					trigger?.matches(":focus:not(:focus-visible):not(:hover)")
				) {
					return;
				}
				//* The hint may have disappeared during the hover delay.
				setOpen(next && !!props.content);
			}}
			openDelay={400}
			closeDelay={80}
			gutter={6}
			placement={props.placement ?? "top"}
			disabled={!props.content || disabled()}
		>
			<Trigger />
			<KobalteTooltip.Portal>
				<KobalteTooltip.Content
					data-kb-top-layer
					class="tooltip-panel flex items-center gap-1.5"
				>
					<span>{props.content}</span>
					<Show when={props.shortcut}>
						{(shortcut) => <Kbd variant="inverse">{shortcut()}</Kbd>}
					</Show>
				</KobalteTooltip.Content>
			</KobalteTooltip.Portal>
		</KobalteTooltip>
	);
};

export default Tooltip;
