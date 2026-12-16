import type { UserLogin } from "@types";
import type { Component } from "solid-js";
import Table from "@/components/Table/Table";
import T from "@/translations";

const loginMethod = (method: string) => {
	switch (method) {
		case "password":
			return T()("common.password");
		case "magic_link":
			return T()("login.method.magic.link");
		case "passkey":
			return T()("login.method.passkey");
		case "invitation":
			return T()("login.method.invitation");
		default:
			return method;
	}
};

interface UserLoginRowProps {
	index: number;
	login: UserLogin;
}

const UserLoginTableRow: Component<UserLoginRowProps> = (props) => {
	// ----------------------------------
	// Render
	return (
		<Table.Row index={props.index}>
			<Table.Text
				column="authMethod"
				text={loginMethod(props.login.authMethod)}
			/>
			<Table.Text
				column="ipAddress"
				text={props.login.ipAddress}
				maxLines={4}
			/>
			<Table.Text
				column="userAgent"
				text={props.login.userAgent}
				minWidth={240}
				expandable
			/>
			<Table.Date includeTime column="createdAt" date={props.login.createdAt} />
		</Table.Row>
	);
};

export default UserLoginTableRow;
