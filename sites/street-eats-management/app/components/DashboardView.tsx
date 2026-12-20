import type { User } from "@/lib/auth/store";
import type { Dashboard } from "@/lib/sales/store";
import type { StockItem } from "@/lib/stock/store";
import CategorySales from "./CategorySales";
import KpiCards from "./KpiCards";
import SalesTrend from "./SalesTrend";
import Sidebar from "./Sidebar";
import { LowStock, StockUsed, TopItems } from "./Tables";
import Topbar from "./Topbar";
import type { Branch } from "@/lib/branches/store";

type Props = { user: User; data: Dashboard; low: StockItem[]; days: number; branch: string; branches: Branch[] };

export default function DashboardView({ user, data, low, days, branch, branches }: Props) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Dashboard" />
      <div className="min-w-0 flex-1">
        <Topbar userName={user.name} from={data.from} to={data.to} days={days} branch={branch} branches={branches} lowCount={low.length} />
        {/* The layout follows the space beside the sidebar, not the window. */}
        <main className="@container p-4 sm:p-6">
          <div className="space-y-4 @2xl:space-y-6">
            <KpiCards now={data.now} before={data.before} days={days} />
            <div className="grid grid-cols-1 gap-4 @2xl:gap-6 @5xl:grid-cols-[1.06fr_1fr]">
              <SalesTrend data={data.trend} />
              <CategorySales data={data.categories} />
            </div>
            <div className="grid grid-cols-1 gap-4 @2xl:gap-6 @min-[68rem]:grid-cols-3">
              <TopItems items={data.top} />
              <StockUsed items={data.used} />
              <LowStock items={low} />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
