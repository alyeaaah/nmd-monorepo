interface ApiErrorResponse {
  response?: {
    data?: {
      error?: string;
    };
  };
}

interface ValidationErrorResponse {
  issues?: Array<{ message?: string }>;
}

export function getAuthErrorMessage(error: unknown) {
  const validationError = error as ValidationErrorResponse;
  if (Array.isArray(validationError.issues)) {
    return validationError.issues[0]?.message ?? "Please check the form and try again.";
  }

  const apiError = error as ApiErrorResponse;
  return apiError.response?.data?.error ?? "Something went wrong. Please try again.";
}

