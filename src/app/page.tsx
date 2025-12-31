import { AppointmentDashboard } from "@/components/AppointmentDashboard";

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 p-6 text-slate-900 dark:bg-slate-950 dark:text-slate-50">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-blue-500">
                Clinic Coordination Agent
              </p>
              <h1 className="text-3xl font-semibold">
                Book, track, and follow up on every appointment
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
                Centralize intake, automate reminders, and keep patients engaged
                with timely follow-ups over email or WhatsApp.
              </p>
            </div>
          </div>
        </header>
        <AppointmentDashboard />
      </div>
    </main>
  );
}
