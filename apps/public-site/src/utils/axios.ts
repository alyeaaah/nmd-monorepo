"use client";

import axios from "axios";
import { clientEnv } from "@/config/env";

// The session is an HttpOnly cookie set by the API on the shared parent
// domain; the browser attaches it, JavaScript never handles the token.
export const axiosInstance = axios.create({
  baseURL: clientEnv.API_URL,
  withCredentials: true,
});
