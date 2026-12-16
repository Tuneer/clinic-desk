type ClinicContact = {
  name: string;
  phone: string | null;
  address: string | null;
  email: string | null;
};

const whenFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildReminderEmail(args: {
  clinic: ClinicContact;
  patientName: string;
  when: string | null;
}) {
  const whenLabel = args.when ? whenFmt.format(new Date(args.when)) : null;
  const clinicName = args.clinic.name || "Clinic";
  const subject = whenLabel
    ? `Appointment reminder — ${clinicName} · ${whenLabel}`
    : `Appointment reminder — ${clinicName}`;

  const contactParts = [
    args.clinic.phone ? `Call ${args.clinic.phone}` : null,
    args.clinic.email ? `email ${args.clinic.email}` : null,
  ].filter(Boolean) as string[];

  const textLines = [
    `Hello ${args.patientName},`,
    "",
    whenLabel
      ? `This is a reminder for your appointment at ${clinicName} on ${whenLabel}.`
      : `This is a reminder for your appointment at ${clinicName}.`,
    "",
    contactParts.length
      ? `Need to reschedule? ${contactParts.join(" or ")}.`
      : "Need to reschedule? Reply to this email.",
    args.clinic.address ? `\n${clinicName}\n${args.clinic.address}` : "",
  ];

  const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#0b1220;line-height:1.55">
  <div style="background:#0f766e;color:#ffffff;padding:18px 24px;border-radius:12px 12px 0 0">
    <div style="font-size:18px;font-weight:700">${esc(clinicName)}</div>
    <div style="font-size:12px;opacity:.85;margin-top:2px">Appointment reminder</div>
  </div>
  <div style="border:1px solid #e2e8f0;border-top:none;padding:24px;border-radius:0 0 12px 12px">
    <p style="margin:0 0 12px">Hello ${esc(args.patientName)},</p>
    <p style="margin:0 0 12px">${
      whenLabel
        ? `This is a reminder for your appointment at <strong>${esc(clinicName)}</strong> on <strong>${esc(whenLabel)}</strong>.`
        : `This is a reminder for your appointment at <strong>${esc(clinicName)}</strong>.`
    }</p>
    <p style="margin:0 0 12px;color:#475569">${
      contactParts.length
        ? `Need to reschedule? ${esc(contactParts.join(" or "))}.`
        : "Need to reschedule? Reply to this email."
    }</p>
    ${
      args.clinic.address
        ? `<p style="margin:18px 0 0;color:#64748b;font-size:12px">${esc(clinicName)}<br>${esc(args.clinic.address)}</p>`
        : ""
    }
  </div>
</div>`.trim();

  return { subject, text: textLines.join("\n"), html };
}
