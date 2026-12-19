import type { AgentScreenResponse } from "@lucidcms/types";
import type z from "zod";
import type { agentScreenResponseSchema } from "./screen.js";

declare const response: AgentScreenResponse;

response satisfies z.input<typeof agentScreenResponseSchema>;
