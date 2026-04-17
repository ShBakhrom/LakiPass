import { ConflictException, NotFoundException } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { PrismaService } from "../prisma/prisma.service";
import { WalletService } from "./wallet.service";

function p2002Error(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("unique", {
    code: "P2002",
    clientVersion: "test"
  });
}

describe("WalletService", () => {
  let service: WalletService;
  let prisma: {
    wallet: { findUnique: jest.Mock };
    coinPackage: { findUnique: jest.Mock };
    coinPurchase: { findFirst: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      wallet: { findUnique: jest.fn() },
      coinPackage: { findUnique: jest.fn() },
      coinPurchase: { findFirst: jest.fn() },
      $transaction: jest.fn()
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [WalletService, { provide: PrismaService, useValue: prisma }]
    }).compile();

    service = module.get(WalletService);
  });

  describe("getWallet", () => {
    it("throws when wallet missing", async () => {
      prisma.wallet.findUnique.mockResolvedValue(null);

      await expect(service.getWallet("u1")).rejects.toBeInstanceOf(
        NotFoundException
      );
    });

    it("returns wallet with ledger", async () => {
      const wallet = { id: "w1", userId: "u1", balance: 10 };
      prisma.wallet.findUnique.mockResolvedValue(wallet);

      await expect(service.getWallet("u1")).resolves.toBe(wallet);
    });
  });

  describe("purchasePackage", () => {
    const pkg = {
      id: "pkg1",
      coinAmount: 50,
      fiatPrice: new Decimal("5.99"),
      isActive: true
    };

    it("throws when package missing or inactive", async () => {
      prisma.coinPackage.findUnique.mockResolvedValue(null);

      await expect(
        service.purchasePackage("u1", "pkg1")
      ).rejects.toBeInstanceOf(NotFoundException);

      prisma.coinPackage.findUnique.mockResolvedValue({
        ...pkg,
        isActive: false
      });

      await expect(
        service.purchasePackage("u1", "pkg1")
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("creates purchase and credits wallet in a transaction", async () => {
      prisma.coinPackage.findUnique.mockResolvedValue(pkg);

      const tx = {
        coinPurchase: {
          create: jest.fn().mockResolvedValue({ id: "pur1" })
        },
        wallet: {
          upsert: jest
            .fn()
            .mockResolvedValue({ id: "w1", balance: 50, userId: "u1" })
        },
        walletLedger: { create: jest.fn().mockResolvedValue({}) }
      };

      prisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) =>
        fn(tx)
      );

      const result = await service.purchasePackage("u1", "pkg1");

      expect(result).toEqual({ purchaseId: "pur1", balance: 50 });
      expect(tx.coinPurchase.create).toHaveBeenCalled();
      expect(tx.wallet.upsert).toHaveBeenCalled();
      expect(tx.walletLedger.create).toHaveBeenCalled();
    });

    it("returns idempotent replay when key matches existing purchase", async () => {
      prisma.coinPackage.findUnique.mockResolvedValue(pkg);
      prisma.coinPurchase.findFirst.mockResolvedValue({
        id: "pur1",
        packageId: "pkg1"
      });
      prisma.wallet.findUnique.mockResolvedValue({ balance: 99 });

      const result = await service.purchasePackage("u1", "pkg1", "idem-1");

      expect(result).toEqual({
        purchaseId: "pur1",
        balance: 99,
        idempotentReplay: true
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("conflicts when idempotency key was used for another package", async () => {
      prisma.coinPackage.findUnique.mockResolvedValue(pkg);
      prisma.coinPurchase.findFirst.mockResolvedValue({
        id: "pur1",
        packageId: "other-pkg"
      });

      await expect(
        service.purchasePackage("u1", "pkg1", "idem-1")
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it("on P2002 replays when concurrent create races same idempotency key", async () => {
      prisma.coinPackage.findUnique.mockResolvedValue(pkg);
      prisma.coinPurchase.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: "pur1",
          packageId: "pkg1"
        });
      prisma.$transaction.mockRejectedValue(p2002Error());
      prisma.wallet.findUnique.mockResolvedValue({ balance: 50 });

      const result = await service.purchasePackage("u1", "pkg1", "idem-race");

      expect(result).toEqual({
        purchaseId: "pur1",
        balance: 50,
        idempotentReplay: true
      });
    });
  });
});
