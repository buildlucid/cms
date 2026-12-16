import type { ParentComponent } from "solid-js";
import Button from "@/components/Button/Button";
import ErrorState from "@/components/ErrorState/ErrorState";
import T from "@/translations";

const AuthLoadError: ParentComponent<{ onRetry: () => void }> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<ErrorState
			headingLevel={1}
			title={T()("auth.load.failed")}
			description={T()("navigation.load.retry")}
			actions={
				<>
					{props.children}
					<Button size="sm" onClick={props.onRetry}>
						{T()("common.try.again")}
					</Button>
				</>
			}
		/>
	);
};

export default AuthLoadError;
