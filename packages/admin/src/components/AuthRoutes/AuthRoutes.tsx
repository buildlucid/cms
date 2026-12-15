import { useLocation, useNavigate } from "@solidjs/router";
import type { JSX } from "@solidjs/web";
import { type Component, createEffect } from "solid-js";
import AuthShell from "@/components/AuthShell/AuthShell";
import useGetAuthenticatedUser from "@/services/api/account/useGetAuthenticatedUser";
import { getLoginReturnPath } from "@/utils/login-route";

interface AuthRoutesProps {
	children?: JSX.Element;
}

const AuthRoutes: Component<AuthRoutesProps> = (props) => {
	// ----------------------------------
	// State & Hooks
	const navigate = useNavigate();
	const location = useLocation();

	// ----------------------------------
	// Mutations & Queries
	const authenticatedUser = useGetAuthenticatedUser(
		{
			queryParams: {},
		},
		{
			authLayout: true,
		},
	);

	// ----------------------------------
	// Effects
	createEffect(
		() => [authenticatedUser.isSuccess, location.search] as const,
		([success, search]) => {
			if (success) {
				navigate(getLoginReturnPath(search));
			}
		},
	);

	// ----------------------------------
	// Render
	return <AuthShell width="auth">{props.children}</AuthShell>;
};

export default AuthRoutes;
