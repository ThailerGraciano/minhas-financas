import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { LoadingState } from "@/components/ui/loading-spinner";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando conteúdo">
      {/* Header skeleton + inline indicator */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton variant="text" className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex items-center gap-3">
          <LoadingState variant="inline" label="Sincronizando dados..." />
          <Skeleton className="h-10 w-52 rounded-full" />
        </div>
      </div>

      {/* KPI cards skeleton */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <Card key={item} variant="glass" size="sm">
            <CardHeader className="pb-1">
              <div className="flex items-center justify-between gap-2">
                <Skeleton variant="text" className="h-3.5 w-24" />
                <Skeleton variant="circle" className="size-7" />
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <Skeleton className="h-7 w-36" />
              <Skeleton variant="text" className="h-3 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Main grid skeleton */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card variant="glass" className="lg:col-span-2">
          <CardHeader>
            <Skeleton className="h-5 w-44" />
            <Skeleton variant="text" className="h-3.5 w-64 max-w-full" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton variant="card" className="h-64 w-full" />
          </CardContent>
        </Card>

        <Card variant="glass">
          <CardHeader>
            <Skeleton className="h-5 w-36" />
            <Skeleton variant="text" className="h-3.5 w-48 max-w-full" />
          </CardHeader>
          <CardContent className="space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="surface-base flex items-center justify-between gap-3 rounded-xl p-3">
                <div className="flex items-center gap-3">
                  <Skeleton variant="circle" className="size-8" />
                  <div className="space-y-1.5">
                    <Skeleton variant="text" className="h-3.5 w-28" />
                    <Skeleton variant="text" className="h-3 w-16" />
                  </div>
                </div>
                <Skeleton variant="text" className="h-4 w-20" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
