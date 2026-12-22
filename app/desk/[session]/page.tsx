import type { Metadata } from "next";
import { Desk } from "./desk";

export const metadata: Metadata = { title: "My desk" };

export default async function DeskPage({ params }: { params: Promise<{ session: string }> }) {
  return <Desk sessionId={(await params).session} />;
}
