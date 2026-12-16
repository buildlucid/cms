import classnames from "classnames";
import {
	TbOutlineClockExclamation,
	TbOutlineDatabase,
	TbOutlineLock,
	TbOutlineSparkles,
	TbOutlineWorld,
} from "solid-icons/tb";
import { type Component, createMemo, Match, Show, Switch } from "solid-js";
import HelpTip from "@/components/HelpTip/HelpTip";
import Tooltip from "@/components/Tooltip/Tooltip";
import { useDocumentLocalization } from "@/hooks/useDocumentLocalization/useDocumentLocalization";
import { useFieldAccess } from "@/hooks/useFieldAccess/useFieldAccess";
import { useFieldTranslation } from "@/hooks/useFieldTranslation/useFieldTranslation";
import T from "@/translations";
import { getLocaleLabel } from "@/utils/locale-label";

export interface FieldLabelMarkersProps {
	/** The field stores a value per content locale. */
	localized?: boolean;
	/** Another locale of this field has failed validation. */
	altLocaleError?: boolean;
	/** The field has no column in the database yet. */
	fieldColumnIsMissing?: boolean;
}

export const FieldLabelMarkers: Component<FieldLabelMarkersProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const access = useFieldAccess();
	const translation = useFieldTranslation();
	const documentLocalization = useDocumentLocalization();

	// ----------------------------------------
	// Memos
	//* language-only requests lock shared fields and other locales, which isn't about permissions
	const lockReason = createMemo(() => {
		const editable = documentLocalization.editableLocales();
		if (editable === null) return T()("fields.permission.locked");
		if (!props.localized) return T()("fields.locale.locked");

		const code = documentLocalization.contentLocale() ?? "";
		if (editable.includes(code)) return T()("fields.permission.locked");
		return T()("fields.locale.request", { locale: getLocaleLabel(code) });
	});

	// ----------------------------------------
	// Render
	return (
		<span class="-ms-1.5 -me-0.5 inline-flex items-center empty:hidden pointer-coarse:-ms-2.5">
			<Show when={access() === "locked"}>
				<HelpTip tabindex={-1} copy={lockReason()}>
					<TbOutlineLock size={13} />
				</HelpTip>
			</Show>
			<Show when={props.fieldColumnIsMissing}>
				<HelpTip tabindex={-1} copy={T()("fields.database.missing")}>
					<TbOutlineDatabase size={13} class="text-danger" />
				</HelpTip>
			</Show>
			<Switch>
				<Match when={translation.state() === "machine"}>
					<HelpTip tabindex={-1} copy={T()("fields.translation.machine")}>
						<TbOutlineSparkles size={13} class="text-primary" />
					</HelpTip>
				</Match>
				<Match when={translation.state() === "outdated"}>
					<Show
						when={translation.markChecked}
						fallback={
							<HelpTip tabindex={-1} copy={T()("fields.translation.outdated")}>
								<TbOutlineClockExclamation size={13} class="text-warning" />
							</HelpTip>
						}
					>
						{(markChecked) => (
							<Tooltip
								type="button"
								class="-my-0.5 inline-flex size-6 items-center justify-center rounded-md text-warning focus-ring hover:bg-card-hover hover:text-title pointer-coarse:-my-1.5 pointer-coarse:size-8"
								content={T()("fields.translation.outdated.check")}
								aria-label={T()("fields.translation.outdated.check")}
								onClick={(event) => {
									event.preventDefault();
									event.stopPropagation();
									markChecked()();
								}}
							>
								<TbOutlineClockExclamation size={12} />
							</Tooltip>
						)}
					</Show>
				</Match>
			</Switch>
			<Show when={props.localized}>
				<HelpTip
					tabindex={-1}
					copy={
						props.altLocaleError
							? T()("fields.validation.other.locales.errors")
							: T()("fields.localized.supported")
					}
				>
					<TbOutlineWorld
						size={13}
						class={classnames({ "text-danger": props.altLocaleError })}
					/>
				</HelpTip>
			</Show>
		</span>
	);
};
