import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generateOrderExport } from "@/lib/export";

const querySchema = z.object({
  format: z.enum(["pdf", "png"]),
});

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role === "NONE") {
    return Response.json({ error: "Forbidden", code: "NO_ROLE" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const parsed = querySchema.safeParse({ format: searchParams.get("format") });
  if (!parsed.success) {
    return Response.json(
      {
        error: "Invalid format. Use ?format=pdf or ?format=png",
        code: "INVALID_FORMAT",
      },
      { status: 400 }
    );
  }

  const { format } = parsed.data;

  const order = await prisma.order.findUnique({
    where: { id: params.id },
    select: { id: true },
  });

  if (!order) {
    return Response.json({ error: "Order not found", code: "NOT_FOUND" }, { status: 404 });
  }

  try {
    const buffer = await generateOrderExport(params.id, format);

    const contentType = format === "pdf" ? "application/pdf" : "image/png";
    const filename = `order-${params.id}.${format}`;

    return new Response(buffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": buffer.length.toString(),
      },
    });
  } catch (err) {
    console.error("Export failed:", err);
    return Response.json(
      { error: "Export generation failed", code: "EXPORT_FAILED" },
      { status: 500 }
    );
  }
}
