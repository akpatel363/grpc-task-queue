import path from 'path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { SubmitJobRequest, SubmitJobResponse, StatsResponse } from '../src/shared/types';

const PROTO_PATH = path.join(__dirname, '../src/proto/job.proto');
const PORT = 3000;

const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const jobProto = grpc.loadPackageDefinition(packageDefinition).job as grpc.GrpcObject;
const JobService = jobProto.JobService as grpc.ServiceClientConstructor;
const client = new JobService(`localhost:${PORT}`, grpc.credentials.createInsecure());

type JobServiceClient = grpc.Client & {
  SubmitJob: (
    req: SubmitJobRequest,
    cb: grpc.requestCallback<SubmitJobResponse>,
  ) => grpc.ClientUnaryCall;
  GetStats: (req: object, cb: grpc.requestCallback<StatsResponse>) => grpc.ClientUnaryCall;
};

const typedClient = client as unknown as JobServiceClient;

const submitJob = (
  type: 'type1' | 'type2',
  duration: number,
  priority: number = 1,
): Promise<SubmitJobResponse> => {
  return new Promise((resolve, reject) => {
    typedClient.SubmitJob({ type, duration, priority }, (err, response) => {
      if (err) return reject(err);
      if (response) resolve(response);
    });
  });
};

const getStats = (): Promise<StatsResponse> => {
  return new Promise((resolve, reject) => {
    typedClient.GetStats({}, (err, response) => {
      if (err) return reject(err);
      if (response) resolve(response);
    });
  });
};

const run = async () => {
  console.log('--- Starting Test ---');
  const startTime = Date.now();

  const TOTAL_JOBS = 500;
  const statsStart = await getStats();
  console.log('Initial Stats:', statsStart);
  const initialCompleted = statsStart.completed;

  const promises = [];
  for (let i = 0; i < TOTAL_JOBS; i++) {
    const type: 'type1' | 'type2' = i % 2 === 0 ? 'type1' : 'type2';
    const duration = type === 'type1' ? 500 : 1000;
    promises.push(submitJob(type, duration));
  }

  await Promise.all(promises);
  console.log('Submitted all jobs');

  while (true) {
    const stats = await getStats();
    const currentCompleted = stats.completed - initialCompleted;
    const currentFailed = stats.failed - statsStart.failed;

    const done = currentCompleted + currentFailed;

    process.stdout.write(
      `\rWaiting: ${stats.waiting} | Active: ${stats.active} | Completed Delta: ${currentCompleted} | Failed Delta: ${currentFailed}`,
    );

    if (done >= TOTAL_JOBS) {
      console.log('\nAll jobs processed');
      break;
    }

    await new Promise((r) => setTimeout(r, 1000));
  }

  const durationSeconds = (Date.now() - startTime) / 1000;
  console.log(`\nTests completed in ${durationSeconds.toFixed(2)}s`);
  const finalStats = await getStats();
  console.log('Final Stats:', finalStats);
};

run();
