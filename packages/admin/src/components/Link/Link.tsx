import type { JSX } from "@solidjs/web";
import classnames from "classnames";
import { type Component, createMemo, omit, untrack } from "solid-js";
import type { ButtonShape, ButtonSize } from "@/components/Button/Button";
import { getButtonClasses } from "@/components/Button/classes";
import Tooltip from "@/components/Tooltip/Tooltip";
import {
	checkPermission,
	type PermissionRequirement,
	showNoPermissionToast,
} from "@/utils/permission-requirement";

export type LinkVariant =
	| "primary"
	| "secondary"
	| "outline"
	| "danger"
	| "danger-outline"
	| "ghost";

export type LinkSize = ButtonSize;

export type LinkShape = ButtonShape;

export interface LinkProps extends Omit<
	JSX.AnchorHTMLAttributes<HTMLAnchorElement>,
	"href" | "shape"
> {
	/** @default "primary" */
	variant?: LinkVariant;
	/** @default "md" */
	size?: LinkSize;
	/** `square` and `circle` have equal width and height, for icon links. @default "standard" */
	shape?: LinkShape;
	/** A short hint on hover or keyboard focus. It also names an icon-only link. */
	tooltip?: string;
	/** A keyboard shortcut shown in the tooltip. */
	shortcut?: string;
	/**
	 * Permission keys the user needs, or a boolean when access is checked
	 * elsewhere. Without permission, clicking shows a toast instead.
	 */
	permission?: PermissionRequirement;
	href?: string;
	children: JSX.Element;
}

/**
 * A link styled as a button, with optional permission handling.
 *
 * @example
 * ```tsx
 * import { Link } from "@lucidcms/admin/components";
 * import { Permissions, useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<Link href="/admin/media" permission={Permissions.MediaRead}>
 * 		{t("routes.media.title")}
 * 	</Link>
 * );
 * ```
 */
const Link: Component<LinkProps> = (props) => {
	// ----------------------------------------
	// Props
	//* defaults are applied where each prop is read, as callers may forward an explicit undefined
	const rest = omit(
		props,
		"variant",
		"size",
		"shape",
		"permission",
		"tooltip",
		"shortcut",
		"class",
		"children",
		"href",
		"onClick",
	);

	// ----------------------------------------
	// Memos
	const access = createMemo(() => checkPermission(props.permission));
	const classes = createMemo(() =>
		getButtonClasses({
			variant: props.variant,
			size: props.size,
			shape: props.shape,
			permitted: access().permitted,
		}),
	);

	// ----------------------------------------
	// Functions
	const linkOnClick: JSX.EventHandler<HTMLAnchorElement, MouseEvent> = (e) => {
		if (!access().permitted) {
			showNoPermissionToast(access().missing);
			e.preventDefault();
			e.stopPropagation();
			return;
		}

		if (typeof props.onClick === "function") props.onClick(e);
		else if (props.onClick) props.onClick[0](props.onClick[1], e);
	};

	// ----------------------------------------
	// Render
	if (untrack(() => props.tooltip) !== undefined) {
		return (
			<Tooltip
				{...rest}
				as="a"
				content={props.tooltip}
				shortcut={props.shortcut}
				data-link
				class={classnames(classes(), props.class)}
				href={props.href || ""}
				onClick={linkOnClick}
			>
				{props.children}
			</Tooltip>
		);
	}

	return (
		<a
			{...rest}
			data-link
			class={classnames(classes(), props.class)}
			href={props.href || ""}
			onClick={linkOnClick}
		>
			{props.children}
		</a>
	);
};

export default Link;
