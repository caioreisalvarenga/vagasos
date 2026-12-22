export type ApplicationStatus =
  | "NEW"
  | "ANALYZED"
  | "PDF_READY"
  | "QUEUED_APPLY"
  | "NEEDS_USER_ACTION"
  | "APPLIED"
  | "INTERVIEW"
  | "OFFER"
  | "REJECTED"
  | "WITHDRAWN"
  | "FAILED";

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface RemoteJobFilter {
  workMode: "REMOTE";
  query?: string;
  source?: string;
  minSalary?: number;
  maxSalary?: number;
  currency?: "BRL" | "USD" | "EUR";
  periodicity?: "MONTHLY" | "HOURLY" | "YEARLY";
  includeUndisclosedSalary: boolean;
  postedWithinHours?: number;
  postedAfter?: string;
  postedBefore?: string;
  sort: "recent" | "atsCompatibility";
  refresh?: boolean;
  showHidden?: boolean;
  favoritesOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export interface RemoteJobsResult {
  total: number;
  page: number;
  pageSize: number;
  items: Job[];
}

export interface Job {
  id: string;
  source: string;
  sourceUrl: string;
  company: string;
  title: string;
  description: string;
  workMode: "REMOTE";
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriodicity?: string | null;
  salaryDisclosed: boolean;
  postedAt?: string | null;
  atsScore?: number | null;
  atsCvLang?: "pt" | "en" | null;
  analysisScore?: number | null;
  isFavorite?: boolean;
  isHidden?: boolean;
}

export const JOB_SOURCE_OPTIONS = [
  { value: "indeed", label: "Indeed" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "glassdoor", label: "Glassdoor" },
  { value: "google", label: "Google Jobs" },
  { value: "zip_recruiter", label: "ZipRecruiter" },
  { value: "gupy", label: "Gupy" },
  { value: "programathor", label: "Programathor" },
  { value: "remotar", label: "Remotar" },
  { value: "remotive", label: "Remotive" },
  { value: "remoteok", label: "RemoteOK" },
  { value: "himalayas", label: "Himalayas" },
  { value: "jobicy", label: "Jobicy" },
  { value: "working_nomads", label: "Working Nomads" },
  { value: "weworkremotely", label: "We Work Remotely" },
  { value: "greenhouse", label: "Greenhouse (boards)" },
  { value: "lever", label: "Lever (boards)" },
  { value: "ashby", label: "Ashby (boards)" },
  { value: "workable", label: "Workable (boards)" },
  { value: "smartrecruiters", label: "SmartRecruiters (boards)" },
  { value: "personio", label: "Personio (boards)" },
  { value: "breezyhr", label: "BreezyHR (boards)" },
  { value: "adzuna", label: "Adzuna" },
  { value: "jooble", label: "Jooble" },
  { value: "jsearch", label: "JSearch" }
] as const;

export interface ApplicationEvent {
  id: string;
  fromStatus?: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  actor: "USER" | "SYSTEM" | "WORKER";
  reason?: string | null;
  createdAt: string;
}

export interface Application {
  id: string;
  jobId: string;
  status: ApplicationStatus;
  appliedAt?: string | null;
  sourcePortal: string;
  salaryExpected?: number | null;
  notes?: string | null;
  nextStepAt?: string | null;
  job: Job;
  resume?: { id: string; fileName: string } | null;
  events?: ApplicationEvent[];
}
