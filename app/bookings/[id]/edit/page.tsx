import { Suspense } from "react";
import { Workspace } from "../../../components/workspace";
import { Notice } from "../../../components/ui";

async function Editor({ params }: PageProps<"/bookings/[id]/edit">) {
  const { id } = await params;
  return <Workspace view="edit" id={id} />;
}

export default function Page(props: PageProps<"/bookings/[id]/edit">) {
  return <Suspense fallback={<Notice>جارٍ التحميل…</Notice>}><Editor {...props} /></Suspense>;
}
