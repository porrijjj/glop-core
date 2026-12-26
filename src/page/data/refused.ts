import { TRPCClientError } from '@trpc/client';

/** Whether glop said no itself. Without an answer from it, asking again helps. */
export const isRefused = (error: Error) => error instanceof TRPCClientError && Boolean(error.data);
