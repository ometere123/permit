import type { CaseStatus } from "@/shared/domain";

export const STATUS_WORDS: Record<CaseStatus, { label: string; tone: "waiting" | "done" | "refused"; line: string }> = {
  SUBMITTED: { label: "Filed", tone: "waiting", line: "Your form is in the tray." },
  VALIDATING: { label: "Being checked", tone: "waiting", line: "A clerk is reading your form." },
  AUDITING: { label: "Photonic audit", tone: "waiting", line: "The bulb is being measured. It is glowing." },
  WAITING_APPROVAL: { label: "Awaiting you", tone: "waiting", line: "The Department needs your countersignature." },
  DEPARTMENTS: { label: "With departments", tone: "waiting", line: "Four departments are forming opinions." },
  COOLDOWN: { label: "Cooling off", tone: "waiting", line: "A mandatory pause, in case you have feelings about this." },
  EVALUATING: { label: "Notice being graded", tone: "waiting", line: "A notice is being written and then marked." },
  COMMITTING: { label: "At the lever", tone: "waiting", line: "Someone is walking to the lever." },
  COMPLETED: { label: "Lamp off", tone: "done", line: "The lamp is off. Goodnight." },
  REJECTED: { label: "Refused", tone: "refused", line: "The form was refused, permanently." },
  CANCELED: { label: "Withdrawn", tone: "refused", line: "You withdrew it. The lamp stays on." },
  EXPIRED: { label: "Expired", tone: "refused", line: "Time ran out. The lamp stays on." },
  BLOCKED: { label: "Blocked", tone: "refused", line: "A requirement was never met. The lamp stays on." },
  FAILED: { label: "Failed", tone: "refused", line: "The process gave up. The lamp stays on." },
  SUPERSEDED: { label: "Superseded", tone: "refused", line: "Another application got to this lamp first." },
};
