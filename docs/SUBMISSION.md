# Submission pack

The entry was submitted on 22 December 2026 and cannot be edited, so the deployed
URL, the repository, the film's address and length, and every claim in the pitch
stay as written below.

## Competition facts (checked 22 December 2026)

Source: the [competition page](https://www.inngest.com/12-days-of-workflows#build-a-thon).

| Item | Finding |
|---|---|
| Deadline | "Submit by 11:59 p.m. ET on December 23." |
| Winners | "picked live with CodeTV, December 29", 10am PT / 1pm ET |
| Prizes | $3,000 first; $2,000 "split between second and third"; honorable mentions |
| Requirements | All twelve primitives; "one simple thing, in the most complicated way you can make work"; deployed where it can be tried, code in a public GitHub repo; "Make it weird!" |
| Course repository | The page also says "Start from the course repo". It is not among the four rules. PERMIT was written new, not forked from it |

## As submitted

**Deployed URL:** https://permit-illumination.vercel.app

**GitHub repo:** https://github.com/ometere123/permit

**Pitch — why is it weird, and why does it work?**

```text
To switch off one light bulb, you need a permit, four departments and a mandatory pause in case you have feelings about it.

It works because the bureaucracy isn't decoration: all twelve primitives carry the case. Jam the stamp press, lose a department's file or race two applications for one lamp. The virtual bulb goes dark exactly once or not at all, and you get a signed receipt.

Film (2:32): https://permit-illumination.vercel.app/demo/permit-demo.mp4
```

The two notice writers are deterministic templates, not a language model.

## Links

| What | Where |
|---|---|
| The film, 2 min 32 s, sound and captions | https://permit-illumination.vercel.app/demo/permit-demo.mp4 |
| Public exhibits with receipts | https://permit-illumination.vercel.app/exhibits |
| Judge and developer guide | https://permit-illumination.vercel.app/guide |
| Evidence, and a run for each primitive | https://github.com/ometere123/permit/blob/main/EVIDENCE.md and https://github.com/ometere123/permit/blob/main/evidence/cloud/PROOF.md |
| One guest's application, start to finish | https://github.com/ometere123/permit/tree/main/evidence/cloud/release/guest-journey |

## 90-second judge route

1. Front page: the bulb is on. Press **Apply to switch it off**.
2. Type a reason and watch the preview clerk wait for you to stop.
3. File, then countersign when asked.
4. Watch the seals ink, then the lights-out. Press any seal to read its file.
5. Press **Make it go wrong**. The stress desk opens on three failures: a jammed
   stamp press, two applications for one lamp, and a withdrawal.

No allowance or no time: the [film](../public/demo/permit-demo.mp4) and the
[public exhibits](https://permit-illumination.vercel.app/exhibits).

## Until judging ends

- Keep the site, the repository and `/demo/permit-demo.mp4` where they are.
- Inngest keeps traces for 24 hours on the free plan. The case files and exhibits
  keep their own copies.
- Check `GET /api/status` before the livestream (see [OPERATIONS.md](../OPERATIONS.md)).
