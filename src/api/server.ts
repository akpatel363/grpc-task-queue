import path from 'path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import {
  processingQueue1,
  processingQueue2,
  QUEUE_REGISTRY,
  getQueueByPrefix,
} from '../shared/queues';
import { logger } from '../shared/logger';

import {
  SubmitJobRequest,
  SubmitJobResponse,
  JobIdRequest,
  JobStatusResponse,
  StatsResponse,
  CancelJobResponse,
} from '../shared/types';

const PROTO_PATH = path.join(__dirname, '../proto/job.proto');
const PORT = process.env.PORT || '3000';

const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const jobProto = grpc.loadPackageDefinition(packageDefinition).job as any;

const submitJob = async (
  call: grpc.ServerUnaryCall<SubmitJobRequest, SubmitJobResponse>,
  callback: grpc.sendUnaryData<SubmitJobResponse>,
) => {
  const { type, duration, priority, delay, attempts, backoff } = call.request;

  try {
    const jobData = { duration, type };

    // Construct options object, only including defined values to allow defaults to take over
    const opts: {
      priority?: number;
      delay: number;
      attempts?: number;
      backoff?: { type: string; delay: number };
    } = {
      priority,
      delay: delay || 0,
    };
    if (attempts) opts.attempts = attempts;
    if (backoff) opts.backoff = backoff;

    let globalId = '';

    const config = QUEUE_REGISTRY[type];

    if (!config) {
      return callback({
        code: grpc.status.INVALID_ARGUMENT,
        details: `Invalid job type: ${type}`,
      });
    }

    const job = await config.queue.add(config.name, jobData, opts);
    globalId = `${config.prefix}:${job.id}`;

    logger.info({ jobId: job.id, globalId, type }, 'Job submitted via gRPC');
    callback(null, { id: globalId, status: 'queued', message: 'Job submitted successfully' });
  } catch (error) {
    logger.error({ error }, 'Failed to submit job');
    callback({
      code: grpc.status.INTERNAL,
      details: 'Failed to submit job',
    });
  }
};

const getJobStatus = async (
  call: grpc.ServerUnaryCall<JobIdRequest, JobStatusResponse>,
  callback: grpc.sendUnaryData<JobStatusResponse>,
) => {
  const { id } = call.request;

  try {
    const [queuePrefix, realId] = id.split(':');
    const jobQueue = getQueueByPrefix(queuePrefix);

    if (!jobQueue) {
      return callback({
        code: grpc.status.INVALID_ARGUMENT,
        details: 'Invalid Job ID format or unknown queue prefix',
      });
    }

    const job = await jobQueue.getJob(realId);

    if (!job) {
      return callback({
        code: grpc.status.NOT_FOUND,
        details: 'Job not found',
      });
    }

    const state = await job.getState();
    const progress = job.progress;

    callback(null, {
      id: id,
      state,
      progress: typeof progress === 'number' ? progress : 0,
      result: JSON.stringify(job.returnvalue),
      failedReason: job.failedReason || '',
    });
  } catch (error) {
    logger.error({ error }, 'Error fetching job status');
    callback({
      code: grpc.status.INTERNAL,
      details: 'Error fetching job status',
    });
  }
};

const cancelJob = async (
  call: grpc.ServerUnaryCall<JobIdRequest, CancelJobResponse>,
  callback: grpc.sendUnaryData<CancelJobResponse>,
) => {
  const { id } = call.request;
  try {
    const [queuePrefix, realId] = id.split(':');
    const jobQueue = getQueueByPrefix(queuePrefix);

    if (!jobQueue) {
      return callback({
        code: grpc.status.INVALID_ARGUMENT,
        details: 'Invalid Job ID format or unknown queue prefix',
      });
    }

    const job = await jobQueue.getJob(realId);

    if (!job) {
      return callback({
        code: grpc.status.NOT_FOUND,
        details: 'Job not found',
      });
    }

    // Try to remove the job.
    await job.remove();
    logger.info({ jobId: id }, 'Job cancelled successfully');

    callback(null, {
      id,
      status: 'cancelled',
    });
  } catch (error) {
    logger.error({ error, jobId: id }, 'Error cancelling job');
    const msg = (error as Error).message || '';

    if (msg.includes('locked')) {
      return callback({
        code: grpc.status.ABORTED,
        details: 'Cannot cancel job: It is currently being processed (locked)',
      });
    }

    callback({
      code: grpc.status.INTERNAL,
      details: `Failed to cancel job: ${msg}`,
    });
  }
};

const getStats = async (
  _call: grpc.ServerUnaryCall<unknown, StatsResponse>,
  callback: grpc.sendUnaryData<StatsResponse>,
) => {
  try {
    const q1Counts = await processingQueue1.getJobCounts();
    const q2Counts = await processingQueue2.getJobCounts();

    // Aggregate counts
    const stats = {
      waiting: q1Counts.waiting + q2Counts.waiting,
      active: q1Counts.active + q2Counts.active,
      completed: q1Counts.completed + q2Counts.completed,
      failed: q1Counts.failed + q2Counts.failed,
      delayed: q1Counts.delayed + q2Counts.delayed,
    };

    callback(null, stats);
  } catch (error) {
    logger.error({ error }, 'Error fetching stats');
    callback({
      code: grpc.status.INTERNAL,
      details: 'Error fetching stats',
    });
  }
};

const server = new grpc.Server();
server.addService(jobProto.JobService.service, {
  SubmitJob: submitJob,
  GetJobStatus: getJobStatus,
  CancelJob: cancelJob,
  GetStats: getStats,
});

server.bindAsync(`0.0.0.0:${PORT}`, grpc.ServerCredentials.createInsecure(), () => {
  logger.info(`gRPC Server running on port ${PORT}`);
});

// Graceful shutdown
const gracefulShutdown = async () => {
  logger.info('Stopping gRPC server...');
  server.tryShutdown(async () => {
    await processingQueue1.close();
    await processingQueue2.close();
    process.exit(0);
  });
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);
