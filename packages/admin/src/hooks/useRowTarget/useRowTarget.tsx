import { createSignal } from "solid-js";

interface UseRowTargetProps<T extends string | number | symbol> {
	triggers: Record<T, boolean>;
}

const useRowTarget = <
	T extends string | number | symbol,
	TargetId extends string | number = number,
>(
	config: UseRowTargetProps<T>,
) => {
	// oxlint-disable-next-line lucid/comments -- Solid setters treat function values as updaters
	// Seeded from a function, since the generic triggers type can't rule out being a function itself.
	const [getTriggers, setTriggers] = createSignal(() => config.triggers);
	const [getTargetId, setTargetId] = createSignal<TargetId>();

	return {
		getTriggers,
		setTrigger: (key: T, state: boolean) => {
			setTriggers((prev) => {
				return {
					...prev,
					[key]: state,
				};
			});
			if (state === false) setTargetId(undefined);
		},
		getTargetId,
		setTargetId,
	};
};

export default useRowTarget;
