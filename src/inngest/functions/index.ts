import { departmentOffice } from "./department-office";
import { noticeBench } from "./notice-bench";
import { photonicAudit } from "./photonic-audit";
import { previewClerk } from "./preview-clerk";
import { processCase } from "./process-case";
import { pullLever } from "./pull-lever";
import { recordsClerk } from "./records-clerk";
import { stampLedger } from "./stamp-ledger";

export const functions = [
  previewClerk,
  processCase,
  photonicAudit,
  departmentOffice,
  stampLedger,
  pullLever,
  noticeBench,
  recordsClerk,
];
