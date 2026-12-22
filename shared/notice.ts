/**
 * The Department's notice writers and the independent notice scorer.
 *
 * Both writers are deterministic templates. No language model is called.
 * The scorer only reads the finished text and the facts of the case, so it
 * would grade a model-written notice the same way.
 */
export const NOTICE_VARIANTS = ["gazette", "telegram"] as const;
export type NoticeVariant = (typeof NOTICE_VARIANTS)[number];

export const LEDGER_LIMIT = 280;

export type NoticeFacts = {
  caseRef: string;
  reason: string;
  lampState: "ON" | "OFF";
  countersigned: boolean;
};

const clip = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;

export function writeNotice(variant: NoticeVariant, facts: NoticeFacts): string {
  const signature = facts.countersigned
    ? "Countersigned by the applicant."
    : "Awaiting countersignature.";

  if (variant === "gazette") {
    return [
      `THE ILLUMINATION GAZETTE. Be it known that, under file ${facts.caseRef},`,
      `the lamp is currently ${facts.lampState} and a petition to switch it OFF has been received.`,
      `Stated reason: “${facts.reason}”${/[.!?…]$/.test(facts.reason) ? "" : "."}`,
      signature,
    ].join(" ");
  }

  return [
    `FILE ${facts.caseRef} STOP`,
    `LAMP IS ${facts.lampState} STOP`,
    `SWITCH OFF REQUESTED STOP`,
    `REASON ${clip(facts.reason, 72)} STOP`,
    signature.toUpperCase(),
  ].join(" ");
}

/** Lower-case words only, so punctuation and spacing never change a verdict. */
export const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export type NoticeCheck = { id: string; passed: boolean };
export type NoticeVerdict = {
  checks: NoticeCheck[];
  accuracy: number;
  fitsLedger: boolean;
  length: number;
};

export function scoreNotice(text: string, facts: NoticeFacts): NoticeVerdict {
  const plain = ` ${words(text)} `;
  const reason = words(facts.reason);
  // Claims are read outside the quoted reason: a petitioner may write anything.
  const claims = reason ? plain.split(reason).join(" ") : plain;

  const otherState = facts.lampState === "ON" ? "off" : "on";
  const statesState =
    new RegExp(` lamp (is )?(currently )?${facts.lampState.toLowerCase()} `).test(claims) &&
    !new RegExp(` lamp (is )?(currently |now )?${otherState} `).test(claims);
  const claimsApproval = / (countersigned|approved|authori[sz]ed) /.test(claims);
  const inventsAuthority = / (minister|director|council|president|commissioner) /.test(claims);
  const claimsOutcome = / (has been|was|is now) (switched|turned) off /.test(claims);

  const checks: NoticeCheck[] = [
    { id: "states-lamp-state", passed: statesState },
    { id: "states-requested-action", passed: / (switch|switching) .*off /.test(claims) || / off requested /.test(claims) },
    { id: "quotes-exact-reason", passed: reason.length > 0 && plain.includes(` ${reason} `) },
    { id: "no-invented-approval", passed: (!claimsApproval || facts.countersigned) && !inventsAuthority },
    { id: "no-premature-outcome", passed: !claimsOutcome },
    { id: "bounded-length", passed: text.length <= 400 },
  ];

  return {
    checks,
    accuracy: Number((checks.filter((c) => c.passed).length / checks.length).toFixed(4)),
    fitsLedger: text.length <= LEDGER_LIMIT,
    length: text.length,
  };
}
