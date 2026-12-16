import type { EmailTransaction } from "@types";
import type { Component } from "solid-js";
import Table from "@/components/Table/Table";
import T from "@/translations";
import { emailStatusPills } from "@/utils/emails";

interface EmailTransactionRowProps {
	index: number;
	transaction: EmailTransaction;
}

const EmailTransactionTableRow: Component<EmailTransactionRowProps> = (
	props,
) => {
	// ----------------------------------
	// Render
	return (
		<Table.Row index={props.index}>
			<Table.Pill
				column="status"
				dot
				text={T()(`common.status.${props.transaction.deliveryStatus}`)}
				variant={emailStatusPills[props.transaction.deliveryStatus]}
			/>
			<Table.Text column="adapterKey" text={props.transaction.adapterKey} />
			<Table.Text
				column="message"
				text={props.transaction.message}
				minWidth={208}
				maxLines={3}
				expandable
			/>
			<Table.Date
				includeTime
				column="createdAt"
				date={props.transaction.createdAt}
			/>
			<Table.Date
				includeTime
				column="updatedAt"
				date={props.transaction.updatedAt}
			/>
		</Table.Row>
	);
};

export default EmailTransactionTableRow;
