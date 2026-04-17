import { UserRole, UserStatus } from "@prisma/client";
import { hash } from "bcryptjs";
import { PrismaService } from "../../src/modules/prisma/prisma.service";

export const E2E_PASSWORD = "TestPassw0rd!";
export const E2E_CUSTOMER_PHONE = "+998901111111";
export const E2E_OPERATOR_PHONE = "+998902222222";

export type E2EFixtureIds = {
  playgroundId: string;
  coinPackageId: string;
};

export async function seedE2eData(prisma: PrismaService): Promise<E2EFixtureIds> {
  const passwordHash = await hash(E2E_PASSWORD, 10);

  const playground = await prisma.playground.create({
    data: {
      name: "E2E Playground",
      address: "E2E Test Street 1",
      coinPrice: 12,
      isApproved: true
    }
  });

  const coinPackage = await prisma.coinPackage.create({
    data: {
      coinAmount: 50,
      fiatPrice: 5.99,
      currency: "USD",
      isActive: true
    }
  });

  await prisma.user.create({
    data: {
      phone: E2E_CUSTOMER_PHONE,
      email: "e2e-customer@test.local",
      fullName: "E2E Customer",
      isProfileCompleted: true,
      passwordHash,
      role: UserRole.CUSTOMER,
      status: UserStatus.ACTIVE,
      wallet: { create: { balance: 100 } }
    }
  });

  await prisma.user.create({
    data: {
      phone: E2E_OPERATOR_PHONE,
      email: "e2e-operator@test.local",
      fullName: "E2E Operator",
      isProfileCompleted: true,
      passwordHash,
      role: UserRole.OPERATOR_STAFF,
      status: UserStatus.ACTIVE
    }
  });

  return {
    playgroundId: playground.id,
    coinPackageId: coinPackage.id
  };
}
