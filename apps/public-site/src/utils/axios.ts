"use client";

import axios from "axios";
import { getSessionToken } from "@repo/ui";
import { clientEnv } from "@/config/env";

export const axiosInstance = axios.create({
  baseURL: clientEnv.API_URL,
});

axiosInstance.interceptors.request.use((config) => {
  const token = getSessionToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

