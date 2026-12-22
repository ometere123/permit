import type { Metadata } from "next";
import { CaseRoom } from "@/app/_ui/case-room";

export const metadata: Metadata = { title: "Exhibit" };

export default async function ExhibitPage({ params }: { params: Promise<{ requestId: string }> }) {
  return <CaseRoom requestId={(await params).requestId} />;
}
