import type { Metadata } from "next";
import { Receipt } from "./receipt";

export const metadata: Metadata = { title: "Receipt" };

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ requestId: string }>;
  searchParams: Promise<{ desk?: string }>;
}) {
  return <Receipt requestId={(await params).requestId} desk={(await searchParams).desk} />;
}
