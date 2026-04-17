import { Injectable, NotFoundException } from "@nestjs/common";
import { Playground } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export type PaginatedPlaygrounds = {
  items: Playground[];
  total: number;
  page: number;
  limit: number;
  hasNextPage: boolean;
};

@Injectable()
export class PlaygroundsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(page: number, limit: number): Promise<PaginatedPlaygrounds> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const skip = (safePage - 1) * safeLimit;

    const where = { isApproved: true };

    const [items, total] = await Promise.all([
      this.prisma.playground.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: safeLimit
      }),
      this.prisma.playground.count({ where })
    ]);

    return {
      items,
      total,
      page: safePage,
      limit: safeLimit,
      hasNextPage: skip + items.length < total
    };
  }

  async findById(id: string): Promise<Playground> {
    const playground = await this.prisma.playground.findFirst({
      where: { id, isApproved: true }
    });

    if (!playground) {
      throw new NotFoundException("Playground not found");
    }

    return playground;
  }
}
