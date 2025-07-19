import { Worker, Job } from 'bullmq';
import os from 'os';
import { QUEUE_1_NAME, QUEUE_2_NAME, dlqQueue } from '../shared/queues';
import { connection } from '../shared/redis';
import { logger } from '../shared/logger';

const cpuCount = os.cpus().length;
const safeCpuConcurrency = Math.max(1, cpuCount - 1);
const ioConcurrency = Math.max(2, cpuCount * 2);

const type1Processor = async (job: Job) => {
  logger.info({ jobId: job.id, data: job.data }, '[Type 1 Processor] Starting');

  if (job.data.shouldFail) {
    throw new Error('Planned failure for DLQ test');
  }

  await new Promise((resolve) => setTimeout(resolve, job.data.duration || 1000));
  logger.info({ jobId: job.id }, '[Type 1 Processor] Completed');
  return { processedBy: 'type1', result: 'success' };
};

const type2Processor = async (job: Job) => {
  logger.info({ jobId: job.id, data: job.data }, '[Type 2 Processor] Starting Heavy Task');
  const duration = job.data.duration || 2000;

  // Simulate heavy work
  await new Promise((resolve) => setTimeout(resolve, duration));

  logger.info({ jobId: job.id }, '[Type 2 Processor] Completed');
  return { processedBy: 'type2', result: 'heavy-success' };
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const createWorker = (name: string, processor: (job: Job) => Promise<any>, concurrency: number) => {
  const worker = new Worker(name, processor, {
    connection,
    concurrency,
  });

  worker.on('completed', (job) => {
    logger.info({ jobId: job.id, worker: name }, 'Job completed');
  });

  worker.on('failed', async (job, err) => {
    logger.error({ jobId: job?.id, worker: name, err }, 'Job failed');

    if (job && job.attemptsMade >= job.opts.attempts!) {
      logger.warn({ jobId: job.id, worker: name }, 'Job exhausted retries. Moving to DLQ.');

      try {
        await dlqQueue.add(
          'dlq-job',
          {
            originalData: job.data,
            originalId: job.id,
            failedReason: job.failedReason,
            queueName: name,
          },
          {
            removeOnComplete: true,
          },
        );
        await job.remove(); // Optional: remove from source "failed" list to avoid clutter
        logger.info({ jobId: job.id }, 'Moved to DLQ');
      } catch (e) {
        logger.error({ error: e }, 'Failed to move job to DLQ');
      }
    }
  });

  return worker;
};

const worker1 = createWorker(QUEUE_1_NAME, type1Processor, ioConcurrency);
const worker2 = createWorker(QUEUE_2_NAME, type2Processor, safeCpuConcurrency);

logger.info(
  {
    cpuCount,
    ioConcurrency,
    safeCpuConcurrency,
  },
  `Workers started for ${QUEUE_1_NAME} and ${QUEUE_2_NAME}`,
);

// Graceful shutdown
const gracefulShutdown = async () => {
  logger.info('Stopping Workers...');
  await Promise.all([worker1.close(), worker2.close()]);
  process.exit(0);
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);
