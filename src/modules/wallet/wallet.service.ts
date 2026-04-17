import {
  ConflictException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { CoinPurchaseStatus, Prisma, WalletLedgerType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export type PurchaseResult = {
  purchaseId: string;
  balance: number;
  idempotentReplay?: boolean;
};

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  async getWallet(userId: string) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      include: { ledgerItems: { orderBy: { createdAt: "desc" }, take: 20 } }
    });

    if (!wallet) {
      throw new NotFoundException("Wallet not found");
    }

    return wallet;
  }

  async purchasePackage(
    userId: string,
    packageId: string,
    idempotencyKey?: string | null
  ): Promise<PurchaseResult> {
    const key = idempotencyKey?.trim() || null;

    const selectedPackage = await this.prisma.coinPackage.findUnique({
      where: { id: packageId }
    });

    if (!selectedPackage || !selectedPackage.isActive) {
      throw new NotFoundException("Coin package not found");
    }

    if (key) {
      const existing = await this.prisma.coinPurchase.findFirst({
        where: { userId, idempotencyKey: key }
      });
      if (existing) {
        if (existing.packageId !== packageId) {
          throw new ConflictException(
            "Idempotency-Key was already used with a different package"
          );
        }
        const wallet = await this.prisma.wallet.findUnique({
          where: { userId }
        });
        return {
          purchaseId: existing.id,
          balance: wallet?.balance ?? 0,
          idempotentReplay: true
        };
      }
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const purchase = await tx.coinPurchase.create({
          data: {
            userId,
            packageId,
            idempotencyKey: key,
            fiatAmount: selectedPackage.fiatPrice,
            status: CoinPurchaseStatus.SUCCEEDED
          }
        });

        const wallet = await tx.wallet.upsert({
          where: { userId },
          update: { balance: { increment: selectedPackage.coinAmount } },
          create: { userId, balance: selectedPackage.coinAmount }
        });

        await tx.walletLedger.create({
          data: {
            walletId: wallet.id,
            type: WalletLedgerType.CREDIT,
            amount: selectedPackage.coinAmount,
            referenceType: "COIN_PURCHASE",
            referenceId: purchase.id
          }
        });

        return { purchaseId: purchase.id, balance: wallet.balance };
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002" &&
        key
      ) {
        const existing = await this.prisma.coinPurchase.findFirst({
          where: { userId, idempotencyKey: key }
        });
        if (existing && existing.packageId === packageId) {
          const wallet = await this.prisma.wallet.findUnique({
            where: { userId }
          });
          return {
            purchaseId: existing.id,
            balance: wallet?.balance ?? 0,
            idempotentReplay: true
          };
        }
        throw new ConflictException(
          "Idempotency-Key was already used with a different package"
        );
      }
      throw e;
    }
  }
}
