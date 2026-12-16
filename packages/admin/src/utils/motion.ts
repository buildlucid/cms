/** Read at the point of interaction so a changed system preference takes effect straight away. */
export const prefersReducedMotion = (target: Window = window) =>
	target.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

export const preferredScrollBehavior = (target?: Window): ScrollBehavior =>
	prefersReducedMotion(target) ? "instant" : "smooth";
