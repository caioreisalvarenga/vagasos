CREATE TABLE "UserJobPreference" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "favorite" BOOLEAN NOT NULL DEFAULT false,
  "hidden" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserJobPreference_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserJobPreference_userId_jobId_key" ON "UserJobPreference"("userId", "jobId");
CREATE INDEX "UserJobPreference_userId_hidden_favorite_idx" ON "UserJobPreference"("userId", "hidden", "favorite");

ALTER TABLE "UserJobPreference" ADD CONSTRAINT "UserJobPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserJobPreference" ADD CONSTRAINT "UserJobPreference_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;
