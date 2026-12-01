import { useEffect, useRef } from "react";
import type { CustomerOrderStatusValue } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";

export function useOrderStatusNotice(
  reference: string | undefined,
  status: CustomerOrderStatusValue | undefined,
) {
  const previous = useRef<{ reference: string; status: CustomerOrderStatusValue } | null>(null);
  const { toast } = useToast();
  const { t } = useI18n();

  useEffect(() => {
    if (!reference || !status) return;
    if (previous.current?.reference === reference && previous.current.status !== status) {
      toast({
        title: `${t.orders.orderReference}: ${reference}`,
        description: `${t.orders.updateStatus}: ${t.orders[status]}`,
      });
    }
    previous.current = { reference, status };
  }, [reference, status, t, toast]);
}
