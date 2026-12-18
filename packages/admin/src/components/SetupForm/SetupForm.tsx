import type { ErrorResponse } from "@types";
import { type Component, createSignal } from "solid-js";
import CaptchaWidget from "@/components/CaptchaWidget/CaptchaWidget";
import { Form } from "@/components/Form/Form";
import { InsetLabelInput } from "@/components/InsetLabelInput/InsetLabelInput";
import { useCaptcha } from "@/hooks/useCaptcha/useCaptcha";
import useSetup from "@/services/api/auth/useSetup";
import T from "@/translations";
import { getBodyError } from "@/utils/error-helpers";

const SetupForm: Component<{
	token: string;
	onError?: (error: ErrorResponse | undefined) => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const captcha = useCaptcha("setup");
	const [email, setEmail] = createSignal("");
	const [username, setUsername] = createSignal("");
	const [firstName, setFirstName] = createSignal("");
	const [lastName, setLastName] = createSignal("");
	const [password, setPassword] = createSignal("");
	const [passwordConfirmation, setPasswordConfirmation] = createSignal("");

	// ----------------------------------------
	// Mutations
	const setup = useSetup({ onError: props.onError });

	// ----------------------------------------
	// Render
	return (
		<Form
			state={{
				isLoading: setup.action.isPending || captcha.isPending(),
				errors: setup.errors(),
			}}
			content={{
				submit: T()("actions.create.initial.admin"),
			}}
			options={{
				buttonFullWidth: true,
				buttonSize: "lg",
				submitSpacing: "lg",
			}}
			onSubmit={() => {
				void captcha.submit((captchaToken) =>
					setup.action.mutate({
						email: email(),
						username: username(),
						firstName: firstName() || undefined,
						lastName: lastName() || undefined,
						password: password(),
						passwordConfirmation: passwordConfirmation(),
						token: props.token,
						captchaToken,
					}),
				);
			}}
		>
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
				<InsetLabelInput
					id="firstName"
					name="firstName"
					autoComplete="given-name"
					type="text"
					value={firstName()}
					onChange={setFirstName}
					copy={{
						label: T()("common.first.name"),
					}}
					autofocus={true}
					errors={getBodyError("firstName", setup.errors)}
				/>
				<InsetLabelInput
					id="lastName"
					name="lastName"
					autoComplete="family-name"
					type="text"
					value={lastName()}
					onChange={setLastName}
					copy={{
						label: T()("common.last.name"),
					}}
					errors={getBodyError("lastName", setup.errors)}
				/>
			</div>
			<InsetLabelInput
				id="username"
				name="username"
				autoComplete="username"
				type="text"
				value={username()}
				onChange={setUsername}
				copy={{
					label: T()("common.username"),
				}}
				required={true}
				errors={getBodyError("username", setup.errors)}
			/>
			<InsetLabelInput
				id="email"
				name="email"
				type="email"
				value={email()}
				onChange={setEmail}
				copy={{
					label: T()("common.email"),
				}}
				required={true}
				autoComplete="email"
				errors={getBodyError("email", setup.errors)}
			/>
			<InsetLabelInput
				id="password"
				name="password"
				type="password"
				value={password()}
				onChange={setPassword}
				copy={{
					label: T()("common.password"),
				}}
				required={true}
				autoComplete="new-password"
				errors={getBodyError("password", setup.errors)}
			/>
			<InsetLabelInput
				id="passwordConfirmation"
				name="passwordConfirmation"
				type="password"
				value={passwordConfirmation()}
				onChange={setPasswordConfirmation}
				copy={{
					label: T()("common.confirm.password"),
				}}
				required={true}
				autoComplete="new-password"
				errors={getBodyError("passwordConfirmation", setup.errors)}
			/>
			<CaptchaWidget captcha={captcha} />
		</Form>
	);
};

export default SetupForm;
