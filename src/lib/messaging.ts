import nodemailer, { Transporter } from "nodemailer";
import twilio, { Twilio } from "twilio";
import dayjs from "dayjs";
import { Appointment } from "@prisma/client";
import { FollowUpChannel } from "./validation";

const twilioAccountSid = process.env.TWILIO_ACCOUNT_SID ?? "";
const twilioAuthToken = process.env.TWILIO_AUTH_TOKEN ?? "";
const twilioWhatsappFrom = process.env.TWILIO_WHATSAPP_FROM ?? "";

const smtpHost = process.env.SMTP_HOST ?? "";
const smtpPort = Number(process.env.SMTP_PORT ?? "587");
const smtpUser = process.env.SMTP_USER ?? "";
const smtpPassword = process.env.SMTP_PASSWORD ?? "";
const emailFrom = process.env.EMAIL_FROM ?? "no-reply@clinic.local";

const isTwilioConfigured =
  Boolean(twilioAccountSid) &&
  Boolean(twilioAuthToken) &&
  Boolean(twilioWhatsappFrom);

const isEmailConfigured = Boolean(smtpHost) && Boolean(smtpUser);

let twilioClient: Twilio | null = null;

if (isTwilioConfigured) {
  twilioClient = twilio(twilioAccountSid, twilioAuthToken);
}

let transporter: Transporter | null = null;

if (isEmailConfigured) {
  transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: smtpPassword
      ? {
          user: smtpUser,
          pass: smtpPassword,
        }
      : undefined,
  });
}

const deriveDefaultTemplate = (appointment: Appointment) => {
  const appointmentDate = dayjs(appointment.appointmentDate).format(
    "dddd, MMMM D [at] h:mm A",
  );
  return `Hi ${appointment.patientName},

Thank you for visiting our clinic. This is a quick follow-up regarding your appointment on ${appointmentDate}.

Let us know if you have any questions or need to schedule anything else.

Warmly,
Clinic Care Team`;
};

const toWhatsappRecipient = (recipient?: string | null) => {
  if (!recipient) {
    return null;
  }
  const cleaned = recipient.replace(/[^+\d]/g, "");
  if (!cleaned) {
    return null;
  }
  return cleaned.startsWith("whatsapp:")
    ? cleaned
    : `whatsapp:${cleaned.startsWith("+") ? cleaned : `+${cleaned}`}`;
};

type FollowUpResult = {
  channel: FollowUpChannel;
  success: boolean;
  message: string;
};

type FollowUpOutcome = {
  status: "SENT" | "FAILED";
  sentAt: Date | null;
  results: FollowUpResult[];
};

const sendWhatsApp = async (
  appointment: Appointment,
  body: string,
): Promise<FollowUpResult> => {
  const recipient = toWhatsappRecipient(appointment.patientPhone);
  if (!recipient) {
    return {
      channel: "WHATSAPP",
      success: false,
      message: "Missing patient phone number.",
    };
  }

  if (!isTwilioConfigured || !twilioClient) {
    console.info(
      "[whatsapp:simulation]",
      recipient,
      body.replace(/\n/g, " "),
    );
    return {
      channel: "WHATSAPP",
      success: true,
      message: "Simulated WhatsApp delivery (Twilio not configured).",
    };
  }

  await twilioClient.messages.create({
    from: twilioWhatsappFrom,
    to: recipient,
    body,
  });

  return {
    channel: "WHATSAPP",
    success: true,
    message: "WhatsApp message sent via Twilio.",
  };
};

const sendEmail = async (
  appointment: Appointment,
  subject: string,
  text: string,
): Promise<FollowUpResult> => {
  if (!isEmailConfigured || !transporter) {
    console.info(
      "[email:simulation]",
      appointment.patientEmail,
      subject,
      text.replace(/\n/g, " "),
    );
    return {
      channel: "EMAIL",
      success: true,
      message: "Simulated email delivery (SMTP not configured).",
    };
  }

  await transporter.sendMail({
    from: emailFrom,
    to: appointment.patientEmail,
    subject,
    text,
  });

  return {
    channel: "EMAIL",
    success: true,
    message: "Email sent via SMTP transporter.",
  };
};

export async function sendFollowUpMessage(
  appointment: Appointment,
  options: {
    channel: FollowUpChannel;
    template?: string;
  },
): Promise<FollowUpOutcome> {
  const message =
    options.template && options.template.trim().length > 0
      ? options.template.trim()
      : deriveDefaultTemplate(appointment);

  const channels: FollowUpChannel[] =
    options.channel === "BOTH" ? ["EMAIL", "WHATSAPP"] : [options.channel];

  const results: FollowUpResult[] = [];

  for (const channel of channels) {
    if (channel === "EMAIL") {
      const emailResult = await sendEmail(
        appointment,
        `Follow-up from your clinic visit`,
        message,
      );
      results.push(emailResult);
    }

    if (channel === "WHATSAPP") {
      const whatsappResult = await sendWhatsApp(appointment, message);
      results.push(whatsappResult);
    }
  }

  const hasSuccess = results.some((result) => result.success);
  return {
    status: hasSuccess ? "SENT" : "FAILED",
    sentAt: hasSuccess ? new Date() : null,
    results,
  };
}
