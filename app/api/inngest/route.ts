import { serve } from "inngest/next";
import { inngest } from "@/src/inngest/client";
import { functions } from "@/src/inngest/functions";

// Long enough for the Records Office to read a case\u2019s traces at Inngest\u2019s pace.
export const maxDuration = 120;

export const { GET, POST, PUT } = serve({ client: inngest, functions });
