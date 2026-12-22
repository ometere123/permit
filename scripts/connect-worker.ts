/**
 * Runs the PERMIT functions against Inngest over an outbound connection
 * (`connect()`), so they can execute in Inngest Cloud from a machine with no
 * public URL. Needs INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY.
 */
import { connect } from "inngest/connect";
import { inngest } from "../src/inngest/client";
import { functions } from "../src/inngest/functions";

const connection = await connect({ apps: [{ client: inngest, functions }] });
console.log("connected", connection.connectionId, connection.state);
await connection.closed;
