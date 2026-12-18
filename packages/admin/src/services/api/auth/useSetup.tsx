import { useNavigate } from "@solidjs/router";
import type { ErrorResponse, ResponseBody } from "@types";
import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface Params {
	email: string;
	username: string;
	firstName?: string;
	lastName?: string;
	password: string;
	passwordConfirmation: string;
	token: string;
	captchaToken?: string;
}

export const setupReq = (params: Params) => {
	return request<ResponseBody<null>>({
		url: "/api/v1/auth/setup",
		csrf: true,
		method: "POST",
		displayErrorToast: false,
		body: {
			email: params.email,
			username: params.username,
			firstName: params.firstName,
			lastName: params.lastName,
			password: params.password,
			passwordConfirmation: params.passwordConfirmation,
			token: params.token,
		},
		captchaToken: params.captchaToken,
	});
};

interface UseSetupProps {
	onSuccess?: () => void;
	onError?: (error: ErrorResponse | undefined) => void;
}

const useSetup = (props?: UseSetupProps) => {
	const navigate = useNavigate();

	// -----------------------------
	// Mutation
	return serviceHelpers.useMutationWrapper<Params, ResponseBody<null>>({
		mutationFn: setupReq,
		getSuccessToast: () => ({
			title: T()("toasts.common.setup.success.title"),
		}),
		invalidates: [queryKeys.auth.setupRequired()],
		onSuccess: () => {
			navigate("/admin/login");
			props?.onSuccess?.();
		},
		onError: props?.onError,
	});
};

export default useSetup;
