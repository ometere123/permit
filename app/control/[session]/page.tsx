import type { Metadata } from "next";
import { ControlDesk } from "./control";

export const metadata: Metadata = { title: "Stress desk" };

export default async function ControlPage({
  params,
  searchParams,
}: {
  params: Promise<{ session: string }>;
  searchParams: Promise<{ fresh?: string }>;
}) {
  const [{ session }, { fresh }] = await Promise.all([params, searchParams]);
  return <ControlDesk key={session} sessionId={session} fresh={fresh === "1"} />;
}
