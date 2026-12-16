"use client";

import type { TreemapDataSets } from "@/app/actions/dashboard";
import { CategoryTreemap } from "@/components/charts/ExpenseTreemap";

interface IncomeTreemapProps {
  data: TreemapDataSets;
  showBalance?: boolean;
}

export function IncomeTreemap({ data, showBalance = true }: IncomeTreemapProps) {
  return <CategoryTreemap data={data} showBalance={showBalance} mode="income" />;
}
