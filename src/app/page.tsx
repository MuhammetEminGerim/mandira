import { CustomerInquiryView } from "@/components/customer-inquiry-view";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ kod?: string; q?: string }>;
}) {
  const params = await searchParams;
  const initialQuery = params.kod || params.q || "";
  return <CustomerInquiryView initialQuery={initialQuery} showPanelLink />;
}
