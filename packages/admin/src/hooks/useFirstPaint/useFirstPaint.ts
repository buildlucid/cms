import { createSignal, onSettled } from "solid-js";

/**
 * Whether a component has painted once. Gate size transitions on it, so a
 * change animates while one settled as the component opens does not.
 */
export const useFirstPaint = () => {
	// ----------------------------------------
	// State & Hooks
	const [painted, setPainted] = createSignal(false);

	// ----------------------------------------
	// Effects
	onSettled(() => {
		let frame = requestAnimationFrame(() => {
			frame = requestAnimationFrame(() => setPainted(true));
		});
		return () => {
			cancelAnimationFrame(frame);
		};
	});

	return painted;
};

export default useFirstPaint;
