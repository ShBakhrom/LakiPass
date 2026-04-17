import { NotFoundException } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { Playground } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { PlaygroundsService } from "./playgrounds.service";

describe("PlaygroundsService", () => {
  let service: PlaygroundsService;
  let prisma: {
    playground: {
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      playground: {
        findMany: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn()
      }
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlaygroundsService,
        { provide: PrismaService, useValue: prisma }
      ]
    }).compile();

    service = module.get(PlaygroundsService);
  });

  describe("findAll", () => {
    it("clamps page to at least 1 and limit to at most 100", async () => {
      prisma.playground.findMany.mockResolvedValue([]);
      prisma.playground.count.mockResolvedValue(0);

      await service.findAll(0, 500);

      expect(prisma.playground.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { isApproved: true },
          skip: 0,
          take: 100
        })
      );
    });

    it("returns pagination metadata and hasNextPage", async () => {
      const items = [{ id: "a" } as Playground];
      prisma.playground.findMany.mockResolvedValue(items);
      prisma.playground.count.mockResolvedValue(5);

      const result = await service.findAll(1, 2);

      expect(result).toEqual({
        items,
        total: 5,
        page: 1,
        limit: 2,
        hasNextPage: true
      });
    });

  });

  describe("findById", () => {
    it("returns playground when approved", async () => {
      const pg = { id: "x", isApproved: true } as Playground;
      prisma.playground.findFirst.mockResolvedValue(pg);

      await expect(service.findById("x")).resolves.toBe(pg);
      expect(prisma.playground.findFirst).toHaveBeenCalledWith({
        where: { id: "x", isApproved: true }
      });
    });

    it("throws NotFoundException when missing", async () => {
      prisma.playground.findFirst.mockResolvedValue(null);

      await expect(service.findById("missing")).rejects.toBeInstanceOf(
        NotFoundException
      );
    });
  });
});
