import { feed } from "@/lib/orders/feed";

export const GET = (request: Request) => feed(request, "kitchen");
