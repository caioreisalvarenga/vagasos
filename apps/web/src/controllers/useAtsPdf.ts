import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../models/api";

export function useAtsPdf() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) =>
      api<{ analysis: any; resume: { id: string; fileName: string } }>("/api/ats/analyze", {
        method: "POST",
        body: JSON.stringify({ jobId })
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["applications"] });
      qc.invalidateQueries({ queryKey: ["remote-jobs"] });
    }
  });
}
