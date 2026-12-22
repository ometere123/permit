# Submission pack

The owner reports the form submitted on 22 December 2026. It cannot be edited, so
the deployed URL, the repository, the film's address and length, and every claim
in the pitch stay as written below.

## Competition facts (checked 22 December 2026)

Sources: the [competition page](https://www.inngest.com/12-days-of-workflows#build-a-thon)
and the [raffle rules](https://www.inngest.com/12-days-of-workflows/raffle-rules).

| Item | Finding |
|---|---|
| Deadline | "Submit by 11:59 p.m. ET on December 23." (04:59 UTC, 24 December; 05:59 in Lagos) |
| Winners | "picked live with CodeTV, December 29", 10am PT / 1pm ET (7pm in Lagos) |
| Prizes | $3,000 first; $2,000 "split between second and third"; honorable mentions |
| Requirements | All twelve primitives; "one simple thing, in the most complicated way you can make work"; deployed where it can be tried, code in a public GitHub repo; "Make it weird!" |
| Course repository | The page also says "Start from the course repo". It is not among the four rules above. PERMIT was written new, not forked from it |
| Form fields | Name, email, company, LinkedIn profile, deployed URL, GitHub repo URL, pitch, and "My workflow uses all twelve primitives" |
| Eligibility from Nigeria | Confirmed by the owner. The published pages: The competition page states no eligibility or country terms for the build-a-thon. The raffle rules (US residents only) say the build-a-thon "is a skill-based contest with its own terms", but those terms are not published on the pages read |
| Judging criteria, originality, ownership, prize tax | **Unresolved.** Not published for the build-a-thon |

## The form, as submitted

It is on the [competition page](https://www.inngest.com/12-days-of-workflows#build-a-thon).
Every field is required, and LinkedIn accepts only a linkedin.com link.

| Field | What to enter |
|---|---|
| Name | yours |
| Email | yours |
| Company | yours |
| LinkedIn profile | yours ("So we can tag you when we share it") |
| Deployed URL | `https://permit-illumination.vercel.app` |
| GitHub repo URL | `https://github.com/ometere123/permit` |
| Pitch your workflow | the text below |
| My workflow uses all twelve primitives | tick it |
| Submit my workflow | you press it |

## Links to have ready

| What | Where |
|---|---|
| The film, 2 min 32 s, sound and captions | https://permit-illumination.vercel.app/demo/permit-demo.mp4 |
| Public exhibits with receipts | https://permit-illumination.vercel.app/exhibits |
| Judge and developer guide | https://permit-illumination.vercel.app/guide |
| Evidence, and a run for each primitive | https://github.com/ometere123/permit/blob/main/EVIDENCE.md and https://github.com/ometere123/permit/blob/main/evidence/cloud/PROOF.md |
| One guest's application, start to finish | https://github.com/ometere123/permit/tree/main/evidence/cloud/guest-journey |

The form has no field for these. The pitch links the film; the README links the film and the evidence.

## Form content

**Pitch — why is it weird, and why does it work?**

The form allows 500 characters; this is about 460.

```text
To switch off one light bulb, you need a permit, four departments and a mandatory pause in case you have feelings about it.

It works because the bureaucracy isn't decoration: all twelve primitives carry the case. Jam the stamp press, lose a department's file or race two applications for one lamp. The virtual bulb goes dark exactly once or not at all, and you get a signed receipt.

Film (2:32): https://permit-illumination.vercel.app/demo/permit-demo.mp4
```

The two notice writers are deterministic templates, not a language model. Say so
if asked.

## 90-second judge route

1. Front page: the bulb is on. Press **Apply to switch it off**.
2. Type a reason and watch the preview clerk wait for you to stop.
3. File, then countersign when asked.
4. Watch the seals ink, then the lights-out. Press any seal to read its file.
5. Open the receipt, then try one of the forgery buttons.
6. On the stress desk, jam the stamp press or run **File both**.

No allowance or no time: the [film](../public/demo/permit-demo.mp4) and the
[public exhibits](https://permit-illumination.vercel.app/exhibits).

## Until judging ends

- Keep the site, the repository and `/demo/permit-demo.mp4` where they are.
- Inngest keeps traces for 24 hours on the free plan: screenshot a few runs in
  your dashboard if you want to show them live on 29 December.
- Check `GET /api/status` before the livestream (see [OPERATIONS.md](../OPERATIONS.md)).
