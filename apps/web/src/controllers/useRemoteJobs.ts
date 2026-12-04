import { useQuery } from "@tanstack/react-query";
import { api } from "../models/api";
import type { Job, RemoteJobFilter } from "../models/types";

export function useRemoteJobs(filter: RemoteJobFilter) {
  const params = new URLSearchParams();
  Object.entries(filter).forEach(([k, v]) => {
    if (v !== undefined && v !== "") params.set(k, String(v));
  });

  return useQuery({
    queryKey: ["remote-jobs", filter],
    queryFn: () => api<{ total: number; items: Job[] }>(`/api/jobs/remote?${params.toString()}`)
  });
}
