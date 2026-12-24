'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiErrorCode } from '@/lib/api-client';
import { useVerifyMobileCode, type MobileCodeSent } from '@/hooks/use-client-portal';

/** The number a code was asked for, what the server said about it, and when. */
export interface MobileCodeRequest extends MobileCodeSent {
    dial_code: string;
    mobile: string;
    sentAt: number;
}

/** After these the old code is of no use: a new one has to be sent. */
const NEEDS_NEW_CODE = ['mobile_code_missing', 'mobile_code_expired', 'mobile_code_locked'];

/**
 * The code sent to a mobile number (Settings > Profile). The number on the
 * account changes only when the code is right; Cancel leaves it as it was.
 */
export function MobileCodeDialog({ request, sending, onResend, onClose, onDone }: {
    request: MobileCodeRequest;
    sending: boolean;
    onResend: () => void;
    onClose: () => void;
    onDone: () => void;
}) {
    const verify = useVerifyMobileCode();
    const [otp, setOtp] = useState('');
    const code = apiErrorCode(verify.error);
    const needsNew = NEEDS_NEW_CODE.includes(code ?? '');

    // Seconds until another code may be asked for. A used-up code can be replaced at once.
    const [now, setNow] = useState(() => request.sentAt);
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(t);
    }, []);
    const wait = Math.max(0, Math.ceil((request.sentAt + (request.resend_in ?? 60) * 1000 - now) / 1000));

    const submit = () => {
        if (otp.length !== 6 || verify.isPending || needsNew) return;
        verify.mutate(otp, { onSuccess: onDone, onError: () => setOtp('') });
    };

    return (
        <Dialog open onOpenChange={(open) => { if (!open && !verify.isPending) onClose(); }}>
            <DialogContent className="sm:max-w-md" data-mobile-code>
                <DialogHeader>
                    <DialogTitle>Confirm your mobile number</DialogTitle>
                    <DialogDescription>
                        We have sent a 6-digit code to {request.sent_to || `${request.dial_code} ${request.mobile}`}. Your number is
                        saved once you enter it.
                    </DialogDescription>
                </DialogHeader>
                <form className="flex min-w-0 flex-col gap-1.5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
                    <Label htmlFor="mobile-code" className="text-xs font-medium text-muted-foreground">Code from your mobile</Label>
                    <Input
                        id="mobile-code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code"
                        value={otp} disabled={needsNew}
                        aria-invalid={verify.isError || undefined} aria-describedby={verify.isError ? 'mobile-code-error' : undefined}
                        onChange={(e) => { setOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); if (verify.isError) verify.reset(); }}
                    />
                    {verify.isError && (
                        <p id="mobile-code-error" role="alert" className="text-[12px] break-words text-destructive">
                            {verify.error instanceof Error ? verify.error.message : 'The code could not be checked. Please try again.'}
                        </p>
                    )}
                    <p className="text-[11.5px] text-muted-foreground">
                        No code?{' '}
                        <button type="button" className="font-medium text-primary hover:underline disabled:no-underline disabled:opacity-60"
                            disabled={sending || (wait > 0 && !needsNew)} onClick={() => { setOtp(''); verify.reset(); onResend(); }}>
                            {sending ? 'Sending…' : wait > 0 && !needsNew ? `Send a new code in ${wait} s` : 'Send a new code'}
                        </button>
                    </p>
                    <DialogFooter className="mt-3">
                        <Button type="button" variant="outline" disabled={verify.isPending} onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={otp.length !== 6 || verify.isPending || needsNew}>
                            {verify.isPending && <Loader2 className="size-3.5 animate-spin" />} Confirm
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
