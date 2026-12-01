
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;

  console.log("PASS: Database connectivity");

  const rollback = new Error("TEST_ROLLBACK");

  try {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: "Test User",
          email: `${randomUUID()}@example.invalid`,
          passwordHash: "TEST_ONLY",
        },
      });

      assert.equal(user.dailyAvailableMinutes, 240);

      console.log("PASS: User creation");
      console.log("PASS: Default daily minutes = 240");

      const mainTask = await tx.task.create({
        data: {
          userId: user.id,
          title: "Complete Project",
          deadline: new Date("2030-01-01T18:00:00Z"),
        },
      });

      const subtask = await tx.task.create({
        data: {
          userId: user.id,
          parentTaskId: mainTask.id,
          title: "Database Setup",
          deadline: mainTask.deadline,
          estimatedMinutes: 60,
        },
      });

      const owner = await tx.user.findUniqueOrThrow({
        where: { id: user.id },
        include: { tasks: true },
      });

      assert.equal(owner.tasks.length, 2);

      console.log("PASS: User-Task relationship");

      const parent = await tx.task.findUniqueOrThrow({
        where: { id: mainTask.id },
        include: { subtasks: true },
      });

      assert.equal(parent.subtasks.length, 1);
      assert.equal(parent.subtasks[0]?.id, subtask.id);

      console.log("PASS: Task-Subtask relationship");

      const plan = await tx.planItem.create({
        data: {
          userId: user.id,
          taskId: subtask.id,
          plannedStart: new Date("2030-01-01T09:00:00Z"),
          plannedEnd: new Date("2030-01-01T10:00:00Z"),
          planVersion: 1,
        },
      });

      const task = await tx.task.findUniqueOrThrow({
        where: { id: subtask.id },
        include: { planItems: true },
      });

      assert.equal(task.planItems.length, 1);
      assert.equal(task.planItems[0]?.id, plan.id);

      console.log("PASS: Task-PlanItem relationship");

      const userWithPlans = await tx.user.findUniqueOrThrow({
        where: { id: user.id },
        include: { planItems: true },
      });

      assert.equal(userWithPlans.planItems[0]?.id, plan.id);

      console.log("PASS: User-PlanItem relationship");

      throw rollback;
    }, { timeout: 30000 });
  } catch (error) {
    if (error !== rollback) {
      throw error;
    }

    console.log("PASS: Test transaction rolled back");
  }

  console.log("SUCCESS: All database relationship tests passed");
}

main()
  .catch((error) => {
    console.error("FAIL:", error instanceof Error ? error.name : "Unknown error");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
