"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { z } from "zod";
import { followUpChannelSchema } from "@/lib/validation";

dayjs.extend(relativeTime);

type ApiAppointment = {
  id: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string | null;
  appointmentDate: string;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
  followUpChannel: string;
  followUpStatus: string;
  notes: string | null;
  followUpSentAt: string | null;
  followUpScheduledFor: string | null;
};

type ApiError = {
  message: string;
  fields?: Record<string, string[]>;
};

const fetcher = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Failed to load appointments");
  }
  return (await response.json()) as { appointments: ApiAppointment[] };
};

const followUpChannels = [
  { value: "EMAIL", label: "Email" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "BOTH", label: "Email + WhatsApp" },
];

const appointmentFormSchema = z.object({
  patientName: z.string().min(1),
  patientEmail: z.string().email(),
  patientPhone: z.string().optional(),
  appointmentDate: z.string().min(1),
  reason: z.string().optional(),
  notes: z.string().optional(),
  followUpChannel: followUpChannelSchema,
  followUpScheduledFor: z.string().optional(),
});

const followUpRequestSchema = z.object({
  channel: followUpChannelSchema.optional(),
  template: z.string().max(2000).optional(),
  notes: z.string().max(1000).optional(),
});

export function AppointmentDashboard() {
  const { data, error, isLoading, mutate } = useSWR(
    "/api/appointments",
    fetcher,
    {
      refreshInterval: 15000,
    },
  );
  const [formError, setFormError] = useState<ApiError | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [followUpState, setFollowUpState] = useState<Record<
    string,
    { isOpen: boolean; isSubmitting: boolean; error: string | null }
  >>({});

  const appointments = useMemo(() => data?.appointments ?? [], [data]);

  const handleSubmit: React.FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    setFormError(null);
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const payload = {
      patientName: formData.get("patientName")?.toString() ?? "",
      patientEmail: formData.get("patientEmail")?.toString() ?? "",
      patientPhone: formData.get("patientPhone")?.toString(),
      appointmentDate: formData.get("appointmentDate")?.toString() ?? "",
      reason: formData.get("reason")?.toString(),
      notes: formData.get("notes")?.toString(),
      followUpChannel: formData.get("followUpChannel")?.toString() ?? "EMAIL",
      followUpScheduledFor:
        formData.get("followUpScheduledFor")?.toString() ?? undefined,
    };

    const parsed = appointmentFormSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError({
        message: "Please review the highlighted fields.",
        fields: parsed.error.flatten().fieldErrors,
      });
      setIsSubmitting(false);
      return;
    }

    const response = await fetch("/api/appointments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(parsed.data),
    });

    if (!response.ok) {
      const body = (await response.json()) as ApiError;
      setFormError(body);
    } else {
      event.currentTarget.reset();
      await mutate();
    }

    setIsSubmitting(false);
  };

  const toggleFollowUp = (id: string) => {
    setFollowUpState((prev) => ({
      ...prev,
      [id]: {
        isOpen: !prev[id]?.isOpen,
        isSubmitting: false,
        error: null,
      },
    }));
  };

  const handleFollowUp = async (id: string, form: HTMLFormElement) => {
    setFollowUpState((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? {}), isSubmitting: true, error: null },
    }));

    const formData = new FormData(form);
    const payload = {
      channel: formData.get("channel")?.toString(),
      template: formData.get("template")?.toString(),
      notes: formData.get("notes")?.toString(),
    };

    const parsed = followUpRequestSchema.safeParse(payload);
    if (!parsed.success) {
      setFollowUpState((prev) => ({
        ...prev,
        [id]: {
          ...(prev[id] ?? {}),
          isSubmitting: false,
          error: "Please provide valid follow-up details.",
        },
      }));
      return;
    }

    const response = await fetch(`/api/appointments/${id}/follow-up`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(parsed.data),
    });

    if (!response.ok) {
      const body = (await response.json()) as ApiError;
      setFollowUpState((prev) => ({
        ...prev,
        [id]: {
          ...(prev[id] ?? {}),
          isSubmitting: false,
          error: body.message ?? "Failed to send follow-up.",
        },
      }));
      return;
    }

    setFollowUpState((prev) => ({
      ...prev,
      [id]: {
        isOpen: false,
        isSubmitting: false,
        error: null,
      },
    }));

    await mutate();
  };

  return (
    <div className="space-y-10">
      <section className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800">
        <header className="mb-6">
          <h2 className="text-xl font-semibold">Book a new appointment</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Capture patient details, preferred slot, and follow-up preferences.
          </p>
        </header>
        {formError && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
            {formError.message}
          </div>
        )}
        <form className="grid gap-4 md:grid-cols-2" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-600 dark:text-slate-200">
              Patient name
            </label>
            <input
              name="patientName"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950"
              placeholder="Jane Doe"
              required
            />
            {formError?.fields?.patientName && (
              <p className="text-xs text-red-500">{formError.fields.patientName[0]}</p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-600 dark:text-slate-200">
              Patient email
            </label>
            <input
              name="patientEmail"
              type="email"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950"
              placeholder="jane.doe@example.com"
              required
            />
            {formError?.fields?.patientEmail && (
              <p className="text-xs text-red-500">{formError.fields.patientEmail[0]}</p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-600 dark:text-slate-200">
              Patient phone (WhatsApp-capable)
            </label>
            <input
              name="patientPhone"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950"
              placeholder="+1 555 555 5555"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-600 dark:text-slate-200">
              Appointment date &amp; time
            </label>
            <input
              name="appointmentDate"
              type="datetime-local"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950"
              required
            />
            {formError?.fields?.appointmentDate && (
              <p className="text-xs text-red-500">
                {formError.fields.appointmentDate[0]}
              </p>
            )}
          </div>
          <div className="md:col-span-2 flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-600 dark:text-slate-200">
              Reason for visit
            </label>
            <textarea
              name="reason"
              className="min-h-[80px] rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950"
              placeholder="Annual check-up, follow-up on lab results, etc."
            />
          </div>
          <div className="md:col-span-2 flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-600 dark:text-slate-200">
              Internal notes
            </label>
            <textarea
              name="notes"
              className="min-h-[80px] rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950"
              placeholder="Insurance details, provider preferences, reminders..."
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-600 dark:text-slate-200">
              Follow-up channel
            </label>
            <select
              name="followUpChannel"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950"
              defaultValue="EMAIL"
            >
              {followUpChannels.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-600 dark:text-slate-200">
              Schedule follow-up (optional)
            </label>
            <input
              name="followUpScheduledFor"
              type="datetime-local"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-400"
            >
              {isSubmitting ? "Saving..." : "Book appointment"}
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">
              Upcoming appointments &amp; follow-ups
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Track booking status, follow-up plans, and patient touch points.
            </p>
          </div>
        </header>
        {isLoading && (
          <div className="rounded-3xl bg-white p-8 text-sm text-slate-500 shadow-sm ring-1 ring-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800">
            Loading appointments...
          </div>
        )}
        {error && (
          <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-sm text-red-600 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
            Failed to load appointments. Please refresh the page.
          </div>
        )}
        {!isLoading && !error && appointments.length === 0 && (
          <div className="rounded-3xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm ring-1 ring-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800">
            No appointments yet. Start by creating one above.
          </div>
        )}
        <div className="space-y-4">
          {appointments.map((appointment) => {
            const followUp = followUpState[appointment.id] ?? {
              isOpen: false,
              isSubmitting: false,
              error: null,
            };
            return (
              <article
                key={appointment.id}
                className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-[1px] hover:shadow-md dark:bg-slate-900 dark:ring-slate-800"
              >
                <div className="flex flex-col gap-4 md:flex-row md:justify-between md:gap-6">
                  <div className="space-y-2">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {appointment.patientName}
                    </h3>
                    <div className="flex flex-wrap gap-3 text-sm text-slate-500 dark:text-slate-400">
                      <span>
                        {dayjs(appointment.appointmentDate).format(
                          "MMM D, YYYY • h:mm A",
                        )}
                      </span>
                      <span>•</span>
                      <span>{appointment.patientEmail}</span>
                      {appointment.patientPhone && (
                        <>
                          <span>•</span>
                          <span>{appointment.patientPhone}</span>
                        </>
                      )}
                    </div>
                    {appointment.reason && (
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {appointment.reason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-start gap-2 text-sm md:items-end">
                    <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-600 dark:bg-slate-800/80 dark:text-slate-300">
                      Follow-up: {appointment.followUpChannel}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        appointment.followUpStatus === "SENT"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200"
                          : appointment.followUpStatus === "FAILED"
                            ? "bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-200"
                            : appointment.followUpStatus === "SCHEDULED"
                              ? "bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-200"
                              : "bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-200"
                      }`}
                    >
                      {appointment.followUpStatus}
                    </span>
                    {appointment.followUpScheduledFor && (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Scheduled for{" "}
                        {dayjs(appointment.followUpScheduledFor).format(
                          "MMM D, YYYY h:mm A",
                        )}
                      </span>
                    )}
                    {appointment.followUpSentAt && (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Last sent {dayjs(appointment.followUpSentAt).fromNow()}
                      </span>
                    )}
                  </div>
                </div>
                {appointment.notes && (
                  <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
                    <p className="font-medium text-slate-500 dark:text-slate-300">
                      Internal notes
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{appointment.notes}</p>
                  </div>
                )}
                <div className="mt-6 flex flex-col gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => toggleFollowUp(appointment.id)}
                    className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-blue-500 hover:text-blue-600 dark:border-slate-700 dark:text-slate-200 dark:hover:border-blue-400 dark:hover:text-blue-300"
                  >
                    {followUp.isOpen ? "Cancel follow-up" : "Send follow-up"}
                  </button>
                  {followUp.isOpen && (
                    <form
                      className="grid gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/40"
                      onSubmit={async (event) => {
                        event.preventDefault();
                        await handleFollowUp(appointment.id, event.currentTarget);
                      }}
                    >
                      <div className="flex flex-col gap-2">
                        <label className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-300">
                          Channel override
                        </label>
                        <select
                          name="channel"
                          defaultValue={appointment.followUpChannel}
                          className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-slate-600 dark:bg-slate-900"
                        >
                          <option value="">Use appointment default</option>
                          {followUpChannels.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-300">
                          Personalise message
                        </label>
                        <textarea
                          name="template"
                          className="min-h-[90px] rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-slate-600 dark:bg-slate-900"
                          placeholder="Hi Jane, it was great seeing you today. Remember to complete the lab work we discussed..."
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-300">
                          Update internal notes
                        </label>
                        <textarea
                          name="notes"
                          className="min-h-[60px] rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-slate-600 dark:bg-slate-900"
                          placeholder="Document follow-up outcome, patient feedback..."
                        />
                      </div>
                      {followUp.error && (
                        <p className="text-xs text-red-500">{followUp.error}</p>
                      )}
                      <div className="flex justify-end gap-3">
                        <button
                          type="submit"
                          disabled={followUp.isSubmitting}
                          className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-400"
                        >
                          {followUp.isSubmitting
                            ? "Sending..."
                            : "Send follow-up now"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
