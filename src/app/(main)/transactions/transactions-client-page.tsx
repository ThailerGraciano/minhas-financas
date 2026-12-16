'use client';

import { useCallback } from 'react';

import { getTransactions } from '@/app/actions/transactions';
import type { LinkedTargetSummary } from '@/app/actions/open-finance';
import { groupPairedTransfers } from '@/lib/transfer-utils';
import { TransactionList } from './transaction-list';
import { TransactionSummaryCards } from './transaction-summary-cards';
import { ClientDataLoader } from '@/components/client-data-loader';
import { PageHeader } from '@/components/page-header';
import { ScopedOpenFinanceTrigger } from '@/components/open-finance/scoped-open-finance-modal';
import { RecentTransactionsSheet } from '@/components/recent-transactions-sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { History } from 'lucide-react';

type TransactionsData = Awaited<ReturnType<typeof getTransactions>>;

export function TransactionsClientPage({
  closingDay,
  initialTransactions,
  initialAccountId,
  accounts,
  linkedOpenFinance,
  selectedAccountName,
}: {
  closingDay: number;
  initialTransactions: TransactionsData;
  initialAccountId?: number;
  accounts: { id: number; name: string }[];
  linkedOpenFinance?: LinkedTargetSummary | null;
  selectedAccountName?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const handleAccountChange = (value: string) => {
    const current = new URLSearchParams(Array.from(searchParams.entries()));
    if (value === 'all') {
      current.delete('accountId');
    } else {
      current.set('accountId', value);
    }
    const search = current.toString();
    const query = search ? `?${search}` : '';
    router.push(`${pathname}${query}`);
  };

  const renderHeader = (transactions: TransactionsData) => {
    const totalCount = groupPairedTransfers(transactions).length;

    return (
      <PageHeader
        title="Transações"
        badge={
          <Badge variant="lavender" className="tabular-financial">
            {totalCount} {totalCount === 1 ? 'lançamento' : 'lançamentos'}
          </Badge>
        }
        subtitle={
          selectedAccountName
            ? `Extrato filtrado pela conta ${selectedAccountName}`
            : 'Extrato completo, busca e status por competência'
        }
      />
    );
  };

  const renderHeaderActions = (_transactions: TransactionsData, selectedMonth: string) => (
    <>
      {initialAccountId && linkedOpenFinance ? (
        <ScopedOpenFinanceTrigger
          targetKind="account"
          targetId={initialAccountId}
          targetName={
            selectedAccountName ||
            linkedOpenFinance.externalAccountNames[0] ||
            'Conta'
          }
          pendingCount={linkedOpenFinance.pendingCount}
          institutionNames={linkedOpenFinance.institutionNames}
          triggerVariant="compact-outline"
          buttonLabel="Open Finance"
        />
      ) : null}

      <RecentTransactionsSheet
        currentSelectedMonth={selectedMonth}
        trigger={
          <Button
            type="button"
            variant="glass"
            className="h-10 gap-2 text-xs sm:text-sm font-medium shrink-0"
          >
            <History className="size-4 text-primary" />
            <span>Últimos Cadastros</span>
          </Button>
        }
      />

      <Select value={initialAccountId?.toString() || 'all'} onValueChange={handleAccountChange}>
        <SelectTrigger className="w-full sm:w-[205px] surface-glass-interactive border-glass-border">
          <SelectValue placeholder="Todas as contas" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todas as contas</SelectItem>
          {accounts.map((acc) => (
            <SelectItem key={acc.id} value={acc.id.toString()}>
              {acc.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );

  const fetchTransactions = useCallback(
    (month: string) => getTransactions(month, initialAccountId),
    [initialAccountId]
  );

  return (
    <ClientDataLoader
      closingDay={closingDay}
      initialData={initialTransactions}
      fetchAction={fetchTransactions}
      headerContent={renderHeader}
      headerActions={renderHeaderActions}
    >
      {(transactions) => (
        <div className="space-y-6">
          <TransactionSummaryCards transactions={transactions} accountId={initialAccountId} />
          <TransactionList transactions={transactions} />
        </div>
      )}
    </ClientDataLoader>
  );
}
