import Link from "next/link";
import { redirect } from "next/navigation";
import {
  IconBell,
  IconCalendar,
  IconChart,
  IconCheck,
  IconClipboard,
  IconReceipt,
  IconSettings,
  IconStethoscope,
  IconUsers,
} from "@/components/icons";
import { createClient } from "@/lib/supabase/server";
import { BANK, CONTACT_EMAIL, PLANS } from "@/lib/plan";

const FEATURES = [
  {
    title: "Patients that stay organised",
    body: "Every patient has one history: appointments, visits, prescriptions, invoices and dues.",
    icon: <IconUsers className="size-5" />,
  },
  {
    title: "Today's queue, not a paper diary",
    body: "Book, confirm, check in and complete visits from one screen. Overlapping slots are blocked.",
    icon: <IconCalendar className="size-5" />,
  },
  {
    title: "Visit notes & printable prescriptions",
    body: "Chief complaint, diagnosis, advice and medicines — printed on your clinic letterhead in seconds.",
    icon: <IconClipboard className="size-5" />,
  },
  {
    title: "GST-ready billing",
    body: "Line-item invoices with tax, part payments, dues and a printable GSTIN invoice.",
    icon: <IconReceipt className="size-5" />,
  },
  {
    title: "Reminders on autopilot",
    body: "Booking an appointment emails the patient a reminder on your schedule. Cancelling the visit cancels the reminder.",
    icon: <IconBell className="size-5" />,
  },
  {
    title: "Reports the owner checks daily",
    body: "Collections today and this month by payment mode, billed amount and outstanding dues.",
    icon: <IconChart className="size-5" />,
  },
  {
    title: "Staff with the right role",
    body: "Owner, doctor and receptionist roles. Staff are invited by email and can be disabled instantly.",
    icon: <IconSettings className="size-5" />,
  },
  {
    title: "Web and Android",
    body: "Reception works on the desktop browser; doctors and billing work on the Android app with the same login. iPhone app coming soon.",
    icon: <IconStethoscope className="size-5" />,
  },
];

const DAY = [
  {
    time: "08:45",
    title: "Patient books a slot",
    body: "An email reminder is queued automatically with the clinic's lead time.",
  },
  {
    time: "09:30",
    title: "Reception confirms and checks in",
    body: "The day queue updates with one tap, from web or Android.",
  },
  {
    time: "09:45",
    title: "Doctor records the visit",
    body: "Notes and prescription are saved to the patient's history and printed.",
  },
  {
    time: "09:55",
    title: "Front desk raises the invoice",
    body: "Consultation, medicines and procedures — paid in full or part.",
  },
  {
    time: "18:00",
    title: "Owner opens reports",
    body: "Cash, UPI, card collections and pending dues for the day and month.",
  },
];

const FAQS = [
  {
    q: "Is my clinic's data separate from other clinics?",
    a: "Yes. Every table carries the clinic id and row-level security in the database prevents any clinic from reading another clinic's data.",
  },
  {
    q: "How do appointment reminders work?",
    a: "When you book an appointment for a patient with an email address, a reminder email is queued automatically — 24 hours before by default, or your chosen lead time in Settings. Press 'Send due reminders' on the Reminders page and every due reminder is emailed; you can also send or retry any reminder individually. Cancelling the visit cancels the pending reminder.",
  },
  {
    q: "Does it handle GST?",
    a: "Add your GSTIN, address and default tax rate in Settings. Invoices split tax and print with your GSTIN on a clean A4 layout.",
  },
  {
    q: "Who can change settings or staff?",
    a: "Only the clinic owner. Doctors and receptionists get the screens they need for the day without administrative access.",
  },
  {
    q: "Can I try it before paying?",
    a: "Yes. Every new clinic starts with a 14-day free trial with every feature unlocked and up to 2 staff accounts — no card needed. If you don't upgrade, your data stays safe and the clinic simply locks until you choose a plan.",
  },
  {
    q: "How do I pay and activate my clinic?",
    a: "Pay by bank transfer (NEFT, IMPS or UPI) to the account listed in the How to pay section, then submit the UTR / transaction ID in the app under Plan & billing → I've paid, or email your screenshot to worktuneer@gmail.com. We verify the transfer and activate your plan — usually within a few hours. Solo is ₹599/month, Clinic ₹1,199/month, Multi-clinic is custom; prices exclude GST and 12 months costs 10 months' price.",
  },
  {
    q: "What happens when my trial or plan ends?",
    a: "Your clinic locks — your records stay safe but can't be changed — until you renew. The moment payment is confirmed, everything unlocks again with the features of your new plan.",
  },
  {
    q: "Do I need to install anything?",
    a: "No. Reception runs in the browser on any desktop. Doctors and billing can also use the Android app with the same login. An iPhone app is coming soon; the web app already works in the phone browser.",
  },
];

