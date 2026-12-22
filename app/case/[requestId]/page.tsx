import type { Metadata } from "next";
import { CaseRoom } from "@/app/_ui/case-room";

export const metadata: Metadata = { title: "Case" };

export default async function CasePage({
  params,
  searchParams,
}: {
  params: Promise<{ requestId: string }>;
  searchParams: Promise<{ desk?: string }>;
}) {
  return <CaseRoom requestId={(await params).requestId} desk={(await searchParams).desk} />;
}
