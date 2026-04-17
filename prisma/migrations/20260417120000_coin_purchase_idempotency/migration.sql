-- AlterTable
ALTER TABLE "CoinPurchase" ADD COLUMN "idempotencyKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "coin_purchase_user_idempotency" ON "CoinPurchase"("userId", "idempotencyKey");
