import axios from "axios";
import { ZodiosError } from "@zodios/core";

export type DashboardApiErrorKind =
  | "validation"
  | "unauthorized"
  | "forbidden"
  | "notFound"
  | "catalogUnavailable"
  | "conflict"
  | "retryable"
  | "schema"
  | "unknown";

export type DashboardApiError = {
  kind: DashboardApiErrorKind;
  status?: number;
  code?: string;
  message: string;
  issues?: unknown;
};

type ErrorBody = {
  error?: string;
  message?: string;
  issues?: unknown;
};

function errorBodyMessage(body: unknown) {
  if (!body || typeof body !== "object") return undefined;
  const candidate = body as ErrorBody;
  return candidate.error ?? candidate.message;
}

function errorBodyIssues(body: unknown) {
  if (!body || typeof body !== "object") return undefined;
  return (body as ErrorBody).issues;
}

export function toDashboardApiError(error: unknown): DashboardApiError {
  if (error instanceof ZodiosError) {
    return {
      kind: "schema",
      message: "The server response did not match the expected schema.",
      issues: error.cause
    };
  }

  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const body = error.response?.data;
    const message = errorBodyMessage(body);

    if (!status) {
      return {
        kind: "retryable",
        message: "The network request failed. Please check your connection and try again."
      };
    }

    if (status === 400) {
      return {
        kind: "validation",
        status,
        message: message ?? "Please check the submitted values.",
        issues: errorBodyIssues(body)
      };
    }

    if (status === 403) {
      return {
        kind: "forbidden",
        status,
        message: message ?? "You do not have permission to perform this action."
      };
    }

    if (status === 401) {
      return {
        kind: "unauthorized",
        status,
        message: message ?? "Your session is no longer valid. Please sign in again."
      };
    }

    if (status === 404 && body?.code === "CATALOG_UNAVAILABLE") {
      return { kind: "catalogUnavailable", status, message: "The catalog is hidden or unavailable. Your unsaved changes have not been submitted." };
    }

    if (status === 404) {
      return {
        kind: "notFound",
        status,
        message: message ?? "The requested role was not found."
      };
    }

    if (status === 409) {
      return {
        kind: "conflict",
        status,
        code: typeof body?.code === "string" ? body.code : undefined,
        message: message ?? "This role is protected or assigned and cannot be changed."
      };
    }

    if (status >= 500) {
      return {
        kind: "retryable",
        status,
        message: message ?? "The server could not complete the request. Please try again."
      };
    }

    return {
      kind: "unknown",
      status,
      message: message ?? error.message ?? "The request failed."
    };
  }

  return {
    kind: "unknown",
    message: error instanceof Error ? error.message : "Something went wrong."
  };
}
