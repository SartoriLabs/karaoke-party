import type { Metadata } from "next";
import { AdminApp } from "@/components/admin/AdminApp";

export const metadata: Metadata = { title: "Karaoke Party · TV" };

export default function AdminPage() {
  return <AdminApp />;
}
