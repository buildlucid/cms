import type { Component } from "solid-js";
import Modal from "@/components/Modal/Modal";
import type { NavigationGuardState } from "@/hooks/useNavigationGuard/useNavigationGuard";
import T from "@/translations";

interface NavigationGuardProps {
	state: NavigationGuardState;
}

const NavigationGuardModal: Component<NavigationGuardProps> = (props) => {
	// ------------------------------
	// Render
	return (
		<Modal.Confirm
			open={props.state.isOpen()}
			onOpenChange={(open) => {
				if (!open) props.state.cancel();
			}}
			title={T()("modals.navigation.guard.title")}
			description={T()("modals.navigation.guard.description")}
			confirmLabel={T()("modals.navigation.guard.leave")}
			cancelLabel={T()("modals.navigation.guard.stay")}
			onConfirm={() => {
				props.state.proceed();
			}}
		/>
	);
};

export default NavigationGuardModal;
