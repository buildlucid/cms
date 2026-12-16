import userStore from "@/store/userStore/userStore";
import T from "@/translations";

/** The locale owns the separator so a greeting also works without a name. */
export const greetingName = () => {
	const user = userStore.get.user;
	const name = user?.firstName?.trim() || user?.username?.trim();
	return name ? T()("home.greeting.name", { name }) : "";
};

/** Greets the signed-in user for the time of day on their device. */
export const getGreeting = () => {
	const values = { name: greetingName() };
	const hour = new Date().getHours();

	if (hour < 12) return T()("home.greeting.morning", values);
	if (hour < 18) return T()("home.greeting.afternoon", values);
	return T()("home.greeting.evening", values);
};
