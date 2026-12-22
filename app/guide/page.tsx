import type { Metadata } from "next";
import Link from "next/link";
import { ApplyButton } from "@/app/_ui/apply-button";
import { ConnectionLine } from "@/app/_ui/connection";
import { DEPARTMENT_NAMES, DEPARTMENTS, TIMINGS } from "@/shared/domain";
import { PRIMITIVES, type PrimitiveId } from "@/shared/primitives";

export const metadata: Metadata = { title: "Guide" };

const REPO = "https://github.com/ometere123/permit/blob/main/";

const ROLE: Record<PrimitiveId, string> = {
  "durable-steps": "Each stamp is a saved step. Jam the press and only the failed stamp runs again.",
  "fail-fast": "A blank form or an already-dark lamp is refused for good, with no retries.",
  invoke: "The case calls the Photonic Audit, a separate function, and waits for its answer.",
  "wait-for-event": "Nothing proceeds until your countersignature arrives, matched to this case and its one-time code.",
  "sleep-and-cancel": "A cooling-off period during which a withdrawal event stops the run outright.",
  "concurrency-keys": "The lever handles one case per lamp at a time. The database still decides the winner.",
  throttling: "One photometer: audits start no faster than one every three seconds.",
  debounce: "The preview clerk ignores your typing until you have been quiet for two seconds.",
  "fan-out": "Four events, four department runs, and a case that cannot continue until all four have filed.",
  priority: "An urgent file overtakes routine files that are already waiting for the photometer.",
  batching: "Department stamps are written to the ledger in batches of up to five.",
  "agent-evals": "An experiment picks one of two notice writers; the notice is scored against the case facts.",
};

export default function Guide() {
  return (
    <div className="guide">
      <h1>How the Department works</h1>
      <p className="lede">
        PERMIT switches one virtual light bulb from ON to OFF. An ordinary switch needs one database write. This one
        needs the same write, and will not perform it until twelve genuine Inngest procedures have had their say.
      </p>
      <ConnectionLine />

      <section aria-labelledby="quick">
        <h2 id="quick">Ninety seconds, for a judge</h2>
        <ol className="steps">
          <li>Open a desk. The lamp is on. Type a reason and watch the clerk read only your final draft.</li>
          <li>File it, then countersign when asked.</li>
          <li>Watch four departments, the cooling-off and the graded notice. The lamp goes off.</li>
          <li>Open the receipt and try to forge it.</li>
          <li>Go to the stress desk and jam the press, or withdraw a case while it sleeps.</li>
        </ol>
        <p>
          No time, or no allowance left today? <a href="/demo/permit-demo.mp4">Watch the film</a> (MP4, about two
          and a half minutes, with sound and captions; every app screen in it is the real site) or <Link href="/exhibits">read the finished cases</Link>.
        </p>
        <ApplyButton />
      </section>

      <section aria-labelledby="twelve">
        <h2 id="twelve">The twelve procedures</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Primitive</th>
                <th scope="col">What it does here</th>
                <th scope="col">References</th>
              </tr>
            </thead>
            <tbody>
              {PRIMITIVES.map((p) => (
                <tr key={p.id} id={p.id}>
                  <th scope="row">
                    {p.day}. {p.name}
                    <span className="mono">{p.api}</span>
                  </th>
                  <td>
                    <strong>{p.department}.</strong> {ROLE[p.id]}
                  </td>
                  <td>
                    <a href={p.docs}>Docs</a> · <a href={`${REPO}${p.source}`}>Source</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="graph">
        <h2 id="graph">The route of one application</h2>
        <ol className="route">
          <li>Draft edits → debounced preview</li>
          <li>Immutable, sealed form → validation (fail fast)</li>
          <li>Two durable stamps → invoked Photonic Audit (throttle, priority)</li>
          <li>Wait for your countersignature</li>
          <li>Fan-out to {DEPARTMENTS.map((d) => DEPARTMENT_NAMES[d]).join(", ")}</li>
          <li>Stamps batched into the ledger; all four must be present</li>
          <li>{TIMINGS.coolingSeconds}-second cooling-off, cancellable</li>
          <li>Notice experiment and score</li>
          <li>Keyed lever → one atomic database write → signed receipt</li>
        </ol>
      </section>

      <section aria-labelledby="honest">
        <h2 id="honest">What is and is not true</h2>
        <ul className="plain">
          <li>The lamp is virtual. No device is touched.</li>
          <li>Notices are written by deterministic templates. No language model is called.</li>
          <li>The lamp stays lit on screen until the database write has happened.</li>
          <li>Priority and throttling only change anything when runs are queuing. The queue drill makes them queue.</li>
          <li>A receipt proves what this Department recorded and signed. Run IDs can be checked against Inngest only by someone with access to the account.</li>
          <li>Free-tier limits apply: each desk can file three cases and run six drills, and the Department admits a limited number of visitors a day.</li>
        </ul>
      </section>

      <section aria-labelledby="keys">
        <h2 id="keys">Keyboard and motion</h2>
        <p>
          Everything works with Tab, Shift+Tab, Enter and Space. Animations are switched off when your system asks for
          reduced motion. The stamp sound is off unless you turn it on.
        </p>
      </section>

      <section aria-labelledby="dev">
        <h2 id="dev">For developers</h2>
        <p>Run the whole Department on your machine, or replay the scenarios against this one:</p>
        <pre tabIndex={0} aria-label="Commands to run PERMIT locally">{`git clone https://github.com/ometere123/permit && cd permit && npm ci
npm run dev:store      # the ledger (local D1)
npm run dev:inngest    # Inngest Dev Server
npm run dev:local      # the app on http://localhost:3000
npm run scenarios      # every adverse case, with checks`}</pre>
        <p>
          Event schemas are in <a href={`${REPO}src/inngest/events.ts`}>events.ts</a>; a typed guest client is in{" "}
          <a href={`${REPO}scripts/lib/guest.ts`}>guest.ts</a>. Public cases are on the <Link href="/exhibits">exhibits</Link> page.
        </p>
      </section>
    </div>
  );
}
