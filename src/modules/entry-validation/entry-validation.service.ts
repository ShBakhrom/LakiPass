import { Injectable } from "@nestjs/common";
import { EntryResult, QrSessionStatus, WalletLedgerType } from "@prisma/client";
import { createHash } from "crypto";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class EntryValidationService {
  constructor(private readonly prisma: PrismaService) {}

  async validate(qrPayload: string, operatorUserId: string) {
    const [sessionId, nonce] = qrPayload.split(".");

    if (!sessionId || !nonce) {
      return { result: EntryResult.INVALID_QR };
    }

    const nonceHash = createHash("sha256").update(nonce).digest("hex");

    return this.prisma.$transaction(async (tx) => {
      const session = await tx.qrSession.findUnique({
        where: { id: sessionId },
        include: { playground: true, user: true }
      });

      if (!session || session.nonceHash !== nonceHash) {
        return { result: EntryResult.INVALID_QR };
      }

      if (session.status === QrSessionStatus.USED || session.usedAt) {
        await tx.entryEvent.create({
          data: {
            qrSessionId: session.id,
            userId: session.userId,
            playgroundId: session.playgroundId,
            operatorUserId,
            result: EntryResult.REUSED_QR,
            reasonCode: "QR_ALREADY_USED"
          }
        });
        return { result: EntryResult.REUSED_QR };
      }

      if (session.expiresAt.getTime() < Date.now()) {
        await tx.qrSession.update({
          where: { id: session.id },
          data: { status: QrSessionStatus.EXPIRED }
        });
        await tx.entryEvent.create({
          data: {
            qrSessionId: session.id,
            userId: session.userId,
            playgroundId: session.playgroundId,
            operatorUserId,
            result: EntryResult.EXPIRED_QR,
            reasonCode: "QR_EXPIRED"
          }
        });
        return { result: EntryResult.EXPIRED_QR };
      }

      const wallet = await tx.wallet.findUnique({
        where: { userId: session.userId }
      });

      const requiredCoins = session.playground.coinPrice;
      if (!wallet || wallet.balance < requiredCoins) {
        await tx.entryEvent.create({
          data: {
            qrSessionId: session.id,
            userId: session.userId,
            playgroundId: session.playgroundId,
            operatorUserId,
            result: EntryResult.INSUFFICIENT_BALANCE,
            reasonCode: "INSUFFICIENT_COINS"
          }
        });
        return { result: EntryResult.INSUFFICIENT_BALANCE };
      }

      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balance: { decrement: requiredCoins } }
      });

      await tx.walletLedger.create({
        data: {
          walletId: wallet.id,
          type: WalletLedgerType.DEBIT,
          amount: requiredCoins,
          referenceType: "ENTRY_EVENT",
          referenceId: session.id
        }
      });

      await tx.qrSession.update({
        where: { id: session.id },
        data: {
          status: QrSessionStatus.USED,
          usedAt: new Date()
        }
      });

      await tx.entryEvent.create({
        data: {
          qrSessionId: session.id,
          userId: session.userId,
          playgroundId: session.playgroundId,
          operatorUserId,
          result: EntryResult.SUCCESS,
          coinsDeducted: requiredCoins
        }
      });

      return {
        result: EntryResult.SUCCESS,
        deductedCoins: requiredCoins
      };
    });
  }
}
