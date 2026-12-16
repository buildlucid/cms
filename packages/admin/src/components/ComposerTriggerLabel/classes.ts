/** Classes shared by composer toolbar menu triggers. */
export const composerTriggerClasses =
	"flex min-h-8 items-center justify-center gap-1 rounded-md text-xs text-body [&>svg]:text-icon [&>svg]:shrink-0 transition-colors hover:bg-card-hover hover:text-title focus-ring-inset data-expanded:bg-card-hover data-expanded:text-title pointer-coarse:min-h-9";

/** Composer triggers that hold a `ComposerTriggerLabel`. */
export const composerLabelTriggerClasses = `${composerTriggerClasses} min-w-0 max-w-48 px-1.5 disabled:opacity-50`;

/** Square actions in the composer toolbar. */
export const composerIconTriggerClasses = `${composerTriggerClasses} size-8 shrink-0 pointer-coarse:size-9`;
