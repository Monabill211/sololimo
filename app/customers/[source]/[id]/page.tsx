import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Workspace } from "../../../components/workspace";
import { Notice } from "../../../components/ui";

async function Customer({ params }: PageProps<"/customers/[source]/[id]">) {
  const { source, id } = await params;
  if (source !== "system" && source !== "website") notFound();
  return <Workspace view="customer" source={source} id={id} />;
}

export default function Page(props: PageProps<"/customers/[source]/[id]">) {
  return <Suspense fallback={<Notice>جارٍ التحميل…</Notice>}><Customer {...props} /></Suspense>;
}
