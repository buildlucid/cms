import { TbOutlinePencil, TbOutlinePlus, TbOutlineX } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import Button from "@/components/Button/Button";
import MediaPreviewRow from "@/components/MediaPreviewRow/MediaPreviewRow";
import ReferenceRow from "@/components/ReferenceField/parts/ReferenceRow";
import UserDisplay, {
	type UserDisplayUser,
} from "@/components/UserDisplay/UserDisplay";
import T from "@/translations";

const ProfilePicturePreviewCard: Component<{
	user?: UserDisplayUser;
	onEdit?: () => void;
	onClear?: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Show
			when={props.user?.profilePicture}
			fallback={
				<ReferenceRow class="relative">
					<div aria-hidden="true">
						<UserDisplay variant="icon" size="md" user={props.user ?? {}} />
					</div>
					<div class="min-w-0 flex-1 ps-1 pe-8">
						<p class="truncate text-sm font-medium text-title">
							{props.user?.username ?? T()("account.profile.picture.title")}
						</p>
						<p class="text-xs text-muted">
							{props.onEdit
								? T()("account.profile.picture.set")
								: T()("account.profile.picture.none")}
						</p>
					</div>
					<Show when={props.onEdit}>
						<button
							type="button"
							class="focus-ring absolute inset-0 flex items-center justify-end rounded-md pe-3.5 text-icon transition-colors hover:bg-body/5 hover:text-title"
							aria-label={T()("account.profile.picture.set")}
							aria-haspopup="dialog"
							onClick={props.onEdit}
						>
							<TbOutlinePlus size={16} aria-hidden="true" />
						</button>
					</Show>
				</ReferenceRow>
			}
		>
			{(picture) => (
				<MediaPreviewRow
					media={picture()}
					actions={
						<div class="flex shrink-0 gap-1 empty:hidden">
							<Show when={props.onEdit}>
								<Button
									variant="ghost"
									size="xs"
									shape="square"
									aria-haspopup="dialog"
									tooltip={T()("account.profile.picture.update")}
									onClick={() => props.onEdit?.()}
								>
									<TbOutlinePencil size={15} aria-hidden="true" />
								</Button>
							</Show>
							<Show when={props.onClear}>
								<Button
									variant="danger-ghost"
									size="xs"
									shape="square"
									aria-haspopup="dialog"
									tooltip={T()("account.profile.picture.clear.confirm.title")}
									onClick={() => props.onClear?.()}
								>
									<TbOutlineX size={15} aria-hidden="true" />
								</Button>
							</Show>
						</div>
					}
				/>
			)}
		</Show>
	);
};

export default ProfilePicturePreviewCard;
