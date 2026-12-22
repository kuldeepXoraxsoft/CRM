-- Test traffic tracker: SMS test batches sent to a lead or an account.

CREATE TABLE "TrafficTest" (
    "id" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "trafficType" TEXT NOT NULL DEFAULT 'OTP',
    "smsSent" INTEGER NOT NULL DEFAULT 0,
    "smsDelivered" INTEGER NOT NULL DEFAULT 0,
    "testDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "result" TEXT NOT NULL DEFAULT 'In Progress',
    "notes" TEXT,
    "accountId" TEXT,
    "leadId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrafficTest_pkey" PRIMARY KEY ("id"),
    -- a test belongs to exactly one account OR one lead
    CONSTRAINT "TrafficTest_single_owner_check" CHECK (("accountId" IS NULL) <> ("leadId" IS NULL)),
    CONSTRAINT "TrafficTest_delivered_check" CHECK ("smsDelivered" >= 0 AND "smsDelivered" <= "smsSent")
);

CREATE INDEX "TrafficTest_accountId_testDate_idx" ON "TrafficTest"("accountId", "testDate");
CREATE INDEX "TrafficTest_leadId_testDate_idx" ON "TrafficTest"("leadId", "testDate");
CREATE INDEX "TrafficTest_createdById_idx" ON "TrafficTest"("createdById");

ALTER TABLE "TrafficTest" ADD CONSTRAINT "TrafficTest_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TrafficTest" ADD CONSTRAINT "TrafficTest_leadId_fkey"
  FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TrafficTest" ADD CONSTRAINT "TrafficTest_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
