import { type Accessor, type Component, createEffect } from "solid-js";
import Modal from "@/components/Modal/Modal";
import useUpdateNotifications from "@/services/api/notifications/useUpdateMultiple";
import T from "@/translations";

interface ArchiveNotificationModalProps {
	id: Accessor<number | undefined>;
	onSuccess?: (_ids: number[]) => void;
	state: {
		open: boolean;
		setOpen: (_open: boolean) => void;
	};
}

const ArchiveNotificationModal: Component<ArchiveNotificationModalProps> = (
	props,
) => {
	// ----------------------------------------
	// Queries & Mutations
	const update = useUpdateNotifications({
		onSuccess: ({ ids }) => {
			if (ids) props.onSuccess?.(ids);
			props.state.setOpen(false);
		},
	});

	// ----------------------------------------
	// Effects
	createEffect(
		() => props.state.open,
		(open) => {
			if (open) update.reset();
		},
	);

	// ----------------------------------------
	// Render
	return (
		<Modal.Confirm
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			title={T()("modals.notifications.archive.title")}
			description={T()("modals.notifications.archive.description")}
			confirmLabel={T()("notifications.archive")}
			loading={update.action.isPending}
			error={update.errors()?.message}
			onConfirm={() => {
				const id = props.id();
				if (id === undefined) return;
				update.action.mutate({ ids: [id], archived: true, read: true });
			}}
		/>
	);
};

export default ArchiveNotificationModal;
