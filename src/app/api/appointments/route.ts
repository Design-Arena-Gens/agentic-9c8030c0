import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  appointmentPayloadSchema,
  followUpChannelSchema,
} from "@/lib/validation";

export async function GET() {
  const appointments = await prisma.appointment.findMany({
    orderBy: [{ appointmentDate: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({
    appointments: appointments.map((appointment) => ({
      ...appointment,
      appointmentDate: appointment.appointmentDate.toISOString(),
      createdAt: appointment.createdAt.toISOString(),
      updatedAt: appointment.updatedAt.toISOString(),
      followUpSentAt: appointment.followUpSentAt
        ? appointment.followUpSentAt.toISOString()
        : null,
      followUpScheduledFor: appointment.followUpScheduledFor
        ? appointment.followUpScheduledFor.toISOString()
        : null,
    })),
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);

  const parsed = appointmentPayloadSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        message: "Invalid appointment payload.",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const {
    appointmentDate,
    followUpScheduledFor,
    followUpChannel,
    ...rest
  } = parsed.data;

  if (followUpChannel !== "EMAIL" && !rest.patientPhone) {
    return NextResponse.json(
      {
        message:
          "A patient phone number is required to send WhatsApp follow-ups.",
        fields: { patientPhone: ["Phone number is required for WhatsApp."] },
      },
      { status: 400 },
    );
  }

  if (!followUpChannelSchema.options.includes(followUpChannel)) {
    return NextResponse.json(
      { message: "Unsupported follow-up channel." },
      { status: 400 },
    );
  }

  const appointment = await prisma.appointment.create({
    data: {
      ...rest,
      followUpChannel,
      appointmentDate,
      followUpScheduledFor,
      followUpStatus: followUpScheduledFor ? "SCHEDULED" : "PENDING",
    },
  });

  return NextResponse.json(
    {
      appointment: {
        ...appointment,
        appointmentDate: appointment.appointmentDate.toISOString(),
        createdAt: appointment.createdAt.toISOString(),
        updatedAt: appointment.updatedAt.toISOString(),
        followUpSentAt: appointment.followUpSentAt
          ? appointment.followUpSentAt.toISOString()
          : null,
        followUpScheduledFor: appointment.followUpScheduledFor
          ? appointment.followUpScheduledFor.toISOString()
          : null,
      },
    },
    { status: 201 },
  );
}
