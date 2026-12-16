import { base44 } from "@/api/base44Client";

// Lots open for bidding. Same key and request as the Browse page, so the home page
// and Browse share one cached copy and always agree.
export const liveItemsQuery = {
  queryKey: ["items-browse"],
  queryFn: () => base44.entities.Item.filter(
    { status: ["first_bids", "buy_now", "prisometer"] },
    "-created_date",
    200
  ),
  staleTime: 60000,
};
