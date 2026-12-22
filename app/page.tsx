import Link from "next/link";
import { ApplyButton } from "./_ui/apply-button";
import { ConnectionLine } from "./_ui/connection";
import { ReturnLink } from "./_ui/return-link";
import { SealRing } from "./_ui/seals";

export default function Landing() {
  return (
    <div className="landing">
      <section className="landing-words">
        <h1>
          To switch off this light,{" "}
          <br />
          you will need a <em>permit.</em>
        </h1>
        <p className="lede">
          One bulb. Twelve procedures, four departments and one countersignature, which is yours. The bulb stays lit
          until every one of them is genuinely done.
        </p>
        <div className="actions">
          <ApplyButton />
          <Link className="button" href="/exhibits">
            Read a finished case
          </Link>
        </div>
        <ReturnLink />
        <ConnectionLine onlyFaults />
        <dl className="baseline">
          <div>
            <dt>An ordinary switch</dt>
            <dd>1 write</dd>
          </div>
          <div>
            <dt>This Department</dt>
            <dd>12 procedures</dd>
          </div>
          <div>
            <dt>Difference in darkness</dt>
            <dd>none</dd>
          </div>
        </dl>
      </section>
      <section className="landing-lamp" aria-label="The lamp in question">
        <SealRing on />
      </section>
    </div>
  );
}
