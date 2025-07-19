import { Queue } from 'bullmq';
import { connection } from './redis';

export const QUEUE_1_NAME = 'processing-queue-1';
export const QUEUE_2_NAME = 'processing-queue-2';
export const DLQ_NAME = 'dead-letter-queue';

const defaultOptions = {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: 1000,
    removeOnFail: false,
  },
};

export const processingQueue1 = new Queue(QUEUE_1_NAME, defaultOptions);
export const processingQueue2 = new Queue(QUEUE_2_NAME, defaultOptions);
export const dlqQueue = new Queue(DLQ_NAME, defaultOptions);

// Registry for dynamic lookup
export const QUEUE_REGISTRY: Record<string, { queue: Queue; prefix: string; name: string }> = {
  type1: { queue: processingQueue1, prefix: 'q1', name: 'type1-job' },
  type2: { queue: processingQueue2, prefix: 'q2', name: 'type2-job' },
};

export const getQueueByPrefix = (prefix: string): Queue | undefined => {
  if (prefix === 'q1') return processingQueue1;
  if (prefix === 'q2') return processingQueue2;
  return undefined;
};
