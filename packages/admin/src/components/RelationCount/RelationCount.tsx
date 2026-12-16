import classNames from "classnames";
import type { Component } from "solid-js";

const RelationCount: Component<{
	count: number;
	min?: number;
	max?: number;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const outsideLimits = () =>
		(props.min !== undefined && props.count < props.min) ||
		(props.max !== undefined && props.count > props.max);

	// ----------------------------------------
	// Render
	return (
		<span
			class={classNames(
				"text-xs font-normal tabular-nums",
				outsideLimits() ? "text-danger" : "text-muted",
			)}
		>
			{props.max === undefined ? props.count : `${props.count}/${props.max}`}
		</span>
	);
};

export default RelationCount;
