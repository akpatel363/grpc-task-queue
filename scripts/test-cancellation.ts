import path from 'path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import {
  SubmitJobRequest,
  SubmitJobResponse,
  CancelJobResponse,
  JobIdRequest,
  JobStatusResponse,
} from '../src/shared/types';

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
  CancelJob: (
    req: JobIdRequest,
    cb: grpc.requestCallback<CancelJobResponse>,
  ) => grpc.ClientUnaryCall;
  GetJobStatus: (
    req: JobIdRequest,
    cb: grpc.requestCallback<JobStatusResponse>,
  ) => grpc.ClientUnaryCall;
};

const typedClient = client as unknown as JobServiceClient;

const submitJob = (
  type: 'type1' | 'type2',
  duration: number,
  delay: number = 0,
): Promise<SubmitJobResponse> => {
  return new Promise((resolve, reject) => {
    typedClient.SubmitJob({ type, duration, delay }, (err, response) => {
      if (err) return reject(err);
      if (response) resolve(response);
    });
  });
};

const cancelJob = (id: string): Promise<CancelJobResponse> => {
  return new Promise((resolve, reject) => {
    typedClient.CancelJob({ id }, (err, response) => {
      if (err) return reject(err);
      if (response) resolve(response);
    });
  });
};

const getJobStatus = (id: string): Promise<JobStatusResponse | { state: string }> => {
  return new Promise((resolve, reject) => {
    typedClient.GetJobStatus({ id }, (err, response) => {
      if (err) {
        if (err.code === grpc.status.NOT_FOUND) {
          return resolve({ state: 'NOT_FOUND' });
        }
        return reject(err);
      }
      if (response) resolve(response);
    });
  });
};

const run = async () => {
  const { id } = await submitJob('type1', 1000, 5000);
  console.log(id);

  try {
    const cancelResp = await cancelJob(id);
    console.log(cancelResp);
  } catch (e) {
    console.error(e);
  }

  const status = await getJobStatus(id);
  console.log(status);

  if (status.state === 'NOT_FOUND' || status.state === 'failed') {
    console.log('PASS');
  } else {
    console.log('FAIL', status.state);
  }
};

run();
