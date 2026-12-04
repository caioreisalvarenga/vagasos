import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../models/api";
import type { Application, ApplicationStatus } from "../models/types";

export function useApplications() {
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["applications"],
    queryFn: () => api<{ items: Application[]; metrics: any }>("/api/applications")
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status, reason }: { id: string; status: ApplicationStatus; reason?: string }) =>
      api(`/api/applications/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, reason })
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["applications"] })
  });

  return { ...list, updateStatus };
}
