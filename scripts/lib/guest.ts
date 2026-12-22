/** A guest of the Department, speaking to the public HTTP API like a browser would. */
import type { CaseView, DeskView, DraftView, DrillView, SignedReceipt } from "../../shared/contract";
import type { DrillKind, Fixture, Priority } from "../../shared/domain";

export type Target = { base: string; operatorKey?: string; bypass?: string };

export class Guest {
  sessionId = "";
  private token = "";
  revision = 0;
  draftId = "";
  private target: Target;
  private constructor(target: Target) {
    this.target = target;
  }

  static async open(target: Target) {
    const guest = new Guest(target);
    const session = await guest.expect<{ sessionId: string; token: string }>(201, "POST", "/api/session", {});
    guest.sessionId = session.sessionId;
    guest.token = session.token;
    guest.draftId = (await guest.desk()).draft.id;
    return guest;
  }

  async call(method: string, path: string, body?: unknown, token = this.token) {
    const headers: Record<string, string> = {};
    if (token) headers.authorization = `Bearer ${token}`;
    if (this.target.operatorKey) headers["x-permit-operator"] = this.target.operatorKey;
    if (this.target.bypass) headers["x-vercel-protection-bypass"] = this.target.bypass;
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await fetch(`${this.target.base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { error: text.slice(0, 200) };
    }
    return { status: res.status, body: json as Record<string, unknown> };
  }

  async expect<T>(status: number, method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.call(method, path, body);
    if (res.status !== status) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(res.body)}`);
    return res.body as T;
  }

  desk = () => this.expect<DeskView>(200, "GET", `/api/session/${this.sessionId}`);

  async write(reason: string) {
    this.revision += 1;
    return this.expect<DraftView>(200, "POST", `/api/drafts/${this.draftId}/edit`, { sessionId: this.sessionId, revision: this.revision, reason });
  }

  async file(options: { fixtures?: Fixture[]; priority?: Priority; key?: string } = {}) {
    const filed = await this.expect<{ requestId: string; formHash: string }>(201, "POST", "/api/requests", {
      sessionId: this.sessionId,
      revision: this.revision,
      ...options,
    });
    return filed.requestId;
  }

  view = (requestId: string) => this.expect<CaseView>(200, "GET", `/api/requests/${requestId}?desk=${this.sessionId}`);

  async until(requestId: string, done: (view: CaseView) => boolean, label: string, seconds = 120) {
    const deadline = Date.now() + seconds * 1000;
    for (;;) {
      const view = await this.view(requestId);
      if (done(view)) return view;
      if (Date.now() > deadline) throw new Error(`timed out waiting for ${label}; case is ${view.status}: ${view.statusReason ?? ""}`);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  async countersign(requestId: string) {
    const view = await this.until(requestId, (v) => v.approval.nonce !== null, "the countersignature window");
    await this.expect(200, "POST", `/api/requests/${requestId}/approve`, { sessionId: this.sessionId, nonce: view.approval.nonce });
    return view.approval.nonce!;
  }

  withdraw = (requestId: string) =>
    this.expect<{ cancelled: boolean; status: string }>(200, "POST", `/api/requests/${requestId}/cancel`, { sessionId: this.sessionId });

  receipt = (requestId: string) =>
    this.expect<SignedReceipt>(200, "GET", `/api/requests/${requestId}/receipt?desk=${this.sessionId}`);

  async drill(kind: DrillKind, requestId?: string) {
    const { drillId } = await this.expect<{ drillId: string }>(201, "POST", "/api/stress", { sessionId: this.sessionId, kind, requestId });
    return drillId;
  }

  async drillResult(drillId: string, done: (drill: DrillView) => boolean, seconds = 90) {
    const deadline = Date.now() + seconds * 1000;
    for (;;) {
      const all = await this.expect<DrillView[]>(200, "GET", `/api/stress?desk=${this.sessionId}`);
      const drill = all.find((d) => d.id === drillId)!;
      if (done(drill)) return drill;
      if (Date.now() > deadline) throw new Error(`timed out on drill ${drill.kind}; ${drill.marks.length} marks`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}
