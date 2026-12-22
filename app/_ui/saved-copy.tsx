/** Said plainly whenever a page is showing the committed copy, not the live ledger. */
export function SavedCopy({ at }: { at: number }) {
  return (
    <p className="connection" data-connection="unreachable" role="status">
      The live ledger is not answering. This is a saved copy taken {new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC.
    </p>
  );
}