export default async function Home() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (!error && data?.claims?.sub) redirect("/dashboard");

  return (
    <main className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-emerald-500 text-white shadow-sm shadow-brand-600/20">
              <IconStethoscope className="size-5" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-ink-900">
              ClinicDesk
            </span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-ink-900">Features</a>
            <a href="#how" className="hover:text-ink-900">How it works</a>
            <a href="#pricing" className="hover:text-ink-900">Pricing</a>
            <a href="#pay" className="hover:text-ink-900">How to pay</a>
            <a href="#faq" className="hover:text-ink-900">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="btn-secondary">
              Sign in
            </Link>
            <Link href="/login?mode=signup" className="btn-primary">
              Start free trial
            </Link>
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-5 pb-16 pt-14 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pb-24 lg:pt-20">
        <div>
          <p className="eyebrow">Clinic front desk software</p>
          <h1 className="mt-3 text-4xl font-semibold leading-[1.08] tracking-tight text-ink-900 sm:text-5xl">
            Run the clinic day from one calm screen.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-500">
            ClinicDesk brings patients, appointments, visit notes with
            prescriptions, billing with dues, and email reminders into one place
            for small clinics. Reception on the web, doctors on Android — no
            training needed.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/login?mode=signup" className="btn-primary px-5 py-3 text-[15px]">
              Create your clinic account
            </Link>
            <a href="#pricing" className="btn-secondary px-5 py-3 text-[15px]">
              See pricing
            </a>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
            {["14-day free trial", "No card needed to start", "Web + Android"].map(
              (item) => (
                <li key={item} className="flex items-center gap-2">
                  <span className="grid size-5 place-items-center rounded-full bg-brand-100 text-brand-700">
                    <IconCheck className="size-3" />
                  </span>
                  {item}
                </li>
              ),
            )}
          </ul>
        </div>

        <div className="relative">
          <div
            className="pointer-events-none absolute -inset-6 rounded-[36px] opacity-70 blur-2xl"
            style={{
              background:
                "radial-gradient(400px 280px at 80% 10%, rgba(67,193,164,0.35), transparent 65%), radial-gradient(360px 280px at 10% 90%, rgba(17,107,91,0.18), transparent 65%)",
            }}
          />
          <div className="card relative p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
                  Wednesday, 16 December
                </p>
                <p className="mt-1 text-lg font-semibold tracking-tight">
                  Good day, Doctor
                </p>
              </div>
              <span className="chip bg-brand-50 text-brand-700">Live preview</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {[
                ["Patients", "128"],
                ["Today", "5"],
                ["Collected today", "₹1,300"],
                ["Outstanding", "₹270"],
              ].map(([label, value], i) => (
                <div key={label} className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
                  <p className="text-[12px] font-medium text-slate-500">{label}</p>
                  <p
                    className={`mt-1 text-2xl font-semibold leading-none tracking-tight tabular-nums ${
                      i === 2 ? "text-brand-700" : "text-ink-900"
                    }`}
                  >
                    {value}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-xl border border-slate-200/80">
              <p className="border-b border-slate-100 px-4 py-2.5 text-[13px] font-semibold">
                Today&apos;s schedule
              </p>
              <ul className="divide-y divide-slate-100 text-sm">
                {[
                  ["9:30 AM", "Ravi Kumar", "Fever, 2 days", "confirmed"],
                  ["10:00 AM", "Meena Iyer", "Follow-up", "booked"],
                  ["11:15 AM", "Arjun Reddy", "Knee pain", "checked in"],
                ].map(([time, name, reason, status]) => (
                  <li key={name} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="w-16 shrink-0 text-xs font-semibold tabular-nums text-slate-700">
                      {time}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink-900">{name}</span>
                      <span className="block truncate text-xs text-slate-500">{reason}</span>
                    </span>
                    <span className="chip bg-slate-100 capitalize text-slate-600">{status}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="border-y border-slate-200/70 bg-white/70">
        <div className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
          <div className="max-w-2xl">
            <p className="eyebrow">Everything the front desk needs</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink-900">
              One place for the whole clinic day.
            </h2>
            <p className="mt-3 text-base text-ink-500">
              Built for small clinics that want to stop juggling a paper diary,
              a billing book and a spreadsheet.
            </p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="card p-5">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
                  {f.icon}
                </span>
                <h3 className="mt-4 text-[15px] font-semibold text-ink-900">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink-900">
              A day with ClinicDesk.
            </h2>
            <p className="mt-3 text-base text-ink-500">
              From the first booking to the evening collection report — every
              step hands off to the next without re-typing anything.
            </p>
            <Link href="/login?mode=signup" className="btn-primary mt-6">
              Set up your clinic
            </Link>
          </div>
          <ol className="space-y-3">
            {DAY.map((step) => (
              <li key={step.time} className="card flex gap-4 p-4">
                <span className="mt-0.5 w-14 shrink-0 text-sm font-semibold tabular-nums text-brand-700">
                  {step.time}
                </span>
                <span>
                  <span className="block text-[15px] font-semibold text-ink-900">
                    {step.title}
                  </span>
                  <span className="mt-1 block text-sm text-ink-500">{step.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="pricing" className="border-y border-slate-200/70 bg-white/70">
        <div className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <p className="eyebrow">Pricing</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink-900">
              Simple pricing per clinic.
            </h2>
            <p className="mt-3 text-base text-ink-500">
              Start with a 14-day free trial with every feature unlocked. Upgrade
              when the whole clinic is on board.
            </p>
          </div>
          <div className="mt-10 grid gap-5 lg:grid-cols-3">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`card flex flex-col p-6 ${
                  plan.highlight ? "ring-2 ring-brand-600" : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-ink-900">{plan.name}</h3>
                  {plan.highlight && (
                    <span className="chip bg-brand-50 text-brand-700">Most popular</span>
                  )}
                </div>
                <p className="mt-1 text-sm text-ink-500">{plan.note}</p>
                <p className="mt-5 flex items-baseline gap-2">
                  <span className="text-4xl font-semibold tracking-tight text-ink-900">
                    {plan.price}
                  </span>
                  <span className="text-sm text-slate-500">{plan.period}</span>
                </p>
                <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-700">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-700">
                        <IconCheck className="size-2.5" />
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/login?mode=signup"
                  className={`mt-6 w-full ${plan.highlight ? "btn-primary" : "btn-secondary"}`}
                >
                  {plan.name === "Multi-clinic" ? "Start with a clinic account" : "Start free trial"}
                </Link>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center text-xs text-slate-400">
            Prices exclude applicable taxes. 12 months costs 10 months&apos; price.
          </p>
        </div>
      </section>

      <section id="pay" className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">How to pay</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink-900">
            Pay by bank transfer. Activated the same day.
          </h2>
          <p className="mt-3 text-base text-ink-500">
            No payment gateway needed — transfer directly to our clinic account
            and send us the reference. Your plan unlocks as soon as we confirm it.
          </p>
        </div>

        <div className="mt-10 grid items-start gap-5 lg:grid-cols-2">
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-ink-900">Bank transfer details</h3>
            <dl className="mt-4 overflow-hidden rounded-xl border border-slate-200">
              {[
                ["Account holder", BANK.holder],
                ["Bank", BANK.bank],
                ["Account number", BANK.account],
                ["IFSC", BANK.ifsc],
              ].map(([label, value], i) => (
                <div
                  key={label}
                  className={`flex items-center justify-between gap-4 px-4 py-3 ${
                    i > 0 ? "border-t border-slate-100" : ""
                  }`}
                >
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    {label}
                  </dt>
                  <dd className="text-sm font-semibold tabular-nums text-ink-900">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              NEFT, IMPS or UPI. Solo is ₹599/month · Clinic is ₹1,199/month ·
              Multi-clinic is billed annually — email us for a quote. Prices
              exclude applicable GST. Paying for 12 months costs 10 months&apos;
              price (2 months free). Need a GST invoice? Mention it when you send
              the payment details.
            </p>
          </div>

          <div className="card p-6">
            <h3 className="text-sm font-semibold text-ink-900">
              Three steps to activate
            </h3>
            <ol className="mt-4 space-y-4 text-sm text-slate-600">
              <li className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-800">
                  1
                </span>
                <span className="leading-relaxed">
                  Transfer the plan amount to the account on the left and note the
                  UTR / transaction ID from your bank.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-800">
                  2
                </span>
                <span className="leading-relaxed">
                  In the app, open <span className="font-medium text-ink-900">Plan &amp; billing → I&apos;ve paid</span> and
                  submit the UTR, or email the screenshot / transaction ID to{" "}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-medium text-brand-700 hover:underline"
                  >
                    {CONTACT_EMAIL}
                  </a>{" "}
                  with your clinic name.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-800">
                  3
                </span>
                <span className="leading-relaxed">
                  We verify the payment and activate your plan — usually within a
                  few hours. Your new plan and expiry date appear under Plan &amp;
                  billing, and your clinic unlocks with every feature.
                </span>
              </li>
            </ol>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href="/login?mode=signup" className="btn-primary">
                Start 14-day free trial
              </Link>
              <a href={`mailto:${CONTACT_EMAIL}`} className="btn-secondary">
                Email us your questions
              </a>
            </div>
          </div>
        </div>
      </section>

      <section id="faq" className="border-t border-slate-200/70 bg-white/70">
        <div className="mx-auto max-w-4xl px-5 py-16 lg:py-20">
          <div className="text-center">
            <p className="eyebrow">FAQ</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink-900">
              Common questions.
            </h2>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {FAQS.map((f) => (
              <div key={f.q} className="card p-5">
                <h3 className="text-[15px] font-semibold text-ink-900">{f.q}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-500">{f.a}</p>
              </div>
            ))}
          </div>
          <div className="card mt-10 flex flex-col items-center gap-4 bg-brand-900 p-8 text-center text-white">
            <h2 className="text-2xl font-semibold tracking-tight">
              Ready to open today&apos;s desk?
            </h2>
            <p className="max-w-md text-sm text-brand-100">
              Create your clinic account and book your first appointment in
              under a minute. 14 days free, every feature included.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/login?mode=signup"
                className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-brand-900 transition hover:bg-brand-50"
              >
                Start free trial
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center justify-center rounded-xl border border-white/25 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200/70 bg-white/70">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-6 text-sm text-slate-500 sm:flex-row">
          <span className="flex items-center gap-2 font-medium text-ink-900">
            <span className="grid size-6 place-items-center rounded-lg bg-brand-700 text-white">
              <IconStethoscope className="size-3.5" />
            </span>
            ClinicDesk
          </span>
          <span className="text-center">
            Front desk, billing and email reminders for small clinics.
          </span>
          <span className="flex items-center gap-4">
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="font-medium text-brand-700 hover:underline"
            >
              {CONTACT_EMAIL}
            </a>
            <Link href="/login" className="font-medium text-brand-700 hover:underline">
              Sign in
            </Link>
          </span>
        </div>
      </footer>
    </main>
  );
}
