import type { MediaShareLink } from "@types";
import type { Component } from "solid-js";
import Copy from "@/components/Copy/Copy";
import Table from "@/components/Table/Table";
import type useRowTarget from "@/hooks/useRowTarget/useRowTarget";
import T from "@/translations";

interface ShareLinkRowProps {
	index: number;
	link: MediaShareLink;
	rowTarget: ReturnType<typeof useRowTarget<"delete" | "update">>;
	permissions: {
		update: boolean;
		delete: boolean;
	};
}

const ShareLinkTableRow: Component<ShareLinkRowProps> = (props) => {
	// ----------------------------------
	// Render
	return (
		<Table.Row
			index={props.index}
			actions={[
				{
					label: T()("common.update"),
					type: "button",
					icon: "pen",
					permission: props.permissions.update,
					onClick: () => {
						props.rowTarget.setTargetId(props.link.id);
						props.rowTarget.setTrigger("update", true);
					},
					sortOrder: 0,
				},
				{
					label: T()("common.delete"),
					type: "button",
					icon: "trash",
					permission: props.permissions.delete,
					onClick: () => {
						props.rowTarget.setTargetId(props.link.id);
						props.rowTarget.setTrigger("delete", true);
					},
					excludeFromRowClick: true,
					variant: "danger",
					sortOrder: 70,
				},
			]}
		>
			<Table.Cell column="url" minWidth={152}>
				<Copy.Button
					value={props.link.url}
					label={`…/${props.link.token}`}
					title={props.link.url}
				/>
			</Table.Cell>
			<Table.Text column="name" text={props.link.name} />
			<Table.Pill
				column="hasPassword"
				text={props.link.hasPassword ? T()("common.yes") : T()("common.no")}
				variant={props.link.hasPassword ? "primary-subtle" : "outline"}
			/>
			<Table.Date includeTime column="expiresAt" date={props.link.expiresAt} />
			<Table.Pill
				column="hasExpired"
				dot
				text={props.link.hasExpired ? T()("common.yes") : T()("common.no")}
				variant={props.link.hasExpired ? "danger-subtle" : "outline"}
			/>
			<Table.Date includeTime column="createdAt" date={props.link.createdAt} />
		</Table.Row>
	);
};

export default ShareLinkTableRow;
