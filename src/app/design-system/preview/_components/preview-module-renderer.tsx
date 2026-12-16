"use client";

import { AccountsClientPage } from "@/app/(main)/accounts/accounts-client-page";
import { BudgetsClientPage } from "@/app/(main)/budgets/budgets-client-page";
import { DashboardClientPage } from "@/app/(main)/dashboard-client-page";
import { OpenFinanceHub } from "@/app/(main)/import/open-finance-hub";
import { LoansClientPage } from "@/app/(main)/loans/loans-client-page";
import { MarketClientPage } from "@/app/(main)/market/market-client-page";
import { Suspense } from "react";
import {
  PREVIEW_ACCOUNTS_LIST,
  PREVIEW_BUDGET_DATA,
  PREVIEW_CLOSING_DAY,
  PREVIEW_DASHBOARD_DATA,
  PREVIEW_LOANS_DATA,
  PREVIEW_MARKET_DATA,
  PREVIEW_OPEN_FINANCE_BY_ACCOUNT,
  PREVIEW_OPEN_FINANCE_OVERVIEW,
} from "../fixtures";
import {
  CreditCardDetailPreview,
  CreditCardReconcilePreview,
  CreditCardsPreview,
} from "./credit-cards-preview";
import { PlanningPreview, PowerGridPreview } from "./planning-power-grid-preview";
import { PreviewMainShell } from "./preview-main-shell";
import type { PreviewModuleId } from "./preview-module-registry";
import { AssistantPreview, CategoriesPreview, SettingsPreview, WidgetPreview } from "./tools-preview";
import { TransactionsPreview } from "./transactions-preview";

function renderModuleContent(moduleId: PreviewModuleId) {
  switch (moduleId) {
    case "dashboard":
      return <DashboardClientPage closingDay={PREVIEW_CLOSING_DAY} initialData={PREVIEW_DASHBOARD_DATA} />;
    case "transactions":
      return <TransactionsPreview />;
    case "accounts":
      return (
        <AccountsClientPage
          initialAccounts={PREVIEW_ACCOUNTS_LIST}
          openFinanceByAccountId={PREVIEW_OPEN_FINANCE_BY_ACCOUNT}
        />
      );
    case "credit-cards":
      return <CreditCardsPreview />;
    case "credit-card-detail":
      return <CreditCardDetailPreview />;
    case "credit-card-reconcile":
      return <CreditCardReconcilePreview />;
    case "budgets":
      return <BudgetsClientPage initialData={PREVIEW_BUDGET_DATA} closingDay={PREVIEW_CLOSING_DAY} />;
    case "planning":
      return <PlanningPreview />;
    case "power-grid":
      return <PowerGridPreview />;
    case "loans":
      return <LoansClientPage data={PREVIEW_LOANS_DATA} />;
    case "market":
      return <MarketClientPage closingDay={PREVIEW_CLOSING_DAY} initialData={PREVIEW_MARKET_DATA} />;
    case "categories":
      return <CategoriesPreview />;
    case "import":
      return <OpenFinanceHub initialData={PREVIEW_OPEN_FINANCE_OVERVIEW} />;
    case "assistant":
      return <AssistantPreview />;
    case "settings":
      return <SettingsPreview />;
    case "widget":
      return <WidgetPreview />;
  }
}

export function PreviewModuleRenderer({ moduleId }: { moduleId: PreviewModuleId }) {
  if (moduleId === "widget") {
    return (
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        {renderModuleContent("widget")}
      </Suspense>
    );
  }

  return (
    <PreviewMainShell>
      <Suspense fallback={null}>{renderModuleContent(moduleId)}</Suspense>
    </PreviewMainShell>
  );
}
