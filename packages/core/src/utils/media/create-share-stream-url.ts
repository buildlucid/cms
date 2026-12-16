import constants from "../../constants/constants.js";

/**
 * Builds the full URL for streaming shared media (image/video/audio preview).
 */
const createShareStreamUrl = (props: {
	token: string;
	host: string;
	image?: "poster" | "dark";
}) => {
	const url = `${props.host}${constants.paths.api}/v1/share/${props.token}/stream`;
	return props.image ? `${url}?${props.image}=true` : url;
};

export default createShareStreamUrl;
