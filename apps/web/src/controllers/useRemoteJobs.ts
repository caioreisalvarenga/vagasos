import { useQuery } from "@tanstack/react-query";
import { api } from "../models/api";
import type { RemoteJobFilter, RemoteJobsResult } from "../models/types";

export function useRemoteJobs(filter: RemoteJobFilter) {
  const params = new URLSearchParams();
  Object.entries(filter).forEach(([k, v]) => {
    if (v !== undefined && v !== "") params.set(k, String(v));
  });

  return useQuery({
    queryKey: ["remote-jobs", filter],
    queryFn: () => api<RemoteJobsResult>(`/api/jobs/remote?${params.toString()}`),
    placeholderData: (prev) => prev
  });
}
