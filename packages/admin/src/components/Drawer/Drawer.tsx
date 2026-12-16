import DialogCloseButton from "@/components/DialogCloseButton/DialogCloseButton";
import { DrawerActions } from "./parts/DrawerActions";
import { DrawerBody } from "./parts/DrawerBody";
import { DrawerDescription } from "./parts/DrawerDescription";
import { DrawerFooter } from "./parts/DrawerFooter";
import { DrawerForm } from "./parts/DrawerForm";
import { DrawerHeader } from "./parts/DrawerHeader";
import { DrawerLocaleSelect } from "./parts/DrawerLocaleSelect";
import { DrawerRoot } from "./parts/DrawerRoot";
import { DrawerTabs } from "./parts/DrawerTabs";
import { DrawerTitle } from "./parts/DrawerTitle";

export { useDrawerLocale } from "./DrawerContext";
export type { DrawerActionsProps } from "./parts/DrawerActions";
export type { DrawerBodyProps } from "./parts/DrawerBody";
export type { DialogCloseButtonProps as DrawerCloseButtonProps } from "@/components/DialogCloseButton/DialogCloseButton";
export type { DrawerDescriptionProps } from "./parts/DrawerDescription";
export type { DrawerFooterProps } from "./parts/DrawerFooter";
export type { DrawerFormProps } from "./parts/DrawerForm";
export type { DrawerHeaderProps } from "./parts/DrawerHeader";
export type { DrawerLocaleSelectProps } from "./parts/DrawerLocaleSelect";
export type {
	DrawerPadding,
	DrawerRootProps,
	DrawerSide,
	DrawerSize,
} from "./parts/DrawerRoot";
export type { DrawerTabItem, DrawerTabsProps } from "./parts/DrawerTabs";
export type { DrawerTitleProps } from "./parts/DrawerTitle";

/**
 * A panel for forms, details and lists. Keep tables and grids on the default right side.
 * Place a QueryToolbar above the panel and Pagination below the rows, inside the same frame.
 *
 * @example
 * ```tsx
 * import { Button, Drawer, Input } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<Drawer.Root open={open()} onOpenChange={setOpen} loading={redirect.isLoading}>
 * 		<Drawer.Header>
 * 			<Drawer.Title>{t("redirects.edit.title")}</Drawer.Title>
 * 		</Drawer.Header>
 * 		<Drawer.Form onSubmit={save}>
 * 			<Drawer.Body>
 * 				<Input id="to" name="to" type="text" label={t("redirects.to")} value={to()} onChange={setTo} />
 * 			</Drawer.Body>
 * 			<Drawer.Footer>
 * 				<Drawer.Actions>
 * 					<Button type="submit" loading={update.isPending}>{t("common.save")}</Button>
 * 				</Drawer.Actions>
 * 			</Drawer.Footer>
 * 		</Drawer.Form>
 * 	</Drawer.Root>
 * );
 * ```
 */
const Drawer = {
	Root: DrawerRoot,
	Header: DrawerHeader,
	Title: DrawerTitle,
	Description: DrawerDescription,
	CloseButton: DialogCloseButton,
	LocaleSelect: DrawerLocaleSelect,
	Tabs: DrawerTabs,
	Form: DrawerForm,
	Body: DrawerBody,
	Footer: DrawerFooter,
	Actions: DrawerActions,
};

export default Drawer;
