-- Add fixed exceed amount for loan limits
ALTER TABLE "loan_config"
ADD COLUMN "exceedContributionAmount" DECIMAL(10,2);

