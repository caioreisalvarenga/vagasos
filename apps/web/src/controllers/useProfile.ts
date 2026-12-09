import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../models/api";

export interface CandidateProfile {
  id: string;
  userId: string;
  headline?: string | null;
  location?: string | null;
  skills: string[];
  baseResume: string;
  baseResumeEn: string;
  preferences?: {
    resumeFileNamePt?: string;
    resumeFileNameEn?: string;
  } | null;
}

export function useProfile() {
  const qc = useQueryClient();
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api<{ profile: CandidateProfile; resumeFiles?: { pt: boolean; en: boolean } }>("/api/profile")
  });

  const save = useMutation({
    mutationFn: (data: Partial<Pick<CandidateProfile, "baseResume" | "skills" | "headline" | "location">>) =>
      api<{ profile: CandidateProfile }>("/api/profile", { method: "PUT", body: JSON.stringify(data) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["remote-jobs"] });
    }
  });

  const uploadCv = useMutation({
    mutationFn: ({ file, lang }: { file: File; lang: "pt" | "en" }) => {
      const fd = new FormData();
      fd.append("file", file);
      return api<{ profile: CandidateProfile; extractedChars: number; lang: "pt" | "en"; fileName?: string }>(`/api/profile/upload-cv?lang=${lang}`, {
        method: "POST",
        body: fd
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["remote-jobs"] });
    }
  });

  return { ...profile, save, uploadCv };
}
