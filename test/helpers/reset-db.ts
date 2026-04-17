import { PrismaService } from "../../src/modules/prisma/prisma.service";

/**
 * Deletes all application data in FK-safe order. Use only against a dedicated test database.
 */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$transaction([
    prisma.review.deleteMany(),
    prisma.entryEvent.deleteMany(),
    prisma.qrSession.deleteMany(),
    prisma.walletLedger.deleteMany(),
    prisma.coinPurchase.deleteMany(),
    prisma.wallet.deleteMany(),
    prisma.user.deleteMany(),
    prisma.playground.deleteMany(),
    prisma.coinPackage.deleteMany()
  ]);
}
