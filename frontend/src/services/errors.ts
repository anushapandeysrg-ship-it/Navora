import { AxiosError } from 'axios';

interface ApiFailure {
  error?: string;
  details?: { path: string[]; message: string }[];
}

export function errorMessage(err: unknown) {
  const data = (err as AxiosError<ApiFailure>).response?.data;
  const issue = Array.isArray(data?.details) ? data.details[0] : undefined;
  if (issue) return `${issue.path.join('.')}: ${issue.message}`;
  return data?.error ?? 'Something went wrong. Please try again.';
}
