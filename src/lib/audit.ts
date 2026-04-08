import { prisma } from "@/lib/db";

export async function createAuditLog(params: {
  actor: string;
  action: string;
  target: string;
  before?: object;
  after?: object;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actor: params.actor,
      action: params.action,
      target: params.target,
      before: params.before ? JSON.stringify(params.before) : null,
      after: params.after ? JSON.stringify(params.after) : null,
    },
  });
}
