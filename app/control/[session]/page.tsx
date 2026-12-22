import type { Metadata } from "next";
import { ControlDesk } from "./control";

export const metadata: Metadata = { title: "Stress desk" };

export default async function ControlPage({ params }: { params: Promise<{ session: string }> }) {
  return <ControlDesk sessionId={(await params).session} />;
}
