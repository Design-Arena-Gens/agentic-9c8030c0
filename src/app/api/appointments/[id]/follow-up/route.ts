import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  FollowUpChannel,
  followUpChannelSchema,
  followUpRequestSchema,
} from "@/lib/validation";
import { sendFollowUpMessage } from "@/lib/messaging";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const appointment = await prisma.appointment.findUnique({
    where: { id },
  });

  if (!appointment) {
    return NextResponse.json(
      { message: "Appointment not found." },
      { status: 404 },
    );
  }

  const rawBody = await request.json().catch(() => ({}));
  const parsed = followUpRequestSchema.safeParse(rawBody);

  if (!parsed.success) {
    return NextResponse.json(
      {
        message: "Invalid follow-up payload.",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const channel =
    (parsed.data.channel ?? appointment.followUpChannel) as FollowUpChannel;

  if (!followUpChannelSchema.options.includes(channel)) {
    return NextResponse.json(
      { message: "Unsupported follow-up channel." },
      { status: 400 },
    );
  }

  try {
    const outcome = await sendFollowUpMessage(appointment, {
      channel,
      template: parsed.data.template,
    });

    const updatedAppointment = await prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        followUpStatus: outcome.status,
        followUpSentAt: outcome.sentAt,
        notes: parsed.data.notes ?? appointment.notes,
      },
    });

    return NextResponse.json({
      message: "Follow-up processed.",
      outcome,
      appointment: {
        ...updatedAppointment,
        appointmentDate: updatedAppointment.appointmentDate.toISOString(),
        createdAt: updatedAppointment.createdAt.toISOString(),
        updatedAt: updatedAppointment.updatedAt.toISOString(),
        followUpSentAt: updatedAppointment.followUpSentAt
          ? updatedAppointment.followUpSentAt.toISOString()
          : null,
        followUpScheduledFor: updatedAppointment.followUpScheduledFor
          ? updatedAppointment.followUpScheduledFor.toISOString()
          : null,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to send follow-up.";

    await prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        followUpStatus: "FAILED",
      },
    });

    return NextResponse.json(
      {
        message,
      },
      { status: 500 },
    );
  }
}
