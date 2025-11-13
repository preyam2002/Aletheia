// Wrapper hook for shadcn toast to maintain compatibility
import { useToast as useShadcnToast } from '@/hooks/use-toast';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export function useToast() {
  const { toast } = useShadcnToast();

  const showToast = (message: string, type: ToastType = 'info') => {
    const variant = type === 'error' ? 'destructive' : 'default';
    
    toast({
      title: type === 'success' ? 'Success' : type === 'error' ? 'Error' : type === 'warning' ? 'Warning' : 'Info',
      description: message,
      variant,
    });
    
    return '';
  };

  return { showToast };
}
