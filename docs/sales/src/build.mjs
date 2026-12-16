#!/usr/bin/env node
// Rebuilds the client brochure PDF, the sales playbook PDF and the narrated demo video.
// Usage: node build.mjs [--pdf] [--video]   (no flags = build everything)
// Needs macOS (Google Chrome, say, ffmpeg/ffprobe). Screenshots live in ./shots.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = path.dirname(fileURLToPath(import.meta.url));
const SALES = path.resolve(SRC, "..");
const CHROME = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf";
const FONT_REG = "/System/Library/Fonts/Supplemental/Arial.ttf";
const VOICE = process.env.SAY_VOICE || "Rishi";
const RATE = process.env.SAY_RATE || "172";
const args = new Set(process.argv.slice(2));
const doAll = args.size === 0;
const doPdf = doAll || args.has("--pdf");
const doVideo = doAll || args.has("--video");

function run(cmd, cmdArgs, { capture = false } = {}) {
  const r = spawnSync(cmd, cmdArgs, { encoding: "utf8", stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit" });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    throw new Error(`${cmd} exited with ${r.status}\n${(r.stderr || "").slice(-2000)}`);
  }
  return r.stdout || "";
}

const fileUrl = (p) => "file://" + encodeURI(p);

function printPdf(htmlFile, outFile) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cd-pdf-"));
  try {
    run(CHROME, [
      "--headless=new", "--disable-gpu", "--hide-scrollbars",
      `--user-data-dir=${profile}`,
      "--no-pdf-header-footer",
      "--run-all-compositor-stages-before-draw",
      "--virtual-time-budget=6000",
      `--print-to-pdf=${outFile}`,
      fileUrl(htmlFile),
    ], { capture: true });
    const kb = Math.round(fs.statSync(outFile).size / 1024);
    console.log(`PDF  ${path.relative(SALES, outFile)} (${kb} KB)`);
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

function screenshotHtml(htmlFile, outPng, w = 1920, h = 1080) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cd-card-"));
  try {
    run(CHROME, [
      "--headless=new", "--disable-gpu", "--hide-scrollbars",
      `--user-data-dir=${profile}`,
      "--force-device-scale-factor=1",
      `--window-size=${w},${h}`,
      "--virtual-time-budget=3000",
      `--screenshot=${outPng}`,
      fileUrl(htmlFile),
    ], { capture: true });
    if (!fs.existsSync(outPng)) throw new Error("screenshot failed for " + htmlFile);
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

if (doPdf) {
  printPdf(path.join(SRC, "brochure.html"), path.join(SALES, "ClinicDesk-Brochure.pdf"));
  printPdf(path.join(SRC, "playbook.html"), path.join(SALES, "ClinicDesk-Sales-Playbook.pdf"));
}

if (doVideo) {
  // ---- Walkthrough video -------------------------------------------------
  // Each scene: image, optional caption (title + subtitle), narration, camera move.
  // Cards are rendered from cards/*.html, app scenes use real screenshots from shots/.
  const scenes = [
    {
      card: "cards/title.html", move: "in",
      narration:
        "Meet ClinicDesk — the front desk for a small clinic. Patients, appointments, prescriptions, billing and reminders, all in one calm place. Let's take a quick tour.",
    },
    {
      shot: "landing.jpg", move: "in",
      title: "One calm screen for the clinic day",
      subtitle: "Patients · Appointments · Visits · Billing · Reminders · Reports",
      narration:
        "ClinicDesk brings the whole clinic day into one place — from the first booking to the end-of-day collections report.",
    },
    {
      card: "cards/platforms.html", move: "in",
      narration:
        "Use the screen you already have. The browser has the full dashboard. The Android app covers patients, appointments and billing on the phones your staff already carry. And an iPhone and iPad app is coming from the same codebase.",
    },
    {
      shot: "appointments.jpg", move: "lr",
      title: "Appointments — the day queue",
      subtitle: "Confirm, check in or start a visit with one tap; overlapping slots are blocked",
      narration:
        "The day queue shows every patient, with one tap confirm, check in, and a visit shortcut. Booking checks for clashes and queues a reminder automatically.",
    },
    {
      shot: "patients.jpg", move: "rl",
      title: "Patients that stay organised",
      subtitle: "Search by name or phone; full history for every patient",
      narration:
        "Every patient has one record — contact details, visits, prescriptions, invoices and dues. Search by name or phone.",
    },
    {
      shot: "patient-detail.jpg", move: "out",
      title: "One history per patient",
      subtitle: "Appointments, visits and invoices together, with billed and outstanding amounts",
      narration:
        "Open a patient to see their appointments, visit history and invoices, with billed and outstanding amounts at a glance.",
    },
    {
      shot: "visit-prescription.jpg", move: "in",
      title: "Visit notes & printable prescription",
      subtitle: "Complaint, diagnosis, advice and medicines on the clinic letterhead",
      narration:
        "The doctor records the complaint, diagnosis, advice and medicines, and prints a clean prescription in seconds.",
    },
    {
      shot: "billing.jpg", move: "lr",
      title: "GST-ready billing",
      subtitle: "Line items, tax, part payments, dues and a printable GSTIN invoice",
      narration:
        "Raise an invoice with line items, tax and any payment — full or part — and every due stays visible.",
    },
    {
      shot: "invoice-detail.jpg", move: "out",
      title: "Collect dues, print or save PDF",
      subtitle: "Status flips to Paid as soon as the balance is recorded",
      narration:
        "Record the remaining payment and the invoice flips to paid. Print it, or save it as a PDF, with your GSTIN from settings.",
    },
    {
      shot: "reminders.jpg", move: "in",
      title: "Reminders on autopilot",
      subtitle: "Queued on booking, cancelled on cancellation — WhatsApp / SMS ready at go-live",
      narration:
        "Reminders are queued the moment you book, and cancelled when a visit is cancelled. Sending is simulated in demo mode; the same queue connects to WhatsApp or SMS when you go live.",
    },
    {
      shot: "reports.jpg", move: "rl",
      title: "Reports the owner checks daily",
      subtitle: "Collections by cash, UPI and card; billed in month; outstanding dues",
      narration:
        "At the end of the day the owner sees collections by cash, UPI and card, the amount billed, and who still owes money.",
    },
    {
      shot: "settings.jpg", move: "in",
      title: "Settings & staff",
      subtitle: "Clinic profile, GSTIN, invoice prefix, tax rate, reminder lead time and roles",
      narration:
        "Clinic name, GSTIN, invoice prefix, tax rate and staff roles are all managed by the owner, in one settings screen.",
    },
    {
      card: "cards/end.html", move: "in",
      narration:
        "Start your free trial at clinic dash web dot vercel dot app. Plans start at five ninety-nine rupees a month, plus GST, for web and Android today, with iPhone coming. To activate a plan, reply to our WhatsApp message — we'll send a secure payment link and set you up the same day.",
    },
  ];

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "cd-video-"));
  console.log("video work dir:", work);
  const FPS = 30;
  const W = 1920, H = 1080;
  const LEAD = 0.5, TAIL = 0.75, MIN_DUR = 4.5;

  // 1. render cards to PNG
  for (const s of scenes) {
    if (s.card) {
      s.png = path.join(work, path.basename(s.card, ".html") + ".png");
      screenshotHtml(path.join(SRC, s.card), s.png, W, H);
    } else {
      s.png = path.join(SRC, "shots", s.shot);
      if (!fs.existsSync(s.png)) throw new Error("missing screenshot " + s.png);
    }
  }

  const segments = [];
  scenes.forEach((s, i) => {
    const tag = String(i + 1).padStart(2, "0");
    // 2. narration audio
    const aiff = path.join(work, `n${tag}.aiff`);
    const wav = path.join(work, `n${tag}.wav`);
    run("say", ["-v", VOICE, "-r", RATE, "-o", aiff, s.narration]);
    run("ffmpeg", ["-y", "-loglevel", "error", "-i", aiff, "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", wav]);
    const adur = parseFloat(
      run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", wav], { capture: true }).trim()
    );
    const dur = Math.max(MIN_DUR, Math.ceil((adur + LEAD + TAIL) * FPS) / FPS);
    const frames = Math.round(dur * FPS);
    console.log(`scene ${tag}: audio ${adur.toFixed(2)}s -> ${dur.toFixed(2)}s (${frames} frames)`);

    // 3. caption text files (drawtext via textfile avoids escaping issues)
    let captionFilters = "";
    if (s.title) {
      const tfile = path.join(work, `t${tag}.txt`);
      const sfile = path.join(work, `s${tag}.txt`);
      fs.writeFileSync(tfile, s.title + "\n");
      fs.writeFileSync(sfile, s.subtitle + "\n");
      captionFilters =
        `,drawbox=x=0:y=ih-206:w=iw:h=206:color=0x0b1220@0.80:t=fill` +
        `,drawtext=fontfile=${FONT_BOLD}:textfile=${tfile}:fontsize=50:fontcolor=white:x=90:y=h-158` +
        `,drawtext=fontfile=${FONT_REG}:textfile=${sfile}:fontsize=30:fontcolor=0xadebda:x=90:y=h-84`;
    }

    // 4. camera move
    const p = `(on/${frames})`;
    let z, x, y;
    if (s.move === "out") {
      z = `1.10-0.10*${p}`;
      x = "iw/2-(iw/zoom/2)";
      y = "ih/2-(ih/zoom/2)";
    } else if (s.move === "lr") {
      z = "1.07";
      x = `(iw-iw/zoom)*${p}`;
      y = "(ih-ih/zoom)/2";
    } else if (s.move === "rl") {
      z = "1.07";
      x = `(iw-iw/zoom)*(1-${p})`;
      y = "(ih-ih/zoom)/2";
    } else {
      z = `1.0+0.08*${p}`;
      x = "iw/2-(iw/zoom/2)";
      y = "ih/2-(ih/zoom/2)";
    }

    const outFade = Math.max(0, dur - 0.28).toFixed(3);
    const vf =
      `[0:v]scale=3200:1800:flags=lanczos,` +
      `zoompan=z='${z}':x='${x}':y='${y}':d=${frames}:s=${W}x${H}:fps=${FPS},format=yuv420p${captionFilters}[v];` +
      `[1:a]adelay=${Math.round(LEAD * 1000)}|${Math.round(LEAD * 1000)},apad,atrim=0:${dur.toFixed(3)},` +
      `afade=t=in:st=0:d=0.15,afade=t=out:st=${outFade}:d=0.25,` +
      `aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[a]`;
    const seg = path.join(work, `seg${tag}.mp4`);
    run("ffmpeg", [
      "-y", "-loglevel", "error",
      "-loop", "1", "-framerate", String(FPS), "-i", s.png,
      "-i", wav,
      "-filter_complex", vf,
      "-map", "[v]", "-map", "[a]",
      "-t", dur.toFixed(3),
      "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(FPS),
      "-c:a", "aac", "-b:a", "160k", "-ar", "44100", "-ac", "2",
      "-movflags", "+faststart",
      seg,
    ]);
    segments.push(seg);
  });

  // 5. concat segments
  const listFile = path.join(work, "list.txt");
  fs.writeFileSync(listFile, segments.map((p) => `file '${p}'`).join("\n") + "\n");
  const outFile = path.join(SALES, "ClinicDesk-Demo-Walkthrough.mp4");
  run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", "-movflags", "+faststart", outFile]);
  const size = fs.statSync(outFile).size;
  const dur = run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", outFile], { capture: true }).trim();
  console.log(`VIDEO ${path.relative(SALES, outFile)} (${(size / 1024 / 1024).toFixed(1)} MB, ${parseFloat(dur).toFixed(1)}s)`);

  if (!process.env.KEEP_WORK) fs.rmSync(work, { recursive: true, force: true });
}
