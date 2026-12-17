-- Add a nullable scope to monthly rosters. Existing rows remain intact and
-- retain a NULL scope, representing legacy/organization-wide rosters.
ALTER TABLE "Roster"
ADD COLUMN "scopeBrandProcessId" TEXT;

CREATE INDEX "Roster_scopeBrandProcessId_year_month_status_idx"
ON "Roster"("scopeBrandProcessId", "year", "month", "status");

ALTER TABLE "Roster"
ADD CONSTRAINT "Roster_scopeBrandProcessId_fkey"
FOREIGN KEY ("scopeBrandProcessId") REFERENCES "BrandProcess"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
