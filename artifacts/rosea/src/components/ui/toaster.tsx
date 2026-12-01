import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from '@/components/ui/toast';
import { useToast } from '@/hooks/use-toast';
import { useI18n } from '@/lib/i18n';

export function Toaster() {
  const { toasts } = useToast();
  const { t, lang } = useI18n();

  return (
    <ToastProvider label={lang === 'ar' ? 'الإشعارات' : 'Notifications'} swipeDirection={lang === 'ar' ? 'left' : 'right'}>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}
            className="rounded-[1.3rem] border-[hsl(var(--rose)/.28)] bg-[hsl(var(--card)/.96)] shadow-[0_16px_40px_-22px_hsl(343_55%_35%/.55)] duration-200 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95">
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose aria-label={t.toastClose} />
          </Toast>
        );
      })}
      <ToastViewport />
    </ToastProvider>
  );
}
