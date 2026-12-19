import type { Component } from "solid-js";
import { NavigationLink } from "@/components/NavigationLink/NavigationLink";
import T from "@/translations";
import type { NavigationData } from "../useNavigationData";
import { NavigationCount } from "./NavigationCount";

export const ReviewLinks: Component<{ navigation: NavigationData }> = (
	props,
) => {
	// ----------------------------------------
	// Render
	return (
		<>
			<NavigationLink
				href="/admin/review"
				exact
				icon="review"
				title={T()("common.overview")}
			/>
			<NavigationLink
				href="/admin/requests"
				icon="requests"
				title={T()("requests.title")}
				ariaLabel={props.navigation.requestsLabel()}
				badge={<NavigationCount count={props.navigation.pendingReviews()} />}
			/>
		</>
	);
};
