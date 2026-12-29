import { GuestApp } from "@/components/guest/GuestApp";

export default async function RoomPage({ params }: PageProps<"/r/[code]">) {
  const { code } = await params;
  return <GuestApp code={code} />;
}
