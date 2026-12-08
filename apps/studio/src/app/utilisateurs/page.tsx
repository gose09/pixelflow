import type { Metadata } from "next";
import { Users } from "./Users";

export const metadata: Metadata = { title: "Utilisateurs · StudioFlow" };

export default function Page() {
  return <Users />;
}
