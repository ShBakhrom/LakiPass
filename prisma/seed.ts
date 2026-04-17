import { PrismaClient, UserRole, UserStatus } from "@prisma/client";
import { hash } from "bcryptjs";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const defaultPasswordHash = await hash("Passw0rd!", 10);

  await prisma.coinPackage.createMany({
    data: [
      { coinAmount: 30, fiatPrice: 3.99, currency: "USD", isActive: true },
      { coinAmount: 50, fiatPrice: 5.99, currency: "USD", isActive: true },
      { coinAmount: 100, fiatPrice: 9.99, currency: "USD", isActive: true }
    ],
    skipDuplicates: true
  });

  const customer = await prisma.user.upsert({
    where: { email: "customer@lakipass.local" },
    update: {
      passwordHash: defaultPasswordHash,
      phone: "+998901111111",
      fullName: "Demo Customer",
      isProfileCompleted: true
    },
    create: {
      email: "customer@lakipass.local",
      phone: "+998901111111",
      fullName: "Demo Customer",
      isProfileCompleted: true,
      passwordHash: defaultPasswordHash,
      role: UserRole.CUSTOMER,
      status: UserStatus.ACTIVE,
      wallet: {
        create: {
          balance: 0
        }
      }
    }
  });

  await prisma.user.upsert({
    where: { email: "operator@lakipass.local" },
    update: {
      passwordHash: defaultPasswordHash,
      phone: "+998902222222",
      fullName: "Demo Operator",
      isProfileCompleted: true
    },
    create: {
      email: "operator@lakipass.local",
      phone: "+998902222222",
      fullName: "Demo Operator",
      isProfileCompleted: true,
      passwordHash: defaultPasswordHash,
      role: UserRole.OPERATOR_STAFF,
      status: UserStatus.ACTIVE
    }
  });

  await prisma.user.upsert({
    where: { email: "admin@lakipass.local" },
    update: {
      passwordHash: defaultPasswordHash,
      phone: "+998903333333",
      fullName: "Demo Admin",
      isProfileCompleted: true
    },
    create: {
      email: "admin@lakipass.local",
      phone: "+998903333333",
      fullName: "Demo Admin",
      isProfileCompleted: true,
      passwordHash: defaultPasswordHash,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE
    }
  });

  await prisma.playground.upsert({
    where: { id: "clz_lakipass_demo_pg_001" },
    update: {
      coinPrice: 12,
      isApproved: true
    },
    create: {
      id: "clz_lakipass_demo_pg_001",
      name: "Laki Demo Playground",
      description: "Seeded playground for local development",
      address: "Demo Street 1",
      coinPrice: 12,
      isApproved: true
    }
  });

  console.log("Seed complete.");
  console.log("Demo customer:", customer.email);
  console.log("Demo OTP phones: +998901111111, +998902222222, +998903333333");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
