import type { Metadata } from "next";
import { Invitation } from "./Invitation";

export const metadata: Metadata = { title: "Invitation · StudioFlow" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <Invitation token={(await params).token} />;
}
