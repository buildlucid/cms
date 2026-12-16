import { Dynamic } from "@solidjs/web";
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
) => (
	<Dynamic
		component={icons[props.variant]}
		size={props.size}
		aria-hidden="true"
	/>
);
export default AlertIcon;
