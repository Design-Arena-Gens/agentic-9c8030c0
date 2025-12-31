import { z } from "zod";

export const followUpChannelSchema = z.enum(["EMAIL", "WHATSAPP", "BOTH"]);

export const appointmentPayloadSchema = z.object({
  patientName: z.string().min(1, "Patient name is required."),
  patientEmail: z.string().email("Please provide a valid email."),
  patientPhone: z
    .string()
    .optional()
    .transform((value) => value || undefined),
  appointmentDate: z
    .string()
    .min(1, "Appointment date is required.")
    .transform((value) => new Date(value)),
  reason: z
    .string()
    .optional()
    .transform((value) => value || null),
  notes: z
    .string()
    .optional()
    .transform((value) => value || null),
  followUpChannel: followUpChannelSchema,
  followUpScheduledFor: z
    .string()
    .optional()
    .transform((value) => (value ? new Date(value) : null)),
});

export const followUpRequestSchema = z.object({
  channel: followUpChannelSchema.optional(),
  template: z
    .string()
    .max(2000, "Message template is too long.")
    .optional()
    .transform((value) => value || undefined),
  notes: z
    .string()
    .max(2000, "Notes must be under 2000 characters.")
    .optional()
    .transform((value) => value || undefined),
});

export type FollowUpChannel = z.infer<typeof followUpChannelSchema>;
export type AppointmentPayload = z.infer<typeof appointmentPayloadSchema>;
export type FollowUpRequestPayload = z.infer<typeof followUpRequestSchema>;
