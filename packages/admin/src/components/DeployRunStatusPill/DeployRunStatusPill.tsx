import type { DeployRunStatus } from "@types";
import type { Component } from "solid-js";
import Pill, { type PillSize } from "@/components/Pill/Pill";
import {
	deployRunTones,
	deployTonePills,
	getDeployRunStatusLabel,
} from "@/utils/deploys";

/** A run's status as a pill, with a pulsing dot while the host works on it. */
const DeployRunStatusPill: Component<{
	status: DeployRunStatus;
	size?: PillSize;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Pill
			dot={deployRunTones[props.status] === "active" ? "pulse" : true}
			variant={deployTonePills[deployRunTones[props.status]]}
			size={props.size}
		>
			{getDeployRunStatusLabel(props.status)}
		</Pill>
	);
};

export default DeployRunStatusPill;
