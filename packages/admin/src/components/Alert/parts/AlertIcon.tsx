import { dynamic } from "@solidjs/web";
import type { IconTypes } from "solid-icons";
import {
	TbOutlineAlertCircle,
	TbOutlineAlertTriangle,
	TbOutlineCircleCheck,
	TbOutlineInfoCircle,
} from "solid-icons/tb";
import type { Component } from "solid-js";
import type { AlertVariant } from "../Alert";
const icons: Record<AlertVariant, IconTypes> = {
	info: TbOutlineInfoCircle,
	success: TbOutlineCircleCheck,
	warning: TbOutlineAlertTriangle,
	danger: TbOutlineAlertCircle,
};

const AlertIcon: Component<{ variant: AlertVariant; size: number }> = (
	props,
) => {
	// ----------------------------------------
	// Memos
	const Icon = dynamic(() => icons[props.variant]);

	// ----------------------------------------
	// Render
	return <Icon size={props.size} aria-hidden="true" />;
};
export default AlertIcon;
