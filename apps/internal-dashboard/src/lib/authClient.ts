import { authApi } from "@repo/shared-schema/v1/auth";
import { createAuthenticatedZodiosClient } from "./apiClient";

export const authClient = createAuthenticatedZodiosClient(authApi);
