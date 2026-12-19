import { toaster } from "@kobalte/core/toast";
import { onCleanup } from "solid-js";
import CustomToast, {
	type ToastOptions,
} from "@/components/CustomToast/CustomToast";

const openToasts = new Set<string>();

/**
 * Shows a notification and returns its dismiss callback. Repeated status messages share the first notice.
 *
 * @example
 * ```ts
 * import { useTranslation } from "@lucidcms/admin/hooks";
 * import { toast } from "@lucidcms/admin/utils";
 *
 * const { t } = useTranslation();
 *
 * toast({ title: t("redirects.saved"), status: "success" });
 * ```
 */
const spawnToast = (props: ToastOptions) => {
	const key = props.action
		? undefined
		: JSON.stringify([props.status ?? "info", props.title, props.message]);
	if (key && openToasts.has(key)) return;
	if (key) openToasts.add(key);
	const id = toaster.show((toast) => {
		if (key) {
			onCleanup(() => {
				openToasts.delete(key);
			});
		}
		return <CustomToast {...props} toastId={toast.toastId} />;
	});
	return () => toaster.dismiss(id);
};

export default spawnToast;
